<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use ZipArchive;

class SystemSyncController extends Controller
{
    public const DEFAULT_LIVE_URL = 'https://ecomercenext.com';

    /**
     * Tables skipped during full DB sync (ephemeral runtime tables).
     */
    protected array $excludedTables = [
        'sessions',
        'cache',
        'cache_locks',
        'jobs',
        'failed_jobs',
        'personal_access_tokens',
        'password_resets',
        'password_reset_tokens',
    ];

    /**
     * Logical table groups for selective sync.
     */
    protected function tableGroups(): array
    {
        return [
            'catalog' => [
                'label' => 'Products, Categories, Brands & Uploads',
                'tables' => [
                    'uploads', 'categories', 'category_translations', 'brands', 'brand_translations',
                    'products', 'product_translations', 'product_stocks', 'product_taxes', 'wholesale_prices',
                    'flash_deals', 'flash_deal_translations', 'flash_deal_products', 'taxes', 'attributes',
                    'attribute_translations', 'attribute_values', 'colors',
                ],
            ],
            'vehicles' => [
                'label' => 'Vehicle Makes, Models, Years, Engines & Fitments',
                'tables' => [
                    'vehicle_makes', 'vehicle_models', 'vehicle_years', 'vehicle_engines',
                    'product_vehicle_fitments',
                ],
            ],
            'homepage' => [
                'label' => 'Homepage Sections, Banners, Menu, Testimonials & Partners',
                'tables' => [
                    'homepage_sections', 'top_banners', 'header_menu_items', 'testimonials', 'partners',
                    'pages', 'page_translations',
                ],
            ],
            'b2b' => [
                'label' => 'B2B Customer Groups & RFQ Requests',
                'tables' => [
                    'customer_groups', 'rfq_requests', 'rfq_items',
                ],
            ],
            'settings' => [
                'label' => 'Settings, Currencies, Languages, Countries & Translations',
                'tables' => [
                    'business_settings', 'currencies', 'languages', 'translations', 'countries', 'states', 'cities',
                ],
            ],
            'users' => [
                'label' => 'Users, Sellers, Shops & Roles',
                'tables' => [
                    'users', 'shops', 'sellers', 'roles', 'permissions', 'role_has_permissions',
                    'model_has_roles', 'model_has_permissions',
                ],
            ],
        ];
    }

    protected function getSettingValue(string $type, ?string $default = null): ?string
    {
        $row = BusinessSetting::where('type', $type)->first();
        return ($row && $row->value !== null && $row->value !== '') ? (string) $row->value : $default;
    }

    protected function setSettingValue(string $type, string $value): void
    {
        $row = BusinessSetting::where('type', $type)->first();
        if (!$row) {
            $row = new BusinessSetting();
            $row->type = $type;
        }
        $row->value = $value;
        $row->save();
        Cache::forget('business_settings');
    }

    protected function getSyncToken(): string
    {
        $envToken = env('ECOMERCENEXT_SYNC_TOKEN');
        if (!empty($envToken)) {
            return (string) $envToken;
        }
        $token = $this->getSettingValue('ecomercenext_sync_token');
        if (empty($token)) {
            $token = bin2hex(random_bytes(24));
            $this->setSettingValue('ecomercenext_sync_token', $token);
        }
        return $token;
    }

    protected function getLiveUrl(): string
    {
        $url = $this->getSettingValue('ecomercenext_sync_live_url', self::DEFAULT_LIVE_URL);
        return rtrim((string) $url, '/');
    }

    protected function verifyIncomingToken(Request $request): bool
    {
        $provided = (string) ($request->header('X-EcomerceNext-Sync-Token') ?: $request->input('sync_token', ''));
        $expected = $this->getSyncToken();
        return $provided !== '' && $expected !== '' && hash_equals($expected, $provided);
    }

