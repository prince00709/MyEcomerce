<?php

namespace App\Services;

use Illuminate\Database\Migrations\Migrator;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

class DatabaseMigrationInspector
{
    private const NON_COLUMN_METHODS = [
        'foreign', 'dropForeign', 'dropUnique', 'dropIndex', 'dropPrimary', 'dropMorphs',
        'unique', 'index', 'primary', 'fullText', 'spatialIndex', 'rawIndex',
        'dropTimestamps', 'dropTimestampsTz', 'dropSoftDeletes', 'dropSoftDeletesTz',
        'dropRememberToken', 'dropConstrainedForeignId', 'dropColumn', 'renameColumn',
    ];

    private const MULTI_COLUMN_METHODS = [
        'timestamps' => ['created_at', 'updated_at'],
        'timestampsTz' => ['created_at', 'updated_at'],
        'nullableTimestamps' => ['created_at', 'updated_at'],
        'nullableTimestampsTz' => ['created_at', 'updated_at'],
        'softDeletes' => ['deleted_at'],
        'softDeletesTz' => ['deleted_at'],
        'rememberToken' => ['remember_token'],
    ];

    private const MORPH_METHODS = ['morphs', 'nullableMorphs', 'uuidMorphs', 'nullableUuidMorphs'];

    public function paths(Migrator $migrator): array
    {
        $paths = array_merge([database_path('migrations')], $migrator->paths());

        return array_values(array_unique(array_filter($paths, fn ($path) => is_dir($path))));
    }

    public function migrationFiles(Migrator $migrator): array
    {
        return $migrator->getMigrationFiles($this->paths($migrator));
    }

    public function inspect(Migrator $migrator): array
    {
        $files = $this->migrationFiles($migrator);
        $repository = $migrator->getRepository();
        $batches = $repository->getMigrationBatches();
        $ran = array_flip($repository->getRan());
        $tableColumns = [];
        $tableExists = [];
        $parsedFiles = [];
        $allTables = [];

        foreach ($files as $name => $path) {
            $parsedFiles[$name] = $this->parseFile($name, $path);
            foreach ($parsedFiles[$name]['tables'] as $table) {
                $allTables[$table] = true;
            }
        }

        $references = $this->codeReferences(array_keys($allTables));

        $migrations = [];
        foreach ($files as $name => $path) {
            $parsed = $parsedFiles[$name];
            $status = isset($ran[$name]) ? 'ran' : ($migrator->shouldSkip($path) ? 'skipped' : 'pending');
            $missingTables = [];
            $missingColumns = [];
            $tableStatus = [];
            $operations = $parsed['operations'];
            $columnsByTable = [];
            $indexOnlyTables = [];

            foreach ($operations as $operation) {
                if ($operation['action'] === 'data') {
                    continue;
                }
                $table = $operation['table'];
                $columnsByTable[$table] = array_values(array_unique(array_merge(
                    $columnsByTable[$table] ?? [],
                    $operation['columns']
                )));
                if (!empty($operation['indexes_only'])) {
                    $indexOnlyTables[$table] = true;
                }
            }

            foreach ($columnsByTable as $table => $columns) {
                if (!array_key_exists($table, $tableExists)) {
                    $tableExists[$table] = Schema::hasTable($table);
                }
                $exists = $tableExists[$table];

                if (!$exists) {
                    $missingTables[$table] = true;
                    $missingForTable = $columns;
                } else {
                    if (!isset($tableColumns[$table])) {
                        $tableColumns[$table] = Schema::getColumnListing($table);
                    }
                    $missingForTable = array_values(array_diff($columns, $tableColumns[$table]));
                    foreach ($missingForTable as $column) {
                        $missingColumns[$table . '.' . $column] = ['table' => $table, 'column' => $column];
                    }
                }

                $tableStatus[$table] = [
                    'name' => $table,
                    'exists' => $exists,
                    'columns' => $columns,
                    'missing_columns' => $missingForTable,
                ];
            }

            $missingTables = array_keys($missingTables);
            $hasAnyColumnOperations = false;
            foreach ($columnsByTable as $columns) {
                if ($columns !== []) {
                    $hasAnyColumnOperations = true;
                    break;
                }
            }
            $indexesOnlyMigration = !$hasAnyColumnOperations && $indexOnlyTables !== [];
            $schemaState = $this->schemaState($status, $operations, $missingTables, $missingColumns, $indexesOnlyMigration);
            $tables = $parsed['tables'];
            $usedBy = [];
            foreach ($tables as $table) {
                foreach ($references[$table] ?? [] as $file) {
                    $usedBy[$file] = true;
                }
            }
            $usedBy = array_keys($usedBy);
            sort($usedBy);
            $usedBy = array_slice($usedBy, 0, 6);
            $usedInCode = $usedBy !== [];
            $requirement = $this->requirement($status, $schemaState, $usedInCode);

            $migrations[] = [
                'name' => $name,
                'title' => Str::headline(preg_replace('/^\d{4}_\d{2}_\d{2}_(\d{6}_)?/', '', $name)),
                'status' => $status,
                'batch' => $batches[$name] ?? null,
                'source' => $parsed['source'],
                'package' => $parsed['package'],
                'file' => $parsed['file'],
                'operations' => $operations,
                'tables' => $tables,
                'table_status' => array_values($tableStatus),
                'missing_tables' => $missingTables,
                'missing_columns' => array_values($missingColumns),
                'schema_state' => $schemaState,
                'used_in_code' => $usedInCode,
                'used_by' => $usedBy,
                'required' => $requirement === 'required',
                'requirement' => $requirement,
            ];
        }

        $pending = array_filter($migrations, fn ($migration) => $migration['status'] === 'pending');
        $existingSchema = array_filter($pending, fn ($migration) => $migration['schema_state'] === 'complete');
        $needsRun = array_filter($pending, fn ($migration) => $migration['schema_state'] !== 'complete');

        return [
            'summary' => [
                'total' => count($migrations),
                'ran' => count(array_filter($migrations, fn ($migration) => $migration['status'] === 'ran')),
                'pending' => count($pending),
                'skipped' => count(array_filter($migrations, fn ($migration) => $migration['status'] === 'skipped')),
                'existing_schema' => count($existingSchema),
                'needs_run' => count($needsRun),
                'required' => count(array_filter($pending, fn ($migration) => $migration['requirement'] === 'required')),
                'optional' => count(array_filter($pending, fn ($migration) => $migration['requirement'] === 'optional')),
                'review' => count(array_filter($pending, fn ($migration) => $migration['requirement'] === 'review')),
            ],
            'migrations' => $migrations,
        ];
    }

