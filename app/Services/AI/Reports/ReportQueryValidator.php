<?php

namespace App\Services\AI\Reports;

use InvalidArgumentException;

class ReportQueryValidator
{
    public const ALLOWED_OPERATORS = [
        '=', '!=', '<>', '>', '<', '>=', '<=', 'LIKE', 'NOT LIKE', 'IN', 'NOT IN', 'BETWEEN', 'IS NULL', 'IS NOT NULL',
    ];

    public const ALLOWED_AGGREGATES = [
        'count', 'count_distinct', 'sum', 'avg', 'min', 'max', 'sum_case', 'diff', 'percentage',
    ];

    /**
     * Regex patterns that must never appear in identifiers, aliases, or expressions.
     */
    private const DESTRUCTIVE_SQL_REGEX = '/\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|EXEC|EXECUTE|UNION|INTO\s+OUTFILE|LOAD_FILE|BENCHMARK|SLEEP|GRANT|REVOKE)\b|--|\/\*|\*\/|;/i';

    public function __construct(
        private readonly ReportSchemaCatalogService $catalog,
        private readonly ReportRelationshipPathService $paths,
    ) {}

    /**
     * Strictly validate and normalize a structured QueryPlan against the approved Schema Catalog.
     *
     * @param array<string, mixed> $plan
     * @return array<string, mixed> Normalized safe plan
     * @throws InvalidArgumentException
     */
    public function validateAndNormalize(array $plan, int $maxRows = 500): array
    {
        $maxRows = max(1, min(500, $maxRows));

        $primaryKey = trim((string) ($plan['primary_entity'] ?? ''));
        if ($primaryKey === '' || !$this->isSafeIdentifier($primaryKey)) {
            throw new InvalidArgumentException('QueryPlan is missing a valid primary_entity.');
        }

        $catalogMap = $this->catalog->getActiveCatalog()->keyBy('entity_key');
        if (!isset($catalogMap[$primaryKey])) {
            throw new InvalidArgumentException("Entity [{$primaryKey}] is not in the approved ecomerceNext report catalog.");
        }

        // Collect & validate target entities
        $rawTargets = is_array($plan['target_entities'] ?? null) ? $plan['target_entities'] : [];
        $targetEntities = [];
        foreach ($rawTargets as $t) {
            $tKey = trim((string) $t);
            if ($tKey === '' || $tKey === $primaryKey) {
                continue;
            }
            if (!$this->isSafeIdentifier($tKey) || !isset($catalogMap[$tKey])) {
                throw new InvalidArgumentException("Target entity [{$tKey}] is not an approved catalog table.");
            }
            if (!$this->paths->canJoin($primaryKey, $tKey)) {
                throw new InvalidArgumentException("No approved join path exists between [{$primaryKey}] and [{$tKey}].");
            }
            $targetEntities[] = $tKey;
        }
        $targetEntities = array_values(array_unique($targetEntities));

        $allowedEntities = array_merge([$primaryKey], $targetEntities);

        // Validate select_fields
        $rawSelects = is_array($plan['select_fields'] ?? null) ? $plan['select_fields'] : [];
        if (empty($rawSelects)) {
            throw new InvalidArgumentException('QueryPlan must specify at least one select_field.');
        }

        $selectFields = [];
        $knownAliases = [];
        $hasAggregate = false;

        foreach ($rawSelects as $idx => $field) {
            if (!is_array($field)) {
                continue;
            }

            $aggregate = isset($field['aggregate']) && $field['aggregate'] !== '' ? strtolower(trim((string) $field['aggregate'])) : null;
            $label = trim((string) ($field['label'] ?? ''));
            $alias = trim((string) ($field['as'] ?? ''));

            if ($aggregate !== null) {
                if (!in_array($aggregate, self::ALLOWED_AGGREGATES, true)) {
                    throw new InvalidArgumentException("Aggregate [{$aggregate}] is not allowed.");
                }
                $hasAggregate = true;

                if ($aggregate === 'sum_case') {
                    [$tbl, $col] = $this->resolveTableAndColumn((string) ($field['column'] ?? ''), $field['table'] ?? $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
                    $whenVal = $field['when_value'] ?? $field['value'] ?? null;
                    $this->assertNoDestructiveSql((string) $whenVal, 'sum_case value');
                    $alias = $this->sanitizeAlias($alias ?: "{$aggregate}_{$col}_{$idx}");
                    $selectFields[] = [
                        'aggregate' => 'sum_case',
                        'table' => $tbl,
                        'column' => $col,
                        'when_value' => $whenVal,
                        'as' => $alias,
                        'label' => $label ?: ucwords(str_replace('_', ' ', $alias)),
                        'type' => 'integer',
                    ];
                    $knownAliases[$alias] = true;
                    continue;
                }

                if (in_array($aggregate, ['diff', 'percentage'], true)) {
                    [$tblA, $colA] = $this->resolveTableAndColumn((string) ($field['column'] ?? $field['left_column'] ?? ''), $field['table'] ?? $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
                    [$tblB, $colB] = $this->resolveTableAndColumn((string) ($field['second_column'] ?? $field['right_column'] ?? ''), $field['second_table'] ?? $tblA, $allowedEntities, $catalogMap, $targetEntities);
                    $alias = $this->sanitizeAlias($alias ?: "{$aggregate}_{$colA}_{$idx}");
                    $selectFields[] = [
                        'aggregate' => $aggregate,
                        'table' => $tblA,
                        'column' => $colA,
                        'second_table' => $tblB,
                        'second_column' => $colB,
                        'as' => $alias,
                        'label' => $label ?: ucwords(str_replace('_', ' ', $alias)),
                        'type' => $aggregate === 'percentage' ? 'percentage' : 'number',
                    ];
                    $knownAliases[$alias] = true;
                    continue;
                }

                $colSpec = trim((string) ($field['column'] ?? '*'));
                if ($aggregate === 'count' && ($colSpec === '*' || $colSpec === '')) {
                    $tbl = $primaryKey;
                    $col = $catalogMap[$primaryKey]->primary_key ?: 'id';
                } else {
                    [$tbl, $col] = $this->resolveTableAndColumn($colSpec, $field['table'] ?? $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
                }

                $colMeta = $catalogMap[$tbl]->columns[$col] ?? ['type' => 'number', 'label' => $col];
                $type = in_array($aggregate, ['count', 'count_distinct'], true)
                    ? 'integer'
                    : ($colMeta['type'] === 'currency' ? 'currency' : 'number');

                $alias = $this->sanitizeAlias($alias ?: "{$aggregate}_{$col}");
                $selectFields[] = [
                    'aggregate' => $aggregate,
                    'table' => $tbl,
                    'column' => $col,
                    'as' => $alias,
                    'label' => $label ?: (ucfirst($aggregate) . ' of ' . ($colMeta['label'] ?? $col)),
                    'type' => $type,
                ];
                $knownAliases[$alias] = true;
            } else {
                $colSpec = trim((string) ($field['column'] ?? ''));
                [$tbl, $col] = $this->resolveTableAndColumn($colSpec, $field['table'] ?? $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
                $colMeta = $catalogMap[$tbl]->columns[$col] ?? ['type' => 'string', 'label' => $col];
                $dateTrunc = isset($field['date_trunc']) ? strtolower(trim((string) $field['date_trunc'])) : null;
                if ($dateTrunc !== null && !in_array($dateTrunc, ['day', 'month', 'year'], true)) {
                    $dateTrunc = null;
                }
                $alias = $this->sanitizeAlias($alias ?: ($tbl === $primaryKey ? $col : "{$tbl}_{$col}"));
                $selectFields[] = [
                    'aggregate' => null,
                    'table' => $tbl,
                    'column' => $col,
                    'date_trunc' => $dateTrunc,
                    'as' => $alias,
                    'label' => $label ?: ($colMeta['label'] ?? ucwords(str_replace('_', ' ', $col))),
                    'type' => $dateTrunc ? 'string' : ($colMeta['type'] ?? 'string'),
                ];
                $knownAliases[$alias] = true;
            }
        }

        if (empty($selectFields)) {
            throw new InvalidArgumentException('No valid select_fields remained after validation.');
        }

        // Validate filters
        $filters = [];
        foreach ((array) ($plan['filters'] ?? []) as $f) {
            if (!is_array($f) || empty($f['column'])) {
                continue;
            }
            $op = strtoupper(trim((string) ($f['operator'] ?? '=')));
            if (!in_array($op, self::ALLOWED_OPERATORS, true)) {
                throw new InvalidArgumentException("Filter operator [{$op}] is not allowed.");
            }
            [$tbl, $col] = $this->resolveTableAndColumn((string) $f['column'], $f['table'] ?? $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
            $val = $f['value'] ?? null;

            if (is_string($val)) {
                $this->assertNoDestructiveSql($val, 'filter value');
            } elseif (is_array($val)) {
                foreach ($val as $vItem) {
                    if (is_string($vItem)) {
                        $this->assertNoDestructiveSql($vItem, 'filter array value');
                    }
                }
            }

            if (in_array($op, ['IN', 'NOT IN'], true) && !is_array($val)) {
                $val = array_values(array_filter(array_map('trim', explode(',', (string) $val)), fn ($v) => $v !== ''));
            }
            if ($op === 'BETWEEN' && (!is_array($val) || count($val) !== 2)) {
                throw new InvalidArgumentException("BETWEEN filter on [{$tbl}.{$col}] requires an array of exactly 2 values.");
            }

            $filters[] = [
                'table' => $tbl,
                'column' => $col,
                'operator' => $op,
                'value' => $val,
            ];
        }

        // Validate date_range
        $dateRange = null;
        if (is_array($plan['date_range'] ?? null)) {
            $dr = $plan['date_range'];
            $from = !empty($dr['from']) ? trim((string) $dr['from']) : null;
            $to = !empty($dr['to']) ? trim((string) $dr['to']) : null;
            if ($from && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
                $from = null;
            }
            if ($to && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
                $to = null;
            }

            $filterColSpec = trim((string) ($dr['filter_column'] ?? ''));
            if ($filterColSpec !== '') {
                [$dTbl, $dCol] = $this->resolveTableAndColumn($filterColSpec, $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
            } else {
                $dTbl = $primaryKey;
                $dCol = $catalogMap[$primaryKey]->date_column;
            }

            if ($dCol && ($from || $to)) {
                $dateRange = [
                    'from' => $from,
                    'to' => $to,
                    'label' => trim((string) ($dr['label'] ?? ($from && $to ? "{$from} to {$to}" : 'Custom Range'))),
                    'table' => $dTbl,
                    'column' => $dCol,
                    'filter_column' => "{$dTbl}.{$dCol}",
                    'is_explicit' => (bool) ($dr['is_explicit'] ?? false),
                ];
            }
        }

        // Validate group_by + enforce ONLY_FULL_GROUP_BY automatically when aggregates exist
        $groupBy = [];
        foreach ((array) ($plan['group_by'] ?? []) as $gb) {
            $gbStr = trim((string) $gb);
            if ($gbStr === '') {
                continue;
            }
            if (isset($knownAliases[$gbStr])) {
                $groupBy[] = ['alias' => $gbStr];
                continue;
            }
            [$gTbl, $gCol] = $this->resolveTableAndColumn($gbStr, $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
            $groupBy[] = ['table' => $gTbl, 'column' => $gCol];
        }

        if ($hasAggregate) {
            foreach ($selectFields as $sf) {
                if ($sf['aggregate'] === null) {
                    $alreadyGrouped = false;
                    foreach ($groupBy as $g) {
                        if (($g['alias'] ?? null) === $sf['as']) {
                            $alreadyGrouped = true;
                            break;
                        }
                        if (empty($sf['date_trunc']) && ($g['table'] ?? null) === $sf['table'] && ($g['column'] ?? null) === $sf['column']) {
                            $alreadyGrouped = true;
                            break;
                        }
                    }
                    if (!$alreadyGrouped) {
                        $groupBy[] = !empty($sf['date_trunc'])
                            ? ['alias' => $sf['as'], 'table' => $sf['table'], 'column' => $sf['column'], 'date_trunc' => $sf['date_trunc']]
                            : ['table' => $sf['table'], 'column' => $sf['column']];
                    }
                }
            }
        }

        // Validate having
        $having = [];
        foreach ((array) ($plan['having'] ?? []) as $h) {
            if (!is_array($h) || empty($h['column'])) {
                continue;
            }
            $hCol = trim((string) $h['column']);
            $hOp = strtoupper(trim((string) ($h['operator'] ?? '>')));
            if (!in_array($hOp, ['=', '!=', '>', '<', '>=', '<='], true)) {
                throw new InvalidArgumentException("Having operator [{$hOp}] is not allowed.");
            }
            if (!isset($knownAliases[$hCol])) {
                continue;
            }
            if (!is_numeric($h['value'] ?? null)) {
                continue;
            }
            $having[] = [
                'alias' => $hCol,
                'operator' => $hOp,
                'value' => (float) $h['value'],
            ];
        }

        // Validate sort
        $sort = [];
        foreach ((array) ($plan['sort'] ?? []) as $s) {
            if (!is_array($s) || empty($s['column'])) {
                continue;
            }
            $sCol = trim((string) $s['column']);
            $dir = strtolower(trim((string) ($s['direction'] ?? 'desc'))) === 'asc' ? 'asc' : 'desc';
            if (isset($knownAliases[$sCol])) {
                $sort[] = ['alias' => $sCol, 'direction' => $dir];
                continue;
            }
            try {
                [$sTbl, $sColName] = $this->resolveTableAndColumn($sCol, $primaryKey, $allowedEntities, $catalogMap, $targetEntities);
                $sort[] = ['table' => $sTbl, 'column' => $sColName, 'direction' => $dir];
            } catch (InvalidArgumentException) {
                // Skip invalid sort column safely
            }
        }

        $limit = max(1, min($maxRows, (int) ($plan['limit'] ?? 100)));

        // Re-sync target_entities with any entity auto-added while resolving qualified columns
        $finalTargets = array_values(array_unique(array_filter(
            $targetEntities,
            fn ($t) => $t !== $primaryKey
        )));

        return [
            'is_relevant' => true,
            'category' => trim((string) ($plan['category'] ?? $catalogMap[$primaryKey]->category ?? 'General')),
            'report_title' => trim((string) ($plan['report_title'] ?? 'ecomerceNext Business Report')),
            'primary_entity' => $primaryKey,
            'target_entities' => $finalTargets,
            'select_fields' => $selectFields,
            'filters' => $filters,
            'date_range' => $dateRange,
            'group_by' => $groupBy,
            'having' => $having,
            'sort' => $sort,
            'limit' => $limit,
            'chart_hint' => isset($plan['chart_hint']) ? strtolower(trim((string) $plan['chart_hint'])) : null,
        ];
    }

    /**
     * @param array<int, string> $allowedEntities
     * @param \Illuminate\Support\Collection<string, \App\Models\AI\AiReportSchemaCatalog> $catalogMap
     * @param array<int, string> $targetEntities
     * @return array{0: string, 1: string}
     */
    private function resolveTableAndColumn(
        string $rawColumn,
        ?string $defaultTable,
        array &$allowedEntities,
        $catalogMap,
        array &$targetEntities
    ): array {
        $rawColumn = trim($rawColumn);
        $this->assertNoDestructiveSql($rawColumn, 'column reference');

        if (str_contains($rawColumn, '.')) {
            [$tbl, $col] = explode('.', $rawColumn, 2);
            $tbl = trim($tbl);
            $col = trim($col);
        } else {
            $tbl = trim((string) $defaultTable);
            $col = $rawColumn;
        }

        if (!$this->isSafeIdentifier($tbl) || !$this->isSafeIdentifier($col)) {
            throw new InvalidArgumentException("Invalid column reference [{$rawColumn}].");
        }

        if (in_array($col, ReportSchemaCatalogService::SENSITIVE_COLUMN_DENYLIST, true)) {
            throw new InvalidArgumentException("Access to sensitive column [{$tbl}.{$col}] is strictly forbidden.");
        }

        if (!isset($catalogMap[$tbl])) {
            throw new InvalidArgumentException("Table [{$tbl}] is not in the approved schema catalog.");
        }

        $primary = $allowedEntities[0];
        if (!in_array($tbl, $allowedEntities, true)) {
            if (!$this->paths->canJoin($primary, $tbl)) {
                throw new InvalidArgumentException("Entity [{$tbl}] cannot be joined to primary entity [{$primary}].");
            }
            $allowedEntities[] = $tbl;
            $targetEntities[] = $tbl;
        }

        $cols = (array) $catalogMap[$tbl]->columns;
        if (!isset($cols[$col])) {
            throw new InvalidArgumentException("Column [{$col}] is not an approved column on [{$tbl}].");
        }

        return [$tbl, $col];
    }

    private function isSafeIdentifier(string $val): bool
    {
        return (bool) preg_match('/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/', $val);
    }

    private function sanitizeAlias(string $raw): string
    {
        $clean = preg_replace('/[^a-zA-Z0-9_]/', '_', $raw) ?: 'col';
        if (preg_match('/^\d/', $clean)) {
            $clean = 'c_' . $clean;
        }
        return substr($clean, 0, 56);
    }

    private function assertNoDestructiveSql(string $value, string $context): void
    {
        if (preg_match(self::DESTRUCTIVE_SQL_REGEX, $value)) {
            throw new InvalidArgumentException("Blocked unsafe SQL pattern detected in {$context}.");
        }
    }
}