    /* ======================================================================
       ADMIN UI: Live Data & Media Sync
       ====================================================================== */
    public function index()
    {
        $liveUrl = $this->getLiveUrl();
        $syncToken = $this->getSyncToken();
        $groups = $this->tableGroups();

        $allTables = $this->getAllDatabaseTables();
        $mediaFiles = $this->collectLocalMediaFiles();
        $totalMediaBytes = array_sum(array_column($mediaFiles, 'size'));
        $migrationStats = $this->getMigrationSummary();

        $stats = [
            'db_name' => DB::getDatabaseName(),
            'tables_count' => count($allTables),
            'products_count' => Schema::hasTable('products') ? DB::table('products')->count() : 0,
            'uploads_count' => Schema::hasTable('uploads') ? DB::table('uploads')->count() : 0,
            'media_files_count' => count($mediaFiles),
            'media_size_mb' => round($totalMediaBytes / 1048576, 2),
            'pending_migrations' => count($migrationStats['pending']),
        ];

        return view('backend.system.live_sync', compact('liveUrl', 'syncToken', 'groups', 'stats'));
    }

    public function saveSettings(Request $request)
    {
        $request->validate([
            'live_url' => 'required|url|max:255',
            'sync_token' => 'required|string|min:16|max:128',
        ]);

        $this->setSettingValue('ecomercenext_sync_live_url', rtrim(trim($request->live_url), '/'));
        $this->setSettingValue('ecomercenext_sync_token', trim($request->sync_token));

        flash(translate('Live Sync settings saved successfully.'))->success();
        return back();
    }

    public function regenerateToken()
    {
        $token = bin2hex(random_bytes(24));
        $this->setSettingValue('ecomercenext_sync_token', $token);
        return response()->json(['status' => 1, 'token' => $token]);
    }

    public function testConnection(Request $request)
    {
        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());