    private function requirement(string $status, string $schemaState, bool $usedInCode): string
    {
        if ($status === 'ran') {
            return 'applied';
        }
        if ($status === 'skipped') {
            return 'skipped';
        }
        if ($schemaState === 'complete') {
            return 'already_present';
        }
        if ($schemaState === 'unknown') {
            return 'review';
        }

        return $usedInCode ? 'required' : 'optional';
    }

    private function schemaState(string $status, array $operations, array $missingTables, array $missingColumns, bool $indexesOnlyMigration = false): string
    {
        $schemaOps = array_filter($operations, fn ($operation) => $operation['action'] !== 'data');
        if ($schemaOps !== []) {
            if ($missingTables === [] && $missingColumns === []) {
                return $indexesOnlyMigration ? 'unknown' : 'complete';
            }

            $existingTargets = [];
            foreach ($schemaOps as $operation) {
                if (Schema::hasTable($operation['table'])) {
                    $existingTargets[$operation['table']] = true;
                }
            }

            return $existingTargets === [] ? 'missing' : 'partial';
        }

        $dataOps = array_filter($operations, fn ($operation) => $operation['action'] === 'data');
        if ($dataOps !== []) {
            $known = array_filter($dataOps, fn ($operation) => $operation['present'] !== null);
            if ($known === []) {
                return 'unknown';
            }
            $present = array_filter($known, fn ($operation) => $operation['present'] === true);
            if (count($present) === count($known)) {
                return 'complete';
            }

            return count($present) > 0 ? 'partial' : 'missing';
        }

        return 'unknown';
    }

