<?php

namespace App\Services\AI;

use App\Models\AI\AiPromptTemplate;
use App\Models\AI\AiPromptVersion;
use App\Models\User;
use App\Services\AI\DTOs\AiRequest;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\DB;

class PromptManagementService
{
    public function __construct(
        private readonly AiGatewayService $gateway,
        private readonly AutomotiveSafetyService $safety,
        private readonly AuditLogService $auditLog,
    ) {}

    /**
     * Assemble the complete system prompt for a feature, always appending the immutable
     * mandatory safety and grounding directives that cannot be removed by prompt edits.
     */
    public function buildSystemPrompt(
        ?AiPromptTemplate $template,
        string $language = 'en',
        array $safetyEvaluation = [],
        array $groundedData = []
    ): string {
        $version = $template?->activeVersion;
        $sections = [];

        if ($version) {
            $sections[] = trim((string) $version->system_prompt);
            foreach ([
                'Assistant Instructions' => $version->assistant_instructions,
                'Automotive Guidance' => $version->automotive_instructions,
                'Language Instructions' => $version->language_instructions,
                'Response Style' => $version->response_style,
                'Product Recommendation Rules' => $version->recommendation_instructions,
                'Compatibility Rules' => $version->compatibility_instructions,
                'Garage Recommendation Rules' => $version->garage_instructions,
            ] as $heading => $body) {
                if (is_string($body) && trim($body) !== '') {
                    $sections[] = "## {$heading}\n" . trim($body);
                }
            }
        } else {
            $sections[] = 'You are the ecomerceNext Spare Parts Assistant in Saudi Arabia (' . base_currency_symbol() . '). Assist buyers using only verified marketplace data.';
        }

        $langName = match ($language) {
            'ar', 'sa' => 'Arabic (العربية, clear Saudi automotive terminology, RTL-friendly formatting)',
            'bn' => 'Bangla (বাংলা, clear and helpful automotive terminology)',
            default => 'English',
        };
        $sections[] = "## Active Response Language\nRespond strictly in {$langName}.";

        if (!empty($safetyEvaluation['triggered'])) {
            $cats = implode(', ', (array) ($safetyEvaluation['categories'] ?? []));
            $stop = !empty($safetyEvaluation['stop_driving']) ? 'YES - ADVISE STOPPING DRIVING SAFELY IMMEDIATELY' : 'Use caution';
            $sections[] = "## ACTIVE SAFETY ALERT DETECTED BY BACKEND ENGINE\n"
                . "Categories: {$cats}\n"
                . "Severity: {$safetyEvaluation['severity']}\n"
                . "Stop Driving Required: {$stop}\n"
                . "Mandatory Warning Shown to User: {$safetyEvaluation['warning_message']}\n"
                . "You MUST reinforce this warning, advise professional inspection, avoid definitive diagnosis, and refuse to guarantee any unverified part as a fix.";
        }

        $sections[] = "## Domain Scope & Concise Answer Quality\n"
            . "- Stay strictly within automotive spare parts, vehicle compatibility/VIN/OEM lookup, maintenance guidance, workshops/garages, and ecomerceNext marketplace help.\n"
            . "- If the user asks anything unrelated to vehicles or ecomerceNext, politely decline and briefly explain what ecomerceNext AI can help with instead.\n"
            . "- Give a clear, direct, concise, well-structured answer tailored strictly to what the user asked. Do NOT dump unnecessary data or list unrelated products/garages.\n"
            . "- If matched_ecomercenext_products is empty, answer the automotive question clearly and suggest checking ecomerceNext search or submitting an RFQ — never invent catalog listings.";

        if (!empty($groundedData)) {
            $json = json_encode($groundedData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $sections[] = "## GROUNDED_MARKETPLACE_DATA (SOURCE OF TRUTH - DO NOT INVENT OUTSIDE THIS DATA)\n"
                . "Use ONLY these verified ecomerceNext database records when citing products, OEMs, prices, stock, fitment badges, or garages. Never invent or guess hidden prices.\n"
                . $json;
        }

        // Immutable safety block is ALWAYS last and highest priority
        $sections[] = AutomotiveSafetyService::IMMUTABLE_SAFETY_DIRECTIVE;

        return implode("\n\n", array_filter($sections));
    }

    public function createDraftVersion(AiPromptTemplate $template, array $data, User $admin): AiPromptVersion
    {
        return DB::transaction(function () use ($template, $data, $admin) {
            $nextNumber = ((int) AiPromptVersion::where('prompt_template_id', $template->id)->max('version_number')) + 1;

            $version = AiPromptVersion::create([
                'prompt_template_id' => $template->id,
                'version_number' => $nextNumber,
                'status' => 'draft',
                'system_prompt' => trim((string) $data['system_prompt']),
                'assistant_instructions' => $data['assistant_instructions'] ?? null,
                'automotive_instructions' => $data['automotive_instructions'] ?? null,
                'language_instructions' => $data['language_instructions'] ?? null,
                'response_style' => $data['response_style'] ?? null,
                'recommendation_instructions' => $data['recommendation_instructions'] ?? null,
                'compatibility_instructions' => $data['compatibility_instructions'] ?? null,
                'garage_instructions' => $data['garage_instructions'] ?? null,
                'change_notes' => $data['change_notes'] ?? null,
                'created_by' => $admin->id,
            ]);

            $this->auditLog->record(
                action: 'ai.prompt.draft_created',
                auditable: $version,
                newValues: ['template_key' => $template->key, 'version_number' => $version->version_number],
                actorId: $admin->id,
                actorType: $admin->user_type
            );

            return $version;
        });
    }

    public function publishVersion(AiPromptTemplate $template, AiPromptVersion $version, User $admin): AiPromptVersion
    {
        if ((int) $version->prompt_template_id !== (int) $template->id) {
            abort(422, 'Prompt version does not belong to the specified template.');
        }

        return DB::transaction(function () use ($template, $version, $admin) {
            AiPromptVersion::where('prompt_template_id', $template->id)
                ->where('status', 'published')
                ->where('id', '!=', $version->id)
                ->update(['status' => 'archived']);

            $version->update([
                'status' => 'published',
                'published_by' => $admin->id,
                'published_at' => now(),
            ]);

            $template->update([
                'active_version_id' => $version->id,
                'updated_by' => $admin->id,
            ]);

            AiConfigService::clearCache();

            $this->auditLog->record(
                action: 'ai.prompt.published',
                auditable: $version,
                newValues: ['template_key' => $template->key, 'version_number' => $version->version_number],
                actorId: $admin->id,
                actorType: $admin->user_type
            );

            return $version->fresh();
        });
    }

    public function rollbackToVersion(AiPromptTemplate $template, AiPromptVersion $targetVersion, User $admin): AiPromptVersion
    {
        return $this->publishVersion($template, $targetVersion, $admin);
    }

    /**
     * Test a draft or published prompt version against a sample user message before publishing.
     */
    public function testPromptVersion(
        AiPromptTemplate $template,
        AiPromptVersion $version,
        string $sampleMessage,
        string $language,
        User $admin,
        ?int $providerId = null,
        ?int $modelId = null
    ): array {
        $safetyEval = $this->safety->evaluate($sampleMessage, $language);

        // Temporarily attach candidate version to build exact system prompt
        $tempTemplate = clone $template;
        $tempTemplate->setRelation('activeVersion', $version);
        $systemPrompt = $this->buildSystemPrompt($tempTemplate, $language, $safetyEval);

        $response = $this->gateway->execute(
            featureKey: $template->feature_key,
            request: new AiRequest(
                systemPrompt: $systemPrompt,
                messages: [['role' => 'user', 'content' => $sampleMessage]],
                temperature: 0.3,
                maxOutputTokens: 1024,
            ),
            context: [
                'user' => $admin,
                'provider_id' => $providerId,
                'model_id' => $modelId,
                'bypass_feature_check' => true,
            ]
        );

        return [
            'reply' => $response->content,
            'provider_slug' => $response->providerSlug,
            'model_identifier' => $response->modelIdentifier,
            'usage' => [
                'input_tokens' => $response->usage->inputTokens,
                'output_tokens' => $response->usage->outputTokens,
                'total_tokens' => $response->usage->totalTokens,
            ],
            'duration_ms' => $response->durationMs,
            'safety' => $safetyEval,
        ];
    }
}