        try {
            $res = Http::timeout(20)
                ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                ->get($liveUrl . '/ecomercenext-sync/ping');

            if ($res->successful()) {
                return response()->json(['status' => 1, 'live' => $res->json()]);
            }

            return response()->json([
                'status' => 0,
                'http_code' => $res->status(),
                'message' => $res->json('message') ?: ('HTTP ' . $res->status() . ' — Make sure latest code is deployed to ' . $liveUrl . ' and Sync Token matches.'),
            ], 200);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 0,
                'message' => 'Connection failed: ' . $e->getMessage(),
            ], 200);
        }
    }

    public function pushMigrations(Request $request)
    {
        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());

        try {
            $res = Http::timeout(90)
                ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                ->post($liveUrl . '/ecomercenext-sync/migrate');

            if ($res->successful()) {
                return response()->json($res->json());
            }
            return response()->json([
                'status' => 0,
                'message' => $res->json('message') ?: ('Remote migration failed (HTTP ' . $res->status() . ')'),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()]);
        }
    }

    public function pushDatabase(Request $request)
    {
        @set_time_limit(300);
        @ini_set('memory_limit', '512M');

        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());
        $mode = $request->input('mode', 'full');
        $selectedGroups = (array) $request->input('groups', []);

        $tables = $this->resolveTargetTables($mode, $selectedGroups);
        if (empty($tables)) {
            return response()->json(['status' => 0, 'message' => 'No tables selected to sync.']);
        }

        // Push in clean chunks of 10 tables per HTTP request so shared hosting timeouts never trigger
        $chunks = array_chunk($tables, 10);
        $totalRows = 0;
        $totalTables = 0;
        $logs = [];

        foreach ($chunks as $idx => $chunkTables) {
            [$sql, $rowCount] = $this->buildSqlDump($chunkTables);
            $gz = gzencode($sql, 6);

            try {
                $res = Http::timeout(120)
                    ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                    ->attach('sql_gz', $gz, 'chunk_' . ($idx + 1) . '.sql.gz')
                    ->post($liveUrl . '/ecomercenext-sync/receive-sql', [
                        'chunk_index' => $idx + 1,
                        'chunk_total' => count($chunks),
                    ]);

                if (!$res->successful() || !($res->json('status') == 1)) {
                    return response()->json([
                        'status' => 0,
                        'message' => 'Chunk ' . ($idx + 1) . '/' . count($chunks) . ' failed: ' . ($res->json('message') ?: 'HTTP ' . $res->status()),
                        'logs' => $logs,
                    ]);
                }

                $totalRows += $rowCount;
                $totalTables += count($chunkTables);
                $logs[] = 'Batch ' . ($idx + 1) . '/' . count($chunks) . ': synced ' . count($chunkTables) . ' tables (' . number_format($rowCount) . ' rows, ' . round(strlen($gz) / 1024, 1) . ' KB)';
            } catch (\Throwable $e) {
                return response()->json([
                    'status' => 0,
                    'message' => 'Chunk ' . ($idx + 1) . ' error: ' . $e->getMessage(),
                    'logs' => $logs,
                ]);
            }
        }

        return response()->json([
            'status' => 1,
            'message' => "Database synced successfully ({$totalTables} tables, " . number_format($totalRows) . " rows).",
            'tables_synced' => $totalTables,
            'rows_synced' => $totalRows,
            'logs' => $logs,
        ]);
    }

    public function planMediaSync(Request $request)
    {
        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());
        $forceAll = $request->boolean('force_all', false);

        $localFiles = $this->collectLocalMediaFiles();
        $remoteManifest = [];

        if (!$forceAll) {
            try {
                $res = Http::timeout(45)
                    ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                    ->post($liveUrl . '/ecomercenext-sync/media-manifest');

                if (!$res->successful()) {
                    return response()->json([
                        'status' => 0,
                        'message' => 'Unable to read live media manifest (HTTP ' . $res->status() . ').',
                    ]);
                }
                $remoteManifest = (array) ($res->json('files') ?? []);
            } catch (\Throwable $e) {
                return response()->json(['status' => 0, 'message' => $e->getMessage()]);
            }
        }

        $toUpload = [];
        foreach ($localFiles as $rel => $meta) {
            $remote = $remoteManifest[$rel] ?? null;
            if ($forceAll || !$remote || ($remote['size'] ?? -1) !== $meta['size'] || ($remote['md5'] ?? '') !== $meta['md5']) {
                $toUpload[] = $rel;
            }
        }

        return response()->json([
            'status' => 1,
            'total_local' => count($localFiles),
            'to_upload_count' => count($toUpload),
            'files' => $toUpload,
        ]);
    }

    public function pushMediaBatch(Request $request)
    {
        @set_time_limit(180);

        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());
        $files = (array) $request->input('files', []);

        if (empty($files)) {
            return response()->json(['status' => 1, 'uploaded' => 0, 'message' => 'Nothing to upload in batch.']);
        }

        $tmpZip = storage_path('app/sg_sync_batch_' . uniqid() . '.zip');
        $zip = new ZipArchive();
        if ($zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            return response()->json(['status' => 0, 'message' => 'Could not create temporary ZIP archive.']);
        }

        $added = 0;
        foreach ($files as $rel) {
            $cleanRel = ltrim(str_replace('\\', '/', (string) $rel), '/');
            if (!$this->isAllowedMediaPath($cleanRel)) {
                continue;
            }
            $abs = public_path($cleanRel);
            if (is_file($abs) && is_readable($abs)) {
                $zip->addFile($abs, $cleanRel);
                $added++;
            }
        }
        $zip->close();

        if ($added === 0) {
            @unlink($tmpZip);
            return response()->json(['status' => 1, 'uploaded' => 0]);
        }

        try {
            $res = Http::timeout(120)
                ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                ->attach('media_zip', file_get_contents($tmpZip), 'media_batch.zip')
                ->post($liveUrl . '/ecomercenext-sync/receive-media');

            @unlink($tmpZip);

            if ($res->successful() && $res->json('status') == 1) {
                return response()->json([
                    'status' => 1,
                    'uploaded' => $added,
                    'extracted' => $res->json('extracted', $added),
                ]);
            }

            return response()->json([
                'status' => 0,
                'message' => $res->json('message') ?: ('Media batch failed (HTTP ' . $res->status() . ')'),
            ]);
        } catch (\Throwable $e) {
            @unlink($tmpZip);
            return response()->json(['status' => 0, 'message' => $e->getMessage()]);
        }
    }

    public function pushSeed(Request $request)
    {
        $liveUrl = rtrim((string) ($request->input('live_url') ?: $this->getLiveUrl()), '/');
        $token = (string) ($request->input('sync_token') ?: $this->getSyncToken());
        $seeder = (string) $request->input('seeder', 'EcomerceNextDemoSeeder');

        try {
            $res = Http::timeout(120)
                ->withHeaders(['X-EcomerceNext-Sync-Token' => $token, 'Accept' => 'application/json'])
                ->post($liveUrl . '/ecomercenext-sync/seed', ['seeder' => $seeder]);

            if ($res->successful()) {
                return response()->json($res->json());
            }
            return response()->json([
                'status' => 0,
                'message' => $res->json('message') ?: ('Remote seed failed (HTTP ' . $res->status() . ')'),
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()]);
        }
    }

    /* ======================================================================
       OFFLINE EXPORT / IMPORT FALLBACK (SQL + Media ZIP)
       ====================================================================== */
    public function downloadSql(Request $request)
    {
        @set_time_limit(300);
        @ini_set('memory_limit', '512M');

        $mode = $request->input('mode', 'full');
        $groups = (array) $request->input('groups', []);
        $tables = $this->resolveTargetTables($mode, $groups);
        [$sql] = $this->buildSqlDump($tables);

        $filename = 'ecomercenext-db-' . date('Ymd-His') . '.sql';
        return response($sql, 200, [
            'Content-Type' => 'application/sql; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
        ]);
    }

    public function importSql(Request $request)
    {
        @set_time_limit(300);
        @ini_set('memory_limit', '512M');

        $request->validate(['sql_file' => 'required|file|max:102400']);
        $file = $request->file('sql_file');
        $raw = file_get_contents($file->getRealPath());
        if (str_ends_with(strtolower($file->getClientOriginalName()), '.gz')) {
            $raw = gzdecode($raw);
        }

        if (!$raw) {
            flash(translate('Could not read SQL file.'))->error();
            return back();
        }

        try {
            $this->executeSqlDump($raw);
            Cache::flush();
            flash(translate('Database SQL imported successfully and caches cleared.'))->success();
        } catch (\Throwable $e) {
            flash(translate('SQL Import failed: ') . $e->getMessage())->error();
        }

        return back();
    }

    public function downloadMediaZip()
    {
        @set_time_limit(300);
        $files = $this->collectLocalMediaFiles();
        $tmpZip = storage_path('app/ecomercenext-media-' . date('Ymd-His') . '.zip');
        $zip = new ZipArchive();
        if ($zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            flash(translate('Could not generate media ZIP archive.'))->error();
            return back();
        }
        foreach ($files as $rel => $meta) {
            $abs = public_path($rel);
            if (is_file($abs) && is_readable($abs)) {
                $zip->addFile($abs, $rel);
            }
        }
        $zip->close();

        return response()->download($tmpZip, 'ecomercenext-media-' . date('Ymd-His') . '.zip')->deleteFileAfterSend(true);
    }

    public function importMediaZip(Request $request)
    {
        @set_time_limit(300);
        $request->validate(['media_zip' => 'required|file|mimes:zip|max:204800']);
        $extracted = $this->extractSafeMediaZip($request->file('media_zip')->getRealPath());
        flash(translate('Media ZIP imported successfully') . " ({$extracted} " . translate('files') . ").")->success();
        return back();
    }

    /* ======================================================================
       ADMIN UI: Database Migrations & Seeders Manager
       ====================================================================== */
    public function migrationsIndex()
    {
        $summary = $this->getMigrationSummary();
        $dbName = DB::getDatabaseName();
        $tablesCount = count($this->getAllDatabaseTables());

        return view('backend.system.migrations', compact('summary', 'dbName', 'tablesCount'));
    }

    public function runMigrations()
    {
        @set_time_limit(180);
        try {
            Artisan::call('migrate', ['--force' => true]);
            $output = trim(Artisan::output());
            Cache::flush();

            return response()->json([
                'status' => 1,
                'message' => 'Migrations executed successfully.',
                'output' => $output ?: 'Nothing to migrate.',
                'summary' => $this->getMigrationSummary(),
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 0,
                'message' => $e->getMessage(),
                'output' => $e->getMessage(),
            ]);
        }
    }

    public function runSeeder(Request $request)
    {
        @set_time_limit(180);
        $allowedSeeders = ['EcomerceNextDemoSeeder'];
        $seeder = (string) $request->input('seeder', 'EcomerceNextDemoSeeder');
        if (!in_array($seeder, $allowedSeeders, true)) {
            return response()->json(['status' => 0, 'message' => 'Unsupported seeder class.']);
        }

        try {
            Artisan::call('db:seed', ['--class' => $seeder, '--force' => true]);
            $output = trim(Artisan::output());
            Cache::flush();

            return response()->json([
                'status' => 1,
                'message' => "{$seeder} completed successfully.",
                'output' => $output ?: "{$seeder} executed cleanly.",
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 0,
                'message' => $e->getMessage(),
                'output' => $e->getMessage(),
            ]);
        }
    }

    public function clearCaches()
    {
        try {
            Artisan::call('cache:clear');
            Artisan::call('view:clear');
            Artisan::call('config:clear');
            Artisan::call('route:clear');
            Cache::flush();
            return response()->json(['status' => 1, 'message' => 'All application, view, config, and route caches cleared.']);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()]);
        }
    }

    /* ======================================================================
       LIVE SERVER RECEIVER ENDPOINTS (Token-Secured)
       ====================================================================== */
    public function receivePing(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Invalid or missing Sync Token.'], 403);
        }

        $mig = $this->getMigrationSummary();
        return response()->json([
            'status' => 1,
            'app_name' => config('app.name'),
            'app_url' => config('app.url'),
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'db_name' => DB::getDatabaseName(),
            'tables_count' => count($this->getAllDatabaseTables()),
            'pending_migrations' => count($mig['pending']),
            'media_files_count' => count($this->collectLocalMediaFiles()),
            'server_time' => now()->toDateTimeString(),
        ]);
    }

    public function receiveMigrate(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Unauthorized sync token.'], 403);
        }

        @set_time_limit(180);
        try {
            Artisan::call('migrate', ['--force' => true]);
            $output = trim(Artisan::output());
            Cache::flush();
            return response()->json([
                'status' => 1,
                'message' => 'Live server migrations completed.',
                'output' => $output ?: 'Nothing to migrate.',
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()], 500);
        }
    }

    public function receiveSql(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Unauthorized sync token.'], 403);
        }

        @set_time_limit(300);
        @ini_set('memory_limit', '512M');

        if (!$request->hasFile('sql_gz')) {
            return response()->json(['status' => 0, 'message' => 'Missing sql_gz payload.'], 400);
        }

        try {
            $raw = file_get_contents($request->file('sql_gz')->getRealPath());
            $sql = @gzdecode($raw) ?: $raw;
            $this->executeSqlDump($sql);
            Cache::flush();
            return response()->json([
                'status' => 1,
                'message' => 'SQL chunk applied cleanly on live server.',
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()], 500);
        }
    }

    public function receiveMediaManifest(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Unauthorized sync token.'], 403);
        }

        return response()->json([
            'status' => 1,
            'files' => $this->collectLocalMediaFiles(),
        ]);
    }

    public function receiveMedia(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Unauthorized sync token.'], 403);
        }

        @set_time_limit(180);
        if (!$request->hasFile('media_zip')) {
            return response()->json(['status' => 0, 'message' => 'Missing media_zip upload.'], 400);
        }

        try {
            $extracted = $this->extractSafeMediaZip($request->file('media_zip')->getRealPath());
            return response()->json([
                'status' => 1,
                'extracted' => $extracted,
                'message' => "Extracted {$extracted} media files on live server.",
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()], 500);
        }
    }

    public function receiveSeed(Request $request)
    {
        if (!$this->verifyIncomingToken($request)) {
            return response()->json(['status' => 0, 'message' => 'Unauthorized sync token.'], 403);
        }

        @set_time_limit(180);
        $seeder = (string) $request->input('seeder', 'EcomerceNextDemoSeeder');
        if ($seeder !== 'EcomerceNextDemoSeeder') {
            return response()->json(['status' => 0, 'message' => 'Unsupported seeder.'], 400);
        }

        try {
            Artisan::call('db:seed', ['--class' => $seeder, '--force' => true]);
            $output = trim(Artisan::output());
            Cache::flush();
            return response()->json([
                'status' => 1,
                'message' => "Live server {$seeder} completed.",
                'output' => $output ?: 'Seeder executed cleanly.',
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 0, 'message' => $e->getMessage()], 500);
        }
    }

    /* ======================================================================
       INTERNAL HELPERS
       ====================================================================== */
    protected function getAllDatabaseTables(): array
    {
        $rows = DB::select('SHOW TABLES');
        $tables = [];
        foreach ($rows as $row) {
            $arr = (array) $row;
            $tables[] = (string) reset($arr);
        }
        return $tables;
    }

    protected function resolveTargetTables(string $mode, array $selectedGroups): array
    {
        $all = $this->getAllDatabaseTables();
        if ($mode === 'full' || empty($selectedGroups)) {
            return array_values(array_diff($all, $this->excludedTables));
        }

        $groupDefs = $this->tableGroups();
        $wanted = [];
        foreach ($selectedGroups as $gKey) {
            if (isset($groupDefs[$gKey])) {
                $wanted = array_merge($wanted, $groupDefs[$gKey]['tables']);
            }
        }
        $wanted = array_unique($wanted);
        return array_values(array_intersect($all, $wanted));
    }

    protected function buildSqlDump(array $tables): array
    {
        $pdo = DB::connection()->getPdo();
        $lines = [];
        $lines[] = '-- ecomerceNext Live Sync SQL Dump (' . date('Y-m-d H:i:s') . ')';
        $lines[] = 'SET NAMES utf8mb4;';
        $lines[] = 'SET FOREIGN_KEY_CHECKS=0;';
        $lines[] = 'SET SQL_MODE="NO_AUTO_VALUE_ON_ZERO";';

        $totalRows = 0;

        foreach ($tables as $table) {
            if (!Schema::hasTable($table)) {
                continue;
            }
            $createRes = DB::select("SHOW CREATE TABLE `{$table}`");
            if (!empty($createRes)) {
                $createArr = (array) $createRes[0];
                $createSql = $createArr['Create Table'] ?? end($createArr);
                $createSql = preg_replace('/^CREATE TABLE /i', 'CREATE TABLE IF NOT EXISTS ', $createSql);
                $lines[] = "\n-- Table: {$table}";
                $lines[] = $createSql . ';';
            }

            $lines[] = "TRUNCATE TABLE `{$table}`;";

            $rows = DB::table($table)->get();
            if ($rows->isEmpty()) {
                continue;
            }

            $cols = array_keys((array) $rows->first());
            $colList = '`' . implode('`,`', $cols) . '`';

            foreach ($rows->chunk(100) as $batch) {
                $valuesSql = [];
                foreach ($batch as $row) {
                    $rowArr = (array) $row;
                    $vals = [];
                    foreach ($cols as $c) {
                        $v = $rowArr[$c] ?? null;
                        if ($v === null) {
                            $vals[] = 'NULL';
                        } elseif (is_bool($v)) {
                            $vals[] = $v ? '1' : '0';
                        } else {
                            $vals[] = $pdo->quote((string) $v);
                        }
                    }
                    $valuesSql[] = '(' . implode(',', $vals) . ')';
                    $totalRows++;
                }
                $lines[] = "INSERT INTO `{$table}` ({$colList}) VALUES\n" . implode(",\n", $valuesSql) . ';';
            }
        }

        $lines[] = "\nSET FOREIGN_KEY_CHECKS=1;\n";

        return [implode("\n", $lines), $totalRows];
    }

    protected function executeSqlDump(string $sql): void
    {
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        try {
            DB::unprepared($sql);
        } finally {
            DB::statement('SET FOREIGN_KEY_CHECKS=1');
        }
    }

    protected function isAllowedMediaPath(string $rel): bool
    {
        if (str_contains($rel, '..') || str_starts_with($rel, '/')) {
            return false;
        }
        return str_starts_with($rel, 'uploads/')
            || str_starts_with($rel, 'assets/img/ecomercenext-');
    }

    protected function collectLocalMediaFiles(): array
    {
        $result = [];
        $roots = [
            public_path('uploads'),
        ];

        foreach ($roots as $root) {
            if (!is_dir($root)) {
                continue;
            }
            $it = new \RecursiveIteratorIterator(
                new \RecursiveDirectoryIterator($root, \FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $file) {
                if (!$file->isFile()) {
                    continue;
                }
                $abs = $file->getPathname();
                $rel = ltrim(str_replace('\\', '/', substr($abs, strlen(public_path()))), '/');
                if ($this->isAllowedMediaPath($rel)) {
                    $result[$rel] = [
                        'size' => $file->getSize(),
                        'md5' => md5_file($abs),
                    ];
                }
            }
        }

        // Also include ecomerceNext brand logo/favicon PNGs
        foreach (glob(public_path('assets/img/ecomercenext-*.png')) ?: [] as $abs) {
            if (is_file($abs)) {
                $rel = ltrim(str_replace('\\', '/', substr($abs, strlen(public_path()))), '/');
                $result[$rel] = [
                    'size' => filesize($abs),
                    'md5' => md5_file($abs),
                ];
            }
        }

        ksort($result);
        return $result;
    }

    protected function extractSafeMediaZip(string $zipPath): int
    {
        $zip = new ZipArchive();
        if ($zip->open($zipPath) !== true) {
            throw new \RuntimeException('Failed to open media ZIP archive.');
        }

        $extracted = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entry = str_replace('\\', '/', (string) $zip->getNameIndex($i));
            $entry = ltrim($entry, '/');
            if (str_ends_with($entry, '/') || !$this->isAllowedMediaPath($entry)) {
                continue;
            }
            $dest = public_path($entry);
            $dir = dirname($dest);
            if (!is_dir($dir)) {
                @mkdir($dir, 0755, true);
            }
            $stream = $zip->getStream($zip->getNameIndex($i));
            if ($stream) {
                file_put_contents($dest, stream_get_contents($stream));
                fclose($stream);
                $extracted++;
            }
        }
        $zip->close();
        return $extracted;
    }

    protected function getMigrationSummary(): array
    {
        $files = glob(database_path('migrations/*.php')) ?: [];
        sort($files);

        $ranMap = [];
        if (Schema::hasTable('migrations')) {
            foreach (DB::table('migrations')->orderBy('batch')->orderBy('id')->get() as $row) {
                $ranMap[$row->migration] = (int) $row->batch;
            }
        }

        $pending = [];
        $applied = [];
        foreach ($files as $file) {
            $name = basename($file, '.php');
            if (isset($ranMap[$name])) {
                $applied[] = ['name' => $name, 'batch' => $ranMap[$name]];
            } else {
                $pending[] = ['name' => $name, 'batch' => null];
            }
        }

        return [
            'total' => count($files),
            'pending' => array_reverse($pending),
            'applied' => array_reverse($applied),
        ];
    }
}