    private function parseFile(string $name, string $path): array
    {
        $source = is_file($path) ? (string) @file_get_contents($path) : '';
        $upBody = $this->upBody($source);
        $operations = [];
        $tables = [];

        foreach ($this->schemaBlocks($upBody, 'create') as $block) {
            $columns = $this->columnsFromBlock($block['body']);
            $operations[] = ['action' => 'create_table', 'table' => $block['table'], 'columns' => $columns];
            $tables[$block['table']] = true;
        }

        foreach ($this->schemaBlocks($upBody, 'table') as $block) {
            $columns = $this->columnsFromBlock($block['body']);
            $operation = [
                'action' => 'alter_table',
                'table' => $block['table'],
                'columns' => $columns,
                'column_definitions' => $this->columnDefinitionsFromBlock($block['body']),
            ];
            if ($columns === [] && preg_match('/->\s*(unique|index|primary|foreign)\s*\(/', $block['body'])) {
                $operation['indexes_only'] = true;
            }
            $operations[] = $operation;
            $tables[$block['table']] = true;
        }

        if (preg_match_all('/DB::table\s*\(\s*[\'"]([^\'"]+)[\'"]\s*\)/', $upBody, $matches, PREG_OFFSET_CAPTURE)) {
            $seen = [];
            foreach ($matches[1] as $index => $match) {
                $table = $match[0];
                if (isset($seen[$table])) {
                    continue;
                }
                $seen[$table] = true;
                $snippet = substr($upBody, $match[1], 360);
                $keyColumn = null;
                $keyValue = null;
                if (preg_match('/->where\s*\(\s*[\'"]([^\'"]+)[\'"]\s*,\s*[\'"]([^\'"]+)[\'"]\s*\)/', $snippet, $where)) {
                    $keyColumn = $where[1];
                    $keyValue = $where[2];
                }
                $present = null;
                if ($keyColumn !== null && Schema::hasTable($table)) {
                    $present = DB::table($table)->where($keyColumn, $keyValue)->exists();
                }
                $operations[] = [
                    'action' => 'data',
                    'table' => $table,
                    'key_column' => $keyColumn,
                    'key_value' => $keyValue,
                    'present' => $present,
                ];
                $tables[$table] = true;
            }
        }

        [$sourceType, $package] = $this->sourceInfo($path);
        $relativePath = str_replace('\\', '/', ltrim(str_replace(base_path(), '', $path), '/\\'));

        return [
            'source' => $sourceType,
            'package' => $package,
            'file' => $relativePath,
            'tables' => array_keys($tables),
            'operations' => $operations,
        ];
    }

    private function sourceInfo(string $path): array
    {
        $normalized = str_replace('\\', '/', $path);
        $appMigrations = str_replace('\\', '/', database_path('migrations'));
        if (str_starts_with($normalized, $appMigrations)) {
            return ['application', null];
        }
        if (preg_match('#/vendor/([^/]+)/([^/]+)/#', $normalized, $match)) {
            return ['package', $match[1] . '/' . $match[2]];
        }

        return ['package', 'other'];
    }

