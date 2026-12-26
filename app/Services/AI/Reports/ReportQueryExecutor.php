<?php

namespace App\Services\AI\Reports;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReportQueryExecutor
{
    public function __construct(
        private readonly ReportSchemaCatalogService $catalog,
        private readonly ReportRelationshipPathService $paths,
    ) {}

    /**
     * Execute a strictly validated QueryPlan using parameterized Laravel Query Builder calls
     * (never raw unvalidated SQL) and compute deterministic KPI summary cards from actual rows.
     *
     * @param array<string, mixed> $plan
     * @return array{
     *   columns: array<int, array{key: string, label: string, type: string}>,
     *   rows: array<int, array<string, mixed>>,
     *   row_count: int,
     *   summary_cards: array<int, array{label: string, value: string, raw_value: float|int, format: string, sublabel?: string}>,
     *   joins_applied: array<int, array{from: string, to: string, from_key: string, to_key: string}>
     * }
     */
    public function execute(array $plan): array
    {
        $catalogMap = $this->catalog->getActiveCatalog()->keyBy('entity_key');
        $primaryEntity = (string) $plan['primary_entity'];
        $primaryTable = $catalogMap[$primaryEntity]->table_name;

        $joins = $this->paths->resolveJoinChain($primaryEntity, (array) ($plan['target_entities'] ?? []));

        $query = DB::table("{$primaryTable} as {$primaryEntity}");

        // Soft-delete guard if table has deleted_at
        if (Schema::hasColumn($primaryTable, 'deleted_at')) {
            $query->whereNull("{$primaryEntity}.deleted_at");
        }

        // Apply approved shortest-path LEFT JOIN chain
        foreach ($joins as $j) {
            $toKey = $j['to'];
            $toTable = $catalogMap[$toKey]->table_name;
            $fromKey = $j['from'];
            $leftCol = "{$fromKey}.{$j['from_key']}";
            $rightCol = "{$toKey}.{$j['to_key']}";

            $query->leftJoin("{$toTable} as {$toKey}", function ($join) use ($leftCol, $rightCol, $toTable, $toKey) {
                $join->on($leftCol, '=', $rightCol);
                if (Schema::hasColumn($toTable, 'deleted_at')) {
                    $join->whereNull("{$toKey}.deleted_at");
                }
            });
        }

        // Build SELECT expressions safely (all identifiers were already strictly regex + allowlist validated)
        $columnsMeta = [];
        $selectExprs = [];
        $dateTruncMap = [];

        foreach ((array) $plan['select_fields'] as $sf) {
            $alias = $sf['as'];
            $columnsMeta[] = [
                'key' => $alias,
                'label' => $sf['label'],
                'type' => $sf['type'] ?? 'string',
            ];

            $agg = $sf['aggregate'] ?? null;
            if ($agg === null) {
                $colRef = "`{$sf['table']}`.`{$sf['column']}`";
                if (!empty($sf['date_trunc'])) {
                    $fmt = match ($sf['date_trunc']) {
                        'year' => '%Y',
                        'month' => '%Y-%m',
                        default => '%Y-%m-%d',
                    };
                    $expr = "DATE_FORMAT({$colRef}, '{$fmt}')";
                    $dateTruncMap[$alias] = $expr;
                    $selectExprs[] = DB::raw("{$expr} as `{$alias}`");
                } else {
                    $selectExprs[] = "{$sf['table']}.{$sf['column']} as {$alias}";
                }
            } elseif ($agg === 'count') {
                $selectExprs[] = DB::raw("COUNT(`{$sf['table']}`.`{$sf['column']}`) as `{$alias}`");
            } elseif ($agg === 'count_distinct') {
                $selectExprs[] = DB::raw("COUNT(DISTINCT `{$sf['table']}`.`{$sf['column']}`) as `{$alias}`");
            } elseif (in_array($agg, ['sum', 'avg', 'min', 'max'], true)) {
                $fn = strtoupper($agg);
                $selectExprs[] = DB::raw("ROUND(COALESCE({$fn}(`{$sf['table']}`.`{$sf['column']}`), 0), 2) as `{$alias}`");
            } elseif ($agg === 'sum_case') {
                $selectExprs[] = DB::raw("SUM(CASE WHEN `{$sf['table']}`.`{$sf['column']}` = ? THEN 1 ELSE 0 END) as `{$alias}`");
                $query->addBinding($sf['when_value'], 'select');
            } elseif ($agg === 'diff') {
                $selectExprs[] = DB::raw("ROUND(COALESCE(SUM(`{$sf['table']}`.`{$sf['column']}`) - SUM(`{$sf['second_table']}`.`{$sf['second_column']}`), 0), 2) as `{$alias}`");
            } elseif ($agg === 'percentage') {
                $selectExprs[] = DB::raw("ROUND(CASE WHEN SUM(`{$sf['second_table']}`.`{$sf['second_column']}`) > 0 THEN (SUM(`{$sf['table']}`.`{$sf['column']}`) / SUM(`{$sf['second_table']}`.`{$sf['second_column']}`)) * 100 ELSE 0 END, 2) as `{$alias}`");
            }
        }

        $query->select($selectExprs);

        // Apply parameterized WHERE filters
        foreach ((array) ($plan['filters'] ?? []) as $f) {
            $colRef = "{$f['table']}.{$f['column']}";
            $op = $f['operator'];
            $val = $f['value'];

            if ($op === 'IS NULL') {
                $query->whereNull($colRef);
            } elseif ($op === 'IS NOT NULL') {
                $query->whereNotNull($colRef);
            } elseif ($op === 'IN') {
                if (!empty($val)) {
                    $query->whereIn($colRef, (array) $val);
                }
            } elseif ($op === 'NOT IN') {
                if (!empty($val)) {
                    $query->whereNotIn($colRef, (array) $val);
                }
            } elseif ($op === 'BETWEEN') {
                $query->whereBetween($colRef, [$val[0], $val[1]]);
            } elseif (in_array($op, ['LIKE', 'NOT LIKE'], true)) {
                $pattern = (string) $val;
                if (!str_contains($pattern, '%')) {
                    $pattern = "%{$pattern}%";
                }
                $query->where($colRef, $op, $pattern);
            } else {
                $query->where($colRef, $op, $val);
            }
        }

        // Apply date_range filter
        if (!empty($plan['date_range']) && is_array($plan['date_range'])) {
            $dr = $plan['date_range'];
            $dateCol = "{$dr['table']}.{$dr['column']}";
            if (!empty($dr['from'])) {
                $query->where($dateCol, '>=', $dr['from'] . ' 00:00:00');
            }
            if (!empty($dr['to'])) {
                $query->where($dateCol, '<=', $dr['to'] . ' 23:59:59');
            }
        }

        // Apply GROUP BY
        foreach ((array) ($plan['group_by'] ?? []) as $gb) {
            if (!empty($gb['alias']) && isset($dateTruncMap[$gb['alias']])) {
                $query->groupBy(DB::raw($dateTruncMap[$gb['alias']]));
            } elseif (!empty($gb['table']) && !empty($gb['column'])) {
                $query->groupBy("{$gb['table']}.{$gb['column']}");
            } elseif (!empty($gb['alias'])) {
                $query->groupBy($gb['alias']);
            }
        }

        // Apply HAVING
        foreach ((array) ($plan['having'] ?? []) as $h) {
            $query->having($h['alias'], $h['operator'], $h['value']);
        }

        // Apply ORDER BY
        foreach ((array) ($plan['sort'] ?? []) as $s) {
            if (!empty($s['alias'])) {
                $query->orderBy($s['alias'], $s['direction']);
            } elseif (!empty($s['table']) && !empty($s['column'])) {
                $query->orderBy("{$s['table']}.{$s['column']}", $s['direction']);
            }
        }

        $limit = max(1, min(500, (int) ($plan['limit'] ?? 100)));
        $rawRows = $query->limit($limit)->get();

        $rows = [];
        foreach ($rawRows as $r) {
            $arr = (array) $r;
            foreach ($columnsMeta as $cm) {
                $k = $cm['key'];
                if (!array_key_exists($k, $arr)) {
                    continue;
                }
                if (in_array($cm['type'], ['currency', 'number', 'percentage'], true) && is_numeric($arr[$k])) {
                    $arr[$k] = round((float) $arr[$k], 2);
                } elseif ($cm['type'] === 'integer' && is_numeric($arr[$k])) {
                    $arr[$k] = (int) $arr[$k];
                } elseif ($cm['type'] === 'boolean' && $arr[$k] !== null) {
                    $arr[$k] = (bool) $arr[$k];
                }
            }
            $rows[] = $arr;
        }

        $summaryCards = $this->computeSummaryCards($columnsMeta, $rows);

        return [
            'columns' => $columnsMeta,
            'rows' => $rows,
            'row_count' => count($rows),
            'summary_cards' => $summaryCards,
            'joins_applied' => $joins,
        ];
    }

