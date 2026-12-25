<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\AI\AiFeatureSetting;
use App\Models\AI\AiGeneratedReport;
use App\Models\AI\AiReportSavedTemplate;
use App\Services\AI\AiConfigService;
use App\Services\AI\Reports\ReportExportService;
use App\Services\AI\Reports\ReportGenerationPipelineService;
use App\Services\AI\Reports\ReportSchemaCatalogService;
use Illuminate\Http\Request;

class AdminAiReportController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly AiConfigService $config,
        private readonly ReportGenerationPipelineService $pipeline,
        private readonly ReportSchemaCatalogService $schemaCatalog,
        private readonly ReportExportService $exporter,
    ) {}

    /**
     * GET /api/v1/admin/ai/reports
     * Paginated, searchable, filterable Report History archive.
     */
    public function index(Request $request)
    {
        $perPage = max(5, min(50, (int) $request->input('per_page', 15)));

        $query = AiGeneratedReport::with('user:id,name,email')
            ->select([
                'id', 'uuid', 'user_id', 'parent_report_id', 'title', 'category', 'original_prompt',
                'date_range_label', 'date_from', 'date_to', 'row_count', 'provider_slug', 'model_identifier',
                'execution_duration_ms', 'token_usage', 'ai_mode', 'is_relevant', 'status', 'is_saved', 'created_at',
            ])
            ->orderByDesc('id');

        if ($request->filled('q')) {
            $q = trim((string) $request->input('q'));
            $query->where(function ($sub) use ($q) {
                $sub->where('title', 'like', "%{$q}%")
                    ->orWhere('original_prompt', 'like', "%{$q}%")
                    ->orWhere('uuid', 'like', "%{$q}%");
            });
        }

        if ($request->filled('category') && $request->input('category') !== 'all') {
            $query->where('category', $request->input('category'));
        }

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }

        if ($request->boolean('saved_only')) {
            $query->where('is_saved', true);
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        $page = $query->paginate($perPage);

        return $this->paginatedResponse($page, $page->items(), 'AI report history loaded.', [
            'categories' => $this->schemaCatalog->getCategories(),
            'feature_enabled' => $this->config->isMasterEnabled() && $this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_REPORT_GENERATOR),
        ]);
    }

    /**
     * POST /api/v1/admin/ai/reports/generate
     */
    public function generate(Request $request)
    {
        if (!$this->config->isMasterEnabled() || !$this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_REPORT_GENERATOR)) {
            return $this->errorResponse(
                'AI Report Generator is currently disabled. Enable it in AI Features & Routing.',
                503,
                null,
                ['code' => 'feature_disabled', 'is_limitation' => true, 'limit_type' => 'feature_disabled']
            );
        }

        $validated = $request->validate([
            'prompt' => 'required|string|min:3|max:2000',
            'language' => 'nullable|string|in:en,ar,bn',
            'category' => 'nullable|string|max:80',
            'date_preset' => 'nullable|string|in:all,today,yesterday,last_7_days,this_week,this_month,last_month,last_30_days,this_year,custom',
            'date_from' => 'nullable|date|date_format:Y-m-d',
            'date_to' => 'nullable|date|date_format:Y-m-d|after_or_equal:date_from',
        ]);

        $filters = array_filter([
            'category' => $validated['category'] ?? null,
            'date_preset' => $validated['date_preset'] ?? null,
            'date_from' => $validated['date_from'] ?? null,
            'date_to' => $validated['date_to'] ?? null,
        ], fn ($v) => $v !== null && $v !== '' && $v !== 'all');

        $report = $this->pipeline->generate(
            prompt: $validated['prompt'],
            filters: $filters,
            language: (string) ($validated['language'] ?? 'en'),
            user: $request->user()
        );

        $msg = $report->status === AiGeneratedReport::STATUS_OUT_OF_SCOPE
            ? 'Prompt is outside ecomerceNext reporting scope.'
            : 'AI report generated successfully.';

        return $this->successResponse([
            'report' => $report,
            'progress' => $this->pipeline->getProgress($report),
        ], $msg, $report->status === AiGeneratedReport::STATUS_OUT_OF_SCOPE ? 200 : 201);
    }

    /**
     * GET /api/v1/admin/ai/reports/{uuid}
     */
    public function show(string $uuid)
    {
        $report = AiGeneratedReport::with(['steps', 'user:id,name,email', 'parentReport:id,uuid,title'])
            ->where('uuid', $uuid)
            ->firstOrFail();

        return $this->successResponse([
            'report' => $report,
            'progress' => $this->pipeline->getProgress($report),
        ]);
    }

    /**
     * GET /api/v1/admin/ai/reports/{uuid}/progress
     */
    public function progress(string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        return $this->successResponse($this->pipeline->getProgress($report));
    }

    /**
     * POST /api/v1/admin/ai/reports/{uuid}/cancel
     */
    public function cancel(string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        $updated = $this->pipeline->cancel($report);

        return $this->successResponse([
            'report' => $updated,
            'progress' => $this->pipeline->getProgress($updated),
        ], 'Report generation cancelled.');
    }

    /**
     * POST /api/v1/admin/ai/reports/{uuid}/follow-up
     */
    public function followUp(Request $request, string $uuid)
    {
        if (!$this->config->isMasterEnabled() || !$this->config->isFeatureEnabled(AiFeatureSetting::FEATURE_REPORT_GENERATOR)) {
            return $this->errorResponse('AI Report Generator is currently disabled.', 503);
        }

        $parent = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        if (!$parent->is_relevant || $parent->status !== AiGeneratedReport::STATUS_COMPLETED) {
            return $this->errorResponse('Only completed in-scope reports can be refined with follow-up instructions.', 422);
        }

        $validated = $request->validate([
            'prompt' => 'required|string|min:3|max:1500',
            'language' => 'nullable|string|in:en,ar,bn',
            'date_preset' => 'nullable|string|in:all,today,yesterday,last_7_days,this_week,this_month,last_month,last_30_days,this_year,custom',
            'date_from' => 'nullable|date|date_format:Y-m-d',
            'date_to' => 'nullable|date|date_format:Y-m-d|after_or_equal:date_from',
        ]);

        $filters = array_merge((array) ($parent->applied_filters ?? []), array_filter([
            'date_preset' => $validated['date_preset'] ?? null,
            'date_from' => $validated['date_from'] ?? null,
            'date_to' => $validated['date_to'] ?? null,
        ], fn ($v) => $v !== null && $v !== '' && $v !== 'all'));

        $refined = $this->pipeline->generate(
            prompt: $validated['prompt'],
            filters: $filters,
            language: (string) ($validated['language'] ?? 'en'),
            user: $request->user(),
            parentReport: $parent
        );

        return $this->successResponse([
            'report' => $refined,
            'progress' => $this->pipeline->getProgress($refined),
        ], 'Follow-up report generated.', 201);
    }

    /**
     * PATCH /api/v1/admin/ai/reports/{uuid}/bookmark
     */
    public function toggleBookmark(string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        $report->is_saved = !$report->is_saved;
        $report->save();

        return $this->successResponse(['is_saved' => $report->is_saved], $report->is_saved ? 'Report bookmarked.' : 'Bookmark removed.');
    }

    /**
     * DELETE /api/v1/admin/ai/reports/{uuid}
     */
    public function destroy(string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        $report->delete();

        return $this->successResponse(null, 'Report deleted from history.');
    }

    /**
     * GET /api/v1/admin/ai/reports/{uuid}/export/pdf?disposition=inline|attachment
     */
    public function exportPdf(Request $request, string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        if ($report->status !== AiGeneratedReport::STATUS_COMPLETED) {
            return $this->errorResponse('Only completed reports can be exported to PDF.', 422);
        }

        $disposition = strtolower((string) $request->input('disposition', 'inline'));
        $scope = strtolower((string) $request->input('scope', 'full')) === 'table' ? 'table' : 'full';
        return $this->exporter->exportPdf($report, $disposition === 'attachment' ? 'attachment' : 'inline', $scope);
    }

    /**
     * GET /api/v1/admin/ai/reports/{uuid}/export/excel
     */
    public function exportExcel(string $uuid)
    {
        $report = AiGeneratedReport::where('uuid', $uuid)->firstOrFail();
        if ($report->status !== AiGeneratedReport::STATUS_COMPLETED) {
            return $this->errorResponse('Only completed reports can be exported to Excel.', 422);
        }

        return $this->exporter->exportExcel($report);
    }

    /**
     * GET /api/v1/admin/ai/reports/templates
     */
    public function listTemplates(Request $request)
    {
        $query = AiReportSavedTemplate::with('user:id,name')->orderByDesc('usage_count')->orderByDesc('id');
        if ($request->filled('category') && $request->input('category') !== 'all') {
            $query->where('category', $request->input('category'));
        }
        if ($request->filled('q')) {
            $q = trim((string) $request->input('q'));
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")->orWhere('prompt', 'like', "%{$q}%");
            });
        }

        return $this->successResponse([
            'templates' => $query->get(),
            'categories' => $this->schemaCatalog->getCategories(),
        ]);
    }

    /**
     * POST /api/v1/admin/ai/reports/templates
     */
    public function storeTemplate(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|min:2|max:160',
            'description' => 'nullable|string|max:500',
            'category' => 'nullable|string|max:80',
            'prompt' => 'required|string|min:3|max:2000',
            'filters' => 'nullable|array',
            'report_uuid' => 'nullable|string|max:36',
            'icon' => 'nullable|string|max:40',
            'is_public' => 'nullable|boolean',
        ]);

        $reportId = null;
        if (!empty($validated['report_uuid'])) {
            $reportId = AiGeneratedReport::where('uuid', $validated['report_uuid'])->value('id');
        }

        $template = AiReportSavedTemplate::create([
            'user_id' => $request->user()?->id,
            'report_id' => $reportId,
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'category' => $validated['category'] ?? 'General',
            'prompt' => $validated['prompt'],
            'filters' => $validated['filters'] ?? [],
            'icon' => $validated['icon'] ?? 'file-bar-chart',
            'is_public' => (bool) ($validated['is_public'] ?? true),
            'usage_count' => 0,
        ]);

        return $this->successResponse(['template' => $template], 'Report template saved.', 201);
    }

    /**
     * POST /api/v1/admin/ai/reports/templates/{id}/run
     */
    public function runTemplate(Request $request, int $id)
    {
        $template = AiReportSavedTemplate::findOrFail($id);
        $template->increment('usage_count');

        $filters = array_merge((array) ($template->filters ?? []), (array) $request->input('filters', []));
        $report = $this->pipeline->generate(
            prompt: $template->prompt,
            filters: $filters,
            language: (string) $request->input('language', 'en'),
            user: $request->user()
        );

        return $this->successResponse([
            'template' => $template->fresh(),
            'report' => $report,
            'progress' => $this->pipeline->getProgress($report),
        ], 'Template report generated.', 201);
    }

    /**
     * DELETE /api/v1/admin/ai/reports/templates/{id}
     */
    public function destroyTemplate(int $id)
    {
        $template = AiReportSavedTemplate::findOrFail($id);
        $template->delete();

        return $this->successResponse(null, 'Template deleted.');
    }

    /**
     * GET /api/v1/admin/ai/reports/schema
     */
    public function listSchema()
    {
        $entities = $this->schemaCatalog->getActiveCatalog();
        return $this->successResponse([
            'entities' => $entities,
            'categories' => $this->schemaCatalog->getCategories(),
            'count' => $entities->count(),
        ]);
    }

    /**
     * POST /api/v1/admin/ai/reports/schema/sync
     */
    public function syncSchema()
    {
        $result = $this->schemaCatalog->syncCatalog();
        return $this->successResponse($result, 'Schema catalog synchronized with live database.');
    }
}
