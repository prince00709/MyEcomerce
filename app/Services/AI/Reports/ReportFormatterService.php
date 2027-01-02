<?php

namespace App\Services\AI\Reports;

use App\Models\AI\AiFeatureSetting;
use App\Models\User;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\DTOs\AiProviderException;
use App\Services\AI\DTOs\AiRequest;

class ReportFormatterService
{
    public function __construct(
        private readonly AiConfigService $config,
        private readonly AiGatewayService $gateway,
        private readonly ReportIntentService $intentService,
    ) {}

    /**
     * Build a Recharts-compatible chart configuration from the returned columns and rows.
     *
     * @param array<int, array{key: string, label: string, type: string}> $columns
     * @param array<int, array<string, mixed>> $rows
     * @return array<string, mixed>|null
     */
    public function buildChartConfig(array $columns, array $rows, ?string $chartHint = null): ?array
    {
        if (empty($rows) || count($columns) < 2) {
            return null;
        }

        // Find best categorical / time-series X-axis column
        $xCol = null;
        foreach ($columns as $c) {
            if (in_array($c['type'], ['string', 'date', 'datetime'], true)) {
                $xCol = $c;
                break;
            }
        }
        if (!$xCol) {
            $xCol = $columns[0];
        }

        // Find numeric Y-axis metric columns (excluding IDs)
        $yCols = array_values(array_filter(
            $columns,
            fn (array $c) => $c['key'] !== $xCol['key']
                && in_array($c['type'], ['currency', 'integer', 'number', 'percentage'], true)
                && !preg_match('/(^id$|_id$)/i', $c['key'])
        ));

        if (empty($yCols)) {
            return null;
        }

        $series = array_map(
            fn (array $c) => [
                'key' => $c['key'],
                'label' => $c['label'],
                'type' => $c['type'],
            ],
            array_slice($yCols, 0, 3)
        );

        $isTimeSeries = in_array($xCol['type'], ['date', 'datetime'], true)
            || preg_match('/(date|month|day|year|created_at)/i', $xCol['key']);

        $allowedTypes = ['bar', 'line', 'area', 'pie'];
        if ($chartHint && in_array($chartHint, $allowedTypes, true)) {
            $chartType = $chartHint;
        } elseif ($isTimeSeries) {
            $chartType = 'line';
        } elseif (count($rows) <= 6 && count($series) === 1) {
            $chartType = 'pie';
        } else {
            $chartType = 'bar';
        }

        $chartRows = array_slice($rows, 0, 20);
        $data = array_map(function (array $row) use ($xCol, $series) {
            $point = [
                'name' => (string) ($row[$xCol['key']] ?? 'N/A'),
            ];
            foreach ($series as $s) {
                $point[$s['key']] = isset($row[$s['key']]) && is_numeric($row[$s['key']]) ? (float) $row[$s['key']] : 0;
            }
            return $point;
        }, $chartRows);

        return [
            'type' => $chartType,
            'x_key' => 'name',
            'x_label' => $xCol['label'],
            'series' => $series,
            'data' => $data,
        ];
    }

