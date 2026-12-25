<?php

namespace App\Services\AI\Reports;

use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiGeneratedReport;
use App\Models\AI\AiReportGenerationStep;
use App\Models\User;
use App\Services\AI\AiConfigService;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ReportGenerationPipelineService
{
    /**
     * Canonical 12-step pipeline definition.
     *
     * @var array<int, array{index: int, key: string, name: string}>
     */
    public const STEPS = [
        ['index' => 1, 'key' => 'understanding_request', 'name' => 'Understanding Request'],
        ['index' => 2, 'key' => 'identifying_entities', 'name' => 'Identifying Entities'],
        ['index' => 3, 'key' => 'searching_schema', 'name' => 'Searching Schema Catalog'],
        ['index' => 4, 'key' => 'mapping_relationships', 'name' => 'Mapping Table Relationships'],
        ['index' => 5, 'key' => 'building_query_plan', 'name' => 'Building Structured Query Plan'],
        ['index' => 6, 'key' => 'validating_query', 'name' => 'Validating Query & Security Rules'],
        ['index' => 7, 'key' => 'fetching_data', 'name' => 'Fetching Verified Data'],
        ['index' => 8, 'key' => 'analyzing_results', 'name' => 'Analyzing KPIs & Summary Cards'],
        ['index' => 9, 'key' => 'generating_insights', 'name' => 'Generating Executive Insights'],
        ['index' => 10, 'key' => 'finalizing_report', 'name' => 'Finalizing Charts & Layout'],
        ['index' => 11, 'key' => 'saving_history', 'name' => 'Saving Report Snapshot'],
        ['index' => 12, 'key' => 'completed', 'name' => 'Completed'],
    ];

    public function __construct(
        private readonly AiConfigService $config,
        private readonly ReportSchemaCatalogService $schemaCatalog,
        private readonly ReportRelationshipPathService $relationshipPaths,
        private readonly ReportIntentService $intentService,
        private readonly ReportQueryValidator $validator,
        private readonly ReportQueryExecutor $executor,
        private readonly ReportFormatterService $formatter,
    ) {}

    /**
     * Run the full 12-step AI Report Generation pipeline and persist history & steps.
     *
     * @param array<string, mixed> $filters
     */
    public function generate(
        string $prompt,
        array $filters = [],
        string $language = 'en',
        ?User $user = null,
        ?AiGeneratedReport $parentReport = null
    ): AiGeneratedReport {
        $startedAt = microtime(true);
        $lang = in_array($language, ['ar', 'bn'], true) ? $language : 'en';
        $cleanPrompt = trim($prompt);

        $report = AiGeneratedReport::create([
            'uuid' => (string) Str::uuid(),
            'user_id' => $user?->id,
            'parent_report_id' => $parentReport?->id,
            'title' => 'Generating Report...',
            'category' => !empty($filters['category']) && $filters['category'] !== 'all' ? (string) $filters['category'] : 'General',
            'original_prompt' => $cleanPrompt,
            'applied_filters' => $filters,
            'status' => AiGeneratedReport::STATUS_RUNNING,
            'is_relevant' => true,
            'ai_mode' => 'ai',
        ]);

        $this->initSteps($report);

        try {
            // STEP 1: Understanding Request
            $resolvedDate = $this->runStep($report, 1, 'Parsing natural-language prompt and UI filters', function () use ($cleanPrompt, $filters) {
                return $this->intentService->resolveDateRange($cleanPrompt, $filters);
            });

            // STEP 2: Identifying Entities & Fast Domain Relevance Guard
            $preCheck = $this->runStep($report, 2, 'Checking domain relevance and detecting ecomerceNext modules', function () use ($cleanPrompt, $lang, $parentReport) {
                return $this->intentService->preCheckRelevance($cleanPrompt, $lang, $parentReport);
            });

            if (!$preCheck['is_relevant']) {
                return $this->finishOutOfScope(
                    report: $report,
                    payload: (array) $preCheck['warning_payload'],
                    startedAt: $startedAt,
                    providerSlug: 'ecomercenext-report-scope-guard',
                    modelIdentifier: 'deterministic-scope-v1',
                    tokenUsage: ['input_tokens' => 0, 'output_tokens' => 0, 'total_tokens' => 0]
                );
            }

            // STEP 3: Searching Schema Catalog
            $relevantEntities = $this->runStep($report, 3, 'Selecting compact approved schema tables', function () use ($cleanPrompt, $filters) {
                return $this->schemaCatalog->selectRelevantEntities(
                    $cleanPrompt,
                    isset($filters['category']) ? (string) $filters['category'] : null,
                    8
                );
            });

            // STEP 4: Mapping Relationships
            $this->runStep($report, 4, 'Preparing approved foreign-key join graph', function () use ($relevantEntities) {
                return $relevantEntities->pluck('entity_key')->all();
            });

            // STEP 5: Building Structured Query Plan via AiGatewayService
            $planResult = $this->runStep($report, 5, 'Translating request into strict JSON QueryPlan', function () use ($cleanPrompt, $relevantEntities, $filters, $resolvedDate, $lang, $user, $parentReport) {
                return $this->intentService->buildQueryPlan(
                    prompt: $cleanPrompt,
                    relevantEntities: $relevantEntities,
                    filters: $filters,
                    resolvedDate: $resolvedDate,
                    language: $lang,
                    user: $user,
                    parentReport: $parentReport
                );
            });

            if (!$planResult['is_relevant']) {
                return $this->finishOutOfScope(
                    report: $report,
                    payload: (array) $planResult['out_of_scope_payload'],
                    startedAt: $startedAt,
                    providerSlug: $planResult['provider_slug'],
                    modelIdentifier: $planResult['model_identifier'],
                    tokenUsage: $planResult['token_usage']
                );
            }

            $aiMode = (string) $planResult['ai_mode'];
            $limitationWarning = $planResult['limitation_warning'];
            $tokenUsage = $planResult['token_usage'];
            $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_REPORT_GENERATOR);
            $maxRows = max(10, min(500, (int) data_get($feature?->config, 'max_rows', 500)));

            // STEP 6: Validating Query & Security Rules (with automatic safe fallback if LLM hallucinated a column)
            $validatedPlan = $this->runStep($report, 6, 'Validating tables, columns, operators, aggregates & SQL safety', function () use ($planResult, $maxRows, $cleanPrompt, $filters, $resolvedDate, $parentReport, &$aiMode, &$limitationWarning) {
                try {
                    return $this->validator->validateAndNormalize((array) $planResult['plan'], $maxRows);
                } catch (InvalidArgumentException $e) {
                    $aiMode = 'fallback';
                    $limitationWarning = [
                        'is_limitation' => true,
                        'limit_type' => 'query_validation_fallback',
                        'title' => 'Query Safety Guard Fallback',
                        'message' => 'The AI query plan failed strict schema validation (' . $e->getMessage() . '), so ecomerceNext safely switched to a verified deterministic report plan.',
                    ];
                    $fallback = $this->intentService->buildDeterministicFallbackPlan($cleanPrompt, $filters, $resolvedDate, $parentReport);
                    return $this->validator->validateAndNormalize($fallback, $maxRows);
                }
            });

            // STEP 7: Fetching Data (parameterized DB query)
            $execResult = $this->runStep($report, 7, 'Executing parameterized query against live ecomerceNext database', function () use ($validatedPlan) {
                return $this->executor->execute($validatedPlan);
            });

            // STEP 8: Analyzing KPIs & Summary Cards
            $summaryCards = $this->runStep($report, 8, 'Computing deterministic KPI summary cards', function () use ($execResult) {
                return $execResult['summary_cards'];
            });

            // STEP 9: Generating Executive Insights
            $insightsResult = $this->runStep($report, 9, 'Generating grounded executive insights', function () use ($validatedPlan, $cleanPrompt, $summaryCards, $execResult, $lang, $user, $aiMode) {
                return $this->formatter->generateInsights(
                    title: (string) $validatedPlan['report_title'],
                    prompt: $cleanPrompt,
                    summaryCards: $summaryCards,
                    columns: $execResult['columns'],
                    rows: $execResult['rows'],
                    language: $lang,
                    user: $user,
                    aiMode: $aiMode
                );
            });

            $tokenUsage['input_tokens'] = (int) ($tokenUsage['input_tokens'] ?? 0) + (int) ($insightsResult['token_usage']['input_tokens'] ?? 0);
            $tokenUsage['output_tokens'] = (int) ($tokenUsage['output_tokens'] ?? 0) + (int) ($insightsResult['token_usage']['output_tokens'] ?? 0);
            $tokenUsage['total_tokens'] = (int) ($tokenUsage['input_tokens'] + $tokenUsage['output_tokens']);

            // STEP 10: Finalizing Charts & Layout
            $chartConfig = $this->runStep($report, 10, 'Building interactive chart configuration and column metadata', function () use ($execResult, $validatedPlan) {
                return $this->formatter->buildChartConfig(
                    $execResult['columns'],
                    $execResult['rows'],
                    $validatedPlan['chart_hint'] ?? null
                );
            });

            // STEP 11: Saving Report Snapshot
            $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
            $followUpLog = $parentReport ? (array) ($parentReport->follow_up_conversation ?? []) : [];
            $followUpLog[] = [
                'prompt' => $cleanPrompt,
                'report_uuid' => $report->uuid,
                'timestamp' => now()->toIso8601String(),
            ];

            $this->runStep($report, 11, 'Saving report snapshot to history', function () use (
                $report,
                $validatedPlan,
                $resolvedDate,
                $summaryCards,
                $execResult,
                $chartConfig,
                $insightsResult,
                $followUpLog,
                $planResult,
                $durationMs,
                $tokenUsage,
                $limitationWarning,
                $aiMode
            ) {
                $dr = $validatedPlan['date_range'] ?? null;
                $report->update([
                    'title' => (string) $validatedPlan['report_title'],
                    'category' => (string) $validatedPlan['category'],
                    'interpreted_request' => [
                        'primary_entity' => $validatedPlan['primary_entity'],
                        'target_entities' => $validatedPlan['target_entities'],
                        'joins_applied' => $execResult['joins_applied'],
                    ],
                    'query_plan' => $validatedPlan,
                    'date_range_label' => (string) ($dr['label'] ?? $resolvedDate['label'] ?? 'All Time'),
                    'date_from' => $dr['from'] ?? $resolvedDate['from'] ?? null,
                    'date_to' => $dr['to'] ?? $resolvedDate['to'] ?? null,
                    'summary_cards' => $summaryCards,
                    'columns' => $execResult['columns'],
                    'data_rows' => $execResult['rows'],
                    'row_count' => $execResult['row_count'],
                    'chart_config' => $chartConfig,
                    'ai_insights' => $insightsResult['insights'],
                    'follow_up_conversation' => $followUpLog,
                    'provider_slug' => $planResult['provider_slug'],
                    'model_identifier' => $planResult['model_identifier'],
                    'execution_duration_ms' => $durationMs,
                    'token_usage' => $tokenUsage,
                    'limitation_warning' => $limitationWarning,
                    'ai_mode' => $aiMode,
                    'is_relevant' => true,
                    'status' => AiGeneratedReport::STATUS_COMPLETED,
                ]);
            });

            // STEP 12: Completed
            $this->runStep($report, 12, 'Report ready for view, print, PDF, and Excel export', fn () => true);

            return $report->fresh(['steps', 'user:id,name,email']);
        } catch (\Throwable $e) {
            $durationMs = (int) round((microtime(true) - $startedAt) * 1000);
            $report->update([
                'status' => AiGeneratedReport::STATUS_FAILED,
                'execution_duration_ms' => $durationMs,
                'limitation_warning' => [
                    'is_limitation' => true,
                    'limit_type' => 'execution_error',
                    'title' => 'Report Generation Failed',
                    'message' => $e->getMessage(),
                ],
            ]);

            return $report->fresh(['steps', 'user:id,name,email']);
        }
    }

    /**
     * Build progress summary payload for polling GET /progress.
     *
     * @return array<string, mixed>
     */
    public function getProgress(AiGeneratedReport $report): array
    {
        $steps = $report->steps()->orderBy('step_index')->get();
        $total = max(1, $steps->count());
        $done = $steps->whereIn('status', ['completed', 'skipped'])->count();
        $current = $steps->firstWhere('status', 'running') ?? $steps->last();

        return [
            'uuid' => $report->uuid,
            'status' => $report->status,
            'is_relevant' => $report->is_relevant,
            'progress_percent' => (int) round(($done / $total) * 100),
            'completed_steps' => $done,
            'total_steps' => $total,
            'current_step' => $current ? [
                'step_index' => $current->step_index,
                'step_key' => $current->step_key,
                'step_name' => $current->step_name,
                'status' => $current->status,
                'message' => $current->message,
            ] : null,
            'elapsed_ms' => $report->execution_duration_ms ?: (int) now()->diffInMilliseconds($report->created_at),
            'steps' => $steps,
        ];
    }

    public function cancel(AiGeneratedReport $report): AiGeneratedReport
    {
        if (in_array($report->status, [AiGeneratedReport::STATUS_PENDING, AiGeneratedReport::STATUS_RUNNING], true)) {
            $report->update(['status' => AiGeneratedReport::STATUS_CANCELLED]);
            $report->steps()->whereIn('status', ['pending', 'running'])->update([
                'status' => 'skipped',
                'message' => 'Cancelled by administrator',
                'completed_at' => now(),
            ]);
        }

        return $report->fresh(['steps']);
    }

    private function initSteps(AiGeneratedReport $report): void
    {
        $rows = [];
        $now = now();
        foreach (self::STEPS as $s) {
            $rows[] = [
                'report_id' => $report->id,
                'step_index' => $s['index'],
                'step_key' => $s['key'],
                'step_name' => $s['name'],
                'status' => 'pending',
                'message' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        AiReportGenerationStep::insert($rows);
    }

    /**
     * @template T
     * @param callable(): T $callback
     * @return T
     */
    private function runStep(AiGeneratedReport $report, int $stepIndex, string $runningMsg, callable $callback): mixed
    {
        $step = AiReportGenerationStep::where('report_id', $report->id)->where('step_index', $stepIndex)->first();
        $t0 = microtime(true);
        if ($step) {
            $step->update([
                'status' => 'running',
                'message' => $runningMsg,
                'started_at' => now(),
            ]);
        }

        try {
            $result = $callback();
            $ms = (int) round((microtime(true) - $t0) * 1000);
            if ($step) {
                $step->update([
                    'status' => 'completed',
                    'completed_at' => now(),
                    'duration_ms' => $ms,
                ]);
            }
            return $result;
        } catch (\Throwable $e) {
            $ms = (int) round((microtime(true) - $t0) * 1000);
            if ($step) {
                $step->update([
                    'status' => 'failed',
                    'completed_at' => now(),
                    'duration_ms' => $ms,
                    'error_category' => class_basename($e),
                    'error_message' => Str::limit($e->getMessage(), 500),
                ]);
            }
            throw $e;
        }
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $tokenUsage
     */
    private function finishOutOfScope(
        AiGeneratedReport $report,
        array $payload,
        float $startedAt,
        ?string $providerSlug,
        ?string $modelIdentifier,
        array $tokenUsage
    ): AiGeneratedReport {
        $durationMs = (int) round((microtime(true) - $startedAt) * 1000);

        $report->steps()->where('status', 'pending')->update([
            'status' => 'skipped',
            'message' => 'Skipped: prompt outside ecomerceNext business reporting domain',
            'completed_at' => now(),
        ]);

        $report->update([
            'title' => (string) ($payload['warning_title'] ?? 'Question Outside Reporting Scope'),
            'category' => 'Out of Scope',
            'summary_cards' => [],
            'columns' => [],
            'data_rows' => [],
            'row_count' => 0,
            'chart_config' => null,
            'ai_insights' => null,
            'provider_slug' => $providerSlug,
            'model_identifier' => $modelIdentifier,
            'execution_duration_ms' => $durationMs,
            'token_usage' => $tokenUsage,
            'ai_mode' => 'out_of_scope',
            'is_relevant' => false,
            'out_of_scope_payload' => $payload,
            'status' => AiGeneratedReport::STATUS_OUT_OF_SCOPE,
        ]);

        return $report->fresh(['steps', 'user:id,name,email']);
    }
}