    /**
     * Deterministically calculate executive KPI summary cards directly from real database rows.
     *
     * @param array<int, array{key: string, label: string, type: string}> $columns
     * @param array<int, array<string, mixed>> $rows
     * @return array<int, array{label: string, value: string, raw_value: float|int, format: string, sublabel?: string}>
     */
    private function computeSummaryCards(array $columns, array $rows): array
    {
        $rowCount = count($rows);
        $cards = [
            [
                'label' => 'Total Records',
                'value' => number_format($rowCount),
                'raw_value' => $rowCount,
                'format' => 'integer',
                'sublabel' => $rowCount >= 500 ? 'Capped at 500 rows' : 'Verified live rows',
            ],
        ];

        if ($rowCount === 0) {
            return $cards;
        }

        $numericCols = array_values(array_filter(
            $columns,
            fn (array $c) => in_array($c['type'], ['currency', 'integer', 'number', 'percentage'], true)
                && !preg_match('/(^id$|_id$)/i', $c['key'])
        ));

        foreach (array_slice($numericCols, 0, 3) as $col) {
            $key = $col['key'];
            $vals = [];
            foreach ($rows as $r) {
                if (isset($r[$key]) && is_numeric($r[$key])) {
                    $vals[] = (float) $r[$key];
                }
            }
            if (empty($vals)) {
                continue;
            }

            $sum = array_sum($vals);
            $avg = $sum / count($vals);
            $isAvgMetric = str_contains(strtolower($key), 'avg')
                || str_contains(strtolower($col['label']), 'avg')
                || str_contains(strtolower($col['label']), 'rating')
                || $col['type'] === 'percentage';

            $metricVal = $isAvgMetric ? round($avg, 2) : round($sum, 2);

            if ($col['type'] === 'currency') {
                $formatted = base_currency_symbol() . ' ' . number_format($metricVal, 2);
            } elseif ($col['type'] === 'percentage') {
                $formatted = number_format($metricVal, 2) . '%';
            } elseif ($col['type'] === 'integer' && !$isAvgMetric) {
                $formatted = number_format((int) round($metricVal));
            } else {
                $formatted = number_format($metricVal, 2);
            }

            $cards[] = [
                'label' => ($isAvgMetric ? 'Avg ' : 'Total ') . $col['label'],
                'value' => $formatted,
                'raw_value' => $metricVal,
                'format' => $col['type'],
                'sublabel' => $isAvgMetric
                    ? 'Across ' . count($vals) . ' entries'
                    : ('Avg: ' . ($col['type'] === 'currency' ? base_currency_symbol() . ' ' : '') . number_format($avg, 2)),
            ];
        }

        return array_slice($cards, 0, 4);
    }
}