    /**
     * Generate executive AI insights grounded strictly in the actual returned database rows.
     * Degrades cleanly to deterministic summary bullets if insights are disabled or provider fails.
     *
     * @param array<int, array<string, mixed>> $summaryCards
     * @param array<int, array{key: string, label: string, type: string}> $columns
     * @param array<int, array<string, mixed>> $rows
     * @return array{
     *   insights: array{summary: string, observations: array<int, string>, trends: array<int, string>, recommendations: array<int, string>},
     *   token_usage: array{input_tokens: int, output_tokens: int, total_tokens: int}
     * }
     */
    public function generateInsights(
        string $title,
        string $prompt,
        array $summaryCards,
        array $columns,
        array $rows,
        string $language,
        ?User $user,
        string $aiMode = 'ai'
    ): array {
        $zeroUsage = ['input_tokens' => 0, 'output_tokens' => 0, 'total_tokens' => 0];
        $feature = $this->config->getFeature(AiFeatureSetting::FEATURE_REPORT_GENERATOR);
        $insightsEnabled = (bool) data_get($feature?->config, 'generate_insights', true);

        if (!$insightsEnabled || empty($rows) || $aiMode === 'fallback') {
            return [
                'insights' => $this->buildDeterministicInsights($title, $summaryCards, $rows, $language),
                'token_usage' => $zeroUsage,
            ];
        }

        $maxRowsToAi = max(5, min(100, (int) data_get($feature?->config, 'max_rows_to_ai', 50)));
        $sampleRows = array_slice($rows, 0, $maxRowsToAi);

        $currencyCode = function_exists('base_currency_code') ? base_currency_code() : 'BDT';
        $sysPrompt = "You are an ecomerceNext Executive Business Analyst (store currency: {$currencyCode}). "
            . "Given REAL database report results, return strictly valid JSON with keys:\n"
            . "{\n"
            . "  \"summary\": \"2-3 sentence executive summary citing exact numbers from the data\",\n"
            . "  \"observations\": [\"3 concise data-backed observations\"],\n"
            . "  \"trends\": [\"2 concise patterns or anomalies\"],\n"
            . "  \"recommendations\": [\"2-3 practical business actions for ecomerceNext leadership\"]\n"
            . "}\n"
            . "NEVER invent numbers not present in the provided rows. Write in language code: {$language}.";

        $payload = json_encode([
            'report_title' => $title,
            'original_question' => $prompt,
            'total_rows' => count($rows),
            'summary_cards' => $summaryCards,
            'columns' => $columns,
            'sample_rows' => $sampleRows,
        ], JSON_UNESCAPED_UNICODE);

        try {
            $resp = $this->gateway->execute(
                featureKey: AiFeatureSetting::FEATURE_REPORT_GENERATOR,
                request: new AiRequest(
                    systemPrompt: $sysPrompt,
                    messages: [['role' => 'user', 'content' => $payload ?: '{}']],
                    temperature: 0.25,
                    maxOutputTokens: 900,
                    jsonMode: true,
                ),
                context: ['user' => $user]
            );

            $parsed = $this->intentService->parseJsonObject($resp->content);
            if (is_array($parsed) && !empty($parsed['summary'])) {
                return [
                    'insights' => [
                        'summary' => (string) $parsed['summary'],
                        'observations' => array_values(array_map('strval', (array) ($parsed['observations'] ?? []))),
                        'trends' => array_values(array_map('strval', (array) ($parsed['trends'] ?? []))),
                        'recommendations' => array_values(array_map('strval', (array) ($parsed['recommendations'] ?? []))),
                    ],
                    'token_usage' => [
                        'input_tokens' => $resp->usage->inputTokens,
                        'output_tokens' => $resp->usage->outputTokens,
                        'total_tokens' => $resp->usage->totalTokens,
                    ],
                ];
            }
        } catch (AiProviderException) {
            // Fall through to deterministic summary without failing the report
        }

        return [
            'insights' => $this->buildDeterministicInsights($title, $summaryCards, $rows, $language),
            'token_usage' => $zeroUsage,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $summaryCards
     * @param array<int, array<string, mixed>> $rows
     * @return array{summary: string, observations: array<int, string>, trends: array<int, string>, recommendations: array<int, string>}
     */
    private function buildDeterministicInsights(string $title, array $summaryCards, array $rows, string $language): array
    {
        $count = count($rows);
        if ($count === 0) {
            return [
                'summary' => $language === 'ar'
                    ? "لم يتم العثور على سجلات مطابقة لمعايير التقرير ({$title}). جرّب توسيع النطاق الزمني أو إزالة بعض الفلاتر."
                    : "No matching records were found for \"{$title}\" under the selected filters. Try broadening the date range or adjusting the filter criteria.",
                'observations' => ['0 rows matched the validated query criteria.'],
                'trends' => [],
                'recommendations' => ['Expand the date preset to "All Time" or remove narrow status filters to review broader platform activity.'],
            ];
        }

        $kpiHighlights = array_map(
            fn (array $c) => "{$c['label']}: {$c['value']}",
            array_slice($summaryCards, 0, 4)
        );

        return [
            'summary' => "Report \"{$title}\" compiled {$count} verified ecomerceNext records. Key metrics — " . implode(' | ', $kpiHighlights) . '.',
            'observations' => $kpiHighlights,
            'trends' => [
                'All figures are computed deterministically from live ecomerceNext database records.',
            ],
            'recommendations' => [
                'Export this report to PDF or Excel for executive sharing, or use Follow-up Refinement to drill into a specific status, city, or date period.',
            ],
        ];
    }
}