    private function upBody(string $source): string
    {
        $tokens = token_get_all($source);
        $count = count($tokens);
        for ($i = 0; $i < $count; $i++) {
            if (!is_array($tokens[$i]) || $tokens[$i][0] !== T_FUNCTION) {
                continue;
            }
            $name = null;
            for ($j = $i + 1; $j < $count; $j++) {
                if (is_array($tokens[$j]) && in_array($tokens[$j][0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                    continue;
                }
                if (is_array($tokens[$j]) && $tokens[$j][0] === T_STRING) {
                    $name = strtolower($tokens[$j][1]);
                }
                break;
            }
            if ($name !== 'up') {
                continue;
            }
            $open = $j + 1;
            while ($open < $count && $tokens[$open] !== '{' && $tokens[$open] !== ';') {
                $open++;
            }
            if ($open >= $count || $tokens[$open] !== '{') {
                continue;
            }
            $depth = 0;
            $body = '';
            for ($k = $open; $k < $count; $k++) {
                $text = is_array($tokens[$k]) ? $tokens[$k][1] : $tokens[$k];
                $body .= $text;
                if ($tokens[$k] === '{') {
                    $depth++;
                } elseif ($tokens[$k] === '}') {
                    $depth--;
                    if ($depth === 0) {
                        break;
                    }
                }
            }

            return $body;
        }

        return '';
    }

    private function schemaBlocks(string $body, string $method): array
    {
        $pattern = '/Schema::' . $method . '\s*\(\s*[\'"]([^\'"]+)[\'"]\s*,\s*function\s*\([^)]*\)\s*(?:use\s*\([^)]*\)\s*)?\{/';
        preg_match_all($pattern, $body, $matches, PREG_OFFSET_CAPTURE);
        $blocks = [];
        foreach ($matches[0] as $index => $match) {
            $open = $match[1] + strlen($match[0]) - 1;
            $blocks[] = [
                'table' => $matches[1][$index][0],
                'body' => $this->braceBlock($body, $open),
            ];
        }

        return $blocks;
    }

    private function braceBlock(string $text, int $openPos): string
    {
        $length = strlen($text);
        $depth = 0;
        $start = $openPos;
        $quote = null;
        $lineComment = false;
        $blockComment = false;

        for ($i = $openPos; $i < $length; $i++) {
            $char = $text[$i];
            $next = $text[$i + 1] ?? '';
            if ($lineComment) {
                if ($char === "\n") {
                    $lineComment = false;
                }
                continue;
            }
            if ($blockComment) {
                if ($char === '*' && $next === '/') {
                    $blockComment = false;
                    $i++;
                }
                continue;
            }
            if ($quote !== null) {
                if ($char === '\\') {
                    $i++;
                    continue;
                }
                if ($char === $quote) {
                    $quote = null;
                }
                continue;
            }
            if ($char === '\'' || $char === '"') {
                $quote = $char;
                continue;
            }
            if ($char === '/' && $next === '/') {
                $lineComment = true;
                $i++;
                continue;
            }
            if ($char === '/' && $next === '*') {
                $blockComment = true;
                $i++;
                continue;
            }
            if ($char === '{') {
                $depth++;
                if ($depth === 1) {
                    $start = $i;
                }
            } elseif ($char === '}') {
                $depth--;
                if ($depth === 0) {
                    return substr($text, $start + 1, $i - $start - 1);
                }
            }
        }

        return '';
    }

    private function columnsFromBlock(string $block): array
    {
        $columns = [];
        foreach ($this->columnCallsFromBlock($block) as $call) {
            $method = $call['method'];
            $args = $call['args'];
            if ($method === 'id') {
                $columns[] = 'id';
                continue;
            }
            if (isset(self::MULTI_COLUMN_METHODS[$method])) {
                foreach (self::MULTI_COLUMN_METHODS[$method] as $column) {
                    $columns[] = $column;
                }
                continue;
            }
            if (in_array($method, self::MORPH_METHODS, true)) {
                if (preg_match('/^\s*[\'"]([^\'"]+)[\'"]/', $args, $arg)) {
                    $columns[] = $arg[1] . '_type';
                    $columns[] = $arg[1] . '_id';
                }
                continue;
            }
            if (in_array($method, self::NON_COLUMN_METHODS, true)) {
                continue;
            }
            if (preg_match('/^\s*[\'"]([^\'"]+)[\'"]/', $args, $arg)) {
                $columns[] = $arg[1];
            }
        }

        return array_values(array_unique($columns));
    }

    private function columnCallsFromBlock(string $block): array
    {
        $calls = [];
        preg_match_all('/\$(table|blueprint)->([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/', $block, $matches, PREG_OFFSET_CAPTURE);
        foreach ($matches[0] as $index => $match) {
            $end = $match[1] + strlen($match[0]);
            $semicolon = strpos($block, ';', $end);
            $chain = substr($block, $end, ($semicolon === false ? strlen($block) : $semicolon) - $end);
            $calls[] = [
                'method' => $matches[2][$index][0],
                'args' => $matches[3][$index][0],
                'chain' => $chain,
            ];
        }

        return $calls;
    }

    private function columnDefinitionsFromBlock(string $block): array
    {
        $definitions = [];
        foreach ($this->columnCallsFromBlock($block) as $call) {
            $method = $call['method'];
            if ($method === 'id' || isset(self::MULTI_COLUMN_METHODS[$method]) || in_array($method, self::MORPH_METHODS, true) || in_array($method, self::NON_COLUMN_METHODS, true)) {
                continue;
            }
            if (!preg_match('/^\s*[\'"]([^\'"]+)[\'"]/', $call['args'], $arg)) {
                continue;
            }
            $column = $arg[1];
            $defaultRaw = null;
            $defaultPresent = preg_match('/->default\s*\(([^)]*)\)/', $call['chain'], $defaultMatch) === 1;
            if ($defaultPresent) {
                $defaultRaw = trim($defaultMatch[1]);
            }
            $definitions[$column] = [
                'method' => $method,
                'args' => $call['args'],
                'nullable' => preg_match('/->nullable\s*\(/', $call['chain']) === 1,
                'default_present' => $defaultPresent,
                'default_raw' => $defaultRaw,
                'use_current' => preg_match('/->useCurrent\s*\(/', $call['chain']) === 1,
            ];
        }

        return $definitions;
    }

    public function repairMissingColumns(array $migration): array
    {
        if (($migration['schema_state'] ?? null) !== 'partial' || !empty($migration['missing_tables'])) {
            throw new \RuntimeException('Only missing columns on existing tables can be repaired automatically.');
        }

        $missingByTable = [];
        foreach ($migration['table_status'] ?? [] as $status) {
            if (!empty($status['missing_columns'])) {
                $missingByTable[$status['name']] = $status['missing_columns'];
            }
        }
        if ($missingByTable === []) {
            throw new \RuntimeException('No missing columns were found.');
        }

        $added = [];
        foreach ($migration['operations'] ?? [] as $operation) {
            if (($operation['action'] ?? null) !== 'alter_table') {
                continue;
            }
            $table = $operation['table'];
            $missing = $missingByTable[$table] ?? [];
            if ($missing === []) {
                continue;
            }
            $definitions = $operation['column_definitions'] ?? [];
            Schema::table($table, function (Blueprint $blueprint) use ($table, $missing, $definitions, &$added) {
                foreach ($missing as $column) {
                    if (!isset($definitions[$column])) {
                        throw new \RuntimeException("No safe column definition was found for {$table}.{$column}.");
                    }
                    $this->applyColumnDefinition($blueprint, $column, $definitions[$column]);
                    $added[] = $table . '.' . $column;
                }
            });
        }

        foreach ($missingByTable as $table => $columns) {
            foreach ($columns as $column) {
                if (!Schema::hasColumn($table, $column)) {
                    throw new \RuntimeException("Could not add {$table}.{$column}.");
                }
            }
        }

        return $added;
    }

    private function applyColumnDefinition(Blueprint $blueprint, string $column, array $definition): void
    {
        $method = strtolower($definition['method']);
        $args = $this->splitArguments($definition['args']);
        array_shift($args);

        switch ($method) {
            case 'string':
            case 'char':
                $length = isset($args[0]) ? (int) trim($args[0], " \t\n\r\0\x0B'\"") : null;
                $col = $length ? $blueprint->{$method}($column, $length) : $blueprint->{$method}($column);
                break;
            case 'decimal':
                $precision = isset($args[0]) ? (int) trim($args[0]) : 8;
                $scale = isset($args[1]) ? (int) trim($args[1]) : 2;
                $col = $blueprint->decimal($column, $precision, $scale);
                break;
            case 'float':
            case 'double':
                $total = isset($args[0]) ? (int) trim($args[0]) : null;
                $places = isset($args[1]) ? (int) trim($args[1]) : null;
                $col = ($total !== null && $total > 0)
                    ? $blueprint->{$method}($column, $total, $places ?? 2)
                    : $blueprint->{$method}($column);
                break;
            case 'foreignid':
                $col = $blueprint->unsignedBigInteger($column);
                break;
            case 'integer':
            case 'biginteger':
            case 'unsignedinteger':
            case 'unsignedbiginteger':
            case 'tinyinteger':
            case 'smallinteger':
            case 'unsignedtinyinteger':
            case 'unsignedsmallinteger':
            case 'boolean':
            case 'date':
            case 'datetime':
            case 'datetimetz':
            case 'time':
            case 'timetz':
            case 'timestamp':
            case 'timestamptz':
            case 'json':
            case 'jsonb':
            case 'text':
            case 'mediumtext':
            case 'longtext':
            case 'uuid':
            case 'ulid':
            case 'binary':
            case 'ipaddress':
            case 'macaddress':
                $col = $blueprint->{$method}($column);
                break;
            default:
                throw new \RuntimeException("Unsupported column method {$definition['method']} for {$column}.");
        }

        if (!empty($definition['nullable'])) {
            $col->nullable();
        }
        if (!empty($definition['use_current'])) {
            $col->useCurrent();
        }
        if (!empty($definition['default_present'])) {
            $col->default($this->parseDefault($definition['default_raw'] ?? 'null'));
        }
    }

    private function splitArguments(string $args): array
    {
        $parts = [];
        $buffer = '';
        $depth = 0;
        $quote = null;
        $length = strlen($args);
        for ($i = 0; $i < $length; $i++) {
            $char = $args[$i];
            if ($quote !== null) {
                $buffer .= $char;
                if ($char === '\\' && $i + 1 < $length) {
                    $buffer .= $args[++$i];
                } elseif ($char === $quote) {
                    $quote = null;
                }
                continue;
            }
            if ($char === '\'' || $char === '"') {
                $quote = $char;
                $buffer .= $char;
                continue;
            }
            if (in_array($char, ['(', '[', '{'], true)) {
                $depth++;
            } elseif (in_array($char, [')', ']', '}'], true)) {
                $depth--;
            }
            if ($char === ',' && $depth === 0) {
                $parts[] = trim($buffer);
                $buffer = '';
                continue;
            }
            $buffer .= $char;
        }
        if (trim($buffer) !== '') {
            $parts[] = trim($buffer);
        }

        return $parts;
    }

    private function parseDefault(?string $raw): mixed
    {
        $raw = trim((string) $raw);
        if ($raw === '' || strtolower($raw) === 'null') {
            return null;
        }
        if (($raw[0] === '\'' || $raw[0] === '"') && substr($raw, -1) === $raw[0]) {
            return stripcslashes(substr($raw, 1, -1));
        }
        if (strtolower($raw) === 'true') {
            return true;
        }
        if (strtolower($raw) === 'false') {
            return false;
        }
        if (is_numeric($raw)) {
            return str_contains($raw, '.') ? (float) $raw : (int) $raw;
        }

        throw new \RuntimeException('Unsupported default value for automatic column repair.');
    }

    private function codeReferences(array $tables): array
    {
        $tables = array_values(array_unique($tables));
        if ($tables === []) {
            return [];
        }

        $cacheKey = 'admin_migration_code_refs_v2';
        $cached = Cache::get($cacheKey);
        $cached = is_array($cached) ? $cached : [];
        $missing = array_values(array_diff($tables, array_keys($cached)));

        if ($missing !== []) {
            $tokens = [];
            foreach ($missing as $table) {
                $tokens[$table] = array_values(array_unique([$table, $this->modelToken($table)]));
            }
            $found = array_fill_keys($missing, []);
            $directories = array_filter([app_path(), base_path('routes'), config_path(), database_path('seeders')], 'is_dir');
            foreach ($directories as $directory) {
                $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory));
                foreach ($iterator as $file) {
                    if (!$file instanceof SplFileInfo || !$file->isFile() || !in_array($file->getExtension(), ['php', 'json'], true)) {
                        continue;
                    }
                    $contents = @file_get_contents($file->getPathname());
                    if ($contents === false) {
                        continue;
                    }
                    $relative = str_replace('\\', '/', ltrim(str_replace(base_path(), '', $file->getPathname()), '/\\'));
                    foreach ($tokens as $table => $candidates) {
                        if (count($found[$table]) >= 6) {
                            continue;
                        }
                        foreach ($candidates as $candidate) {
                            if ($candidate === '') {
                                continue;
                            }
                            $matched = str_contains($candidate, '_')
                                ? str_contains($contents, $candidate)
                                : preg_match('/\b' . preg_quote($candidate, '/') . '\b/', $contents) === 1;
                            if ($matched) {
                                $found[$table][] = $relative;
                                break;
                            }
                        }
                    }
                }
            }
            $cached = array_merge($cached, $found);
            Cache::put($cacheKey, $cached, 600);
        }

        return array_intersect_key($cached, array_flip($tables));
    }

    private function modelToken(string $table): string
    {
        $segments = array_map(fn ($segment) => Str::singular($segment), explode('_', $table));

        return Str::studly(implode('_', $segments));
    }
}
