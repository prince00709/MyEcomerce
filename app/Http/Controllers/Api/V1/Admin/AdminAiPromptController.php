<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiPromptTemplate;
use App\Models\AI\AiPromptVersion;
use App\Services\AI\AutomotiveSafetyService;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\PromptManagementService;
use Illuminate\Http\Request;

class AdminAiPromptController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly PromptManagementService $prompts,
    ) {}

    /**
     * GET /api/v1/admin/ai/prompts
     */
    public function index()
    {
        $templates = AiPromptTemplate::with(['activeVersion', 'versions'])
            ->orderBy('id')
            ->get();

        return $this->successResponse([
            'templates' => $templates,
            'immutable_safety_directive' => AutomotiveSafetyService::IMMUTABLE_SAFETY_DIRECTIVE,
        ]);
    }

    /**
     * POST /api/v1/admin/ai/prompts/{templateId}/versions
     */
    public function storeVersion(Request $request, int $templateId)
    {
        $template = AiPromptTemplate::findOrFail($templateId);

        $validated = $request->validate([
            'system_prompt' => 'required|string|min:20|max:12000',
            'assistant_instructions' => 'nullable|string|max:6000',
            'automotive_instructions' => 'nullable|string|max:6000',
            'language_instructions' => 'nullable|string|max:4000',
            'response_style' => 'nullable|string|max:4000',
            'recommendation_instructions' => 'nullable|string|max:4000',
            'compatibility_instructions' => 'nullable|string|max:4000',
            'garage_instructions' => 'nullable|string|max:4000',
            'change_notes' => 'nullable|string|max:500',
            'publish_immediately' => 'nullable|boolean',
        ]);

        $admin = $request->user();
        $version = $this->prompts->createDraftVersion($template, $validated, $admin);

        if (!empty($validated['publish_immediately'])) {
            $version = $this->prompts->publishVersion($template, $version, $admin);
        }

        return $this->successResponse([
            'version' => $version,
            'template' => $template->fresh(['activeVersion', 'versions']),
        ], !empty($validated['publish_immediately']) ? 'Prompt version created and published.' : 'Prompt draft saved.', 201);
    }

    /**
     * POST /api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/publish
     */
    public function publishVersion(Request $request, int $templateId, int $versionId)
    {
        $template = AiPromptTemplate::findOrFail($templateId);
        $version = AiPromptVersion::where('prompt_template_id', $template->id)->findOrFail($versionId);

        $published = $this->prompts->publishVersion($template, $version, $request->user());

        return $this->successResponse([
            'version' => $published,
            'template' => $template->fresh(['activeVersion', 'versions']),
        ], "Prompt v{$published->version_number} published.");
    }

    /**
     * POST /api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/rollback
     */
    public function rollbackVersion(Request $request, int $templateId, int $versionId)
    {
        $template = AiPromptTemplate::findOrFail($templateId);
        $version = AiPromptVersion::where('prompt_template_id', $template->id)->findOrFail($versionId);

        $restored = $this->prompts->rollbackToVersion($template, $version, $request->user());

        return $this->successResponse([
            'version' => $restored,
            'template' => $template->fresh(['activeVersion', 'versions']),
        ], "Rolled back prompt to v{$restored->version_number}.");
    }

    /**
     * POST /api/v1/admin/ai/prompts/{templateId}/versions/{versionId}/test
     */
    public function testVersion(Request $request, int $templateId, int $versionId)
    {
        $template = AiPromptTemplate::findOrFail($templateId);
        $version = AiPromptVersion::where('prompt_template_id', $template->id)->findOrFail($versionId);

        $validated = $request->validate([
            'sample_message' => 'required|string|min:2|max:2000',
            'language' => 'nullable|in:en,ar,bn',
            'provider_id' => 'nullable|exists:ai_providers,id',
            'model_id' => 'nullable|exists:ai_models,id',
        ]);

        try {
            $result = $this->prompts->testPromptVersion(
                template: $template,
                version: $version,
                sampleMessage: $validated['sample_message'],
                language: (string) ($validated['language'] ?? 'en'),
                admin: $request->user(),
                providerId: isset($validated['provider_id']) ? (int) $validated['provider_id'] : null,
                modelId: isset($validated['model_id']) ? (int) $validated['model_id'] : null,
            );
        } catch (AiProviderException $e) {
            return $this->errorResponse($e->getMessage(), $e->httpStatus ?: 503);
        }

        return $this->successResponse($result, 'Prompt test completed.');
    }
}
