<?php

namespace Tests\Feature\Api\V1;

use App\Http\Controllers\AizUploadController;
use App\Models\Upload;
use App\Models\User;
use App\Services\CmsHtmlSanitizer;
use App\Services\SvgSanitizer;
use App\Services\UploadSecurityService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class UploadAndXssSecurityTest extends TestCase
{
    use DatabaseTransactions;

    /** @var array<int, string> */
    private array $createdFiles = [];

    protected function tearDown(): void
    {
        foreach ($this->createdFiles as $path) {
            if (is_file($path)) {
                @unlink($path);
            }
        }
        parent::tearDown();
    }

    private function createUser(string $userType = 'customer'): User
    {
        $u = new User();
        $u->name = ucfirst($userType) . ' ' . Str::random(5);
        $u->email = $userType . '_' . Str::lower(Str::random(10)) . '@example.test';
        $u->password = Hash::make('Secret123!');
        $u->user_type = $userType;
        $u->email_verified_at = now();
        $u->banned = 0;
        $u->balance = 0;
        $u->save();

        return $u->fresh();
    }

    private function makeRealPngUpload(string $filename = 'photo.png'): UploadedFile
    {
        // Minimal valid 1x1 PNG binary
        $png = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
        );
        $tmp = tempnam(sys_get_temp_dir(), 'up_png_');
        file_put_contents($tmp, $png);
        $this->createdFiles[] = $tmp;

        return new UploadedFile($tmp, $filename, 'image/png', null, true);
    }

    private function makeRawUpload(string $bytes, string $filename, string $claimedMime): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'up_raw_');
        file_put_contents($tmp, $bytes);
        $this->createdFiles[] = $tmp;

        return new UploadedFile($tmp, $filename, $claimedMime, null, true);
    }

    // ------------------------------------------------------------------
    // 1. Upload Validation, Magic Bytes, Executables, SVG, Traversal & Ownership
    // ------------------------------------------------------------------

    public function test_allowed_valid_png_upload_succeeds_and_sanitizes_filename(): void
    {
        $seller = $this->createUser('seller');
        $file = $this->makeRealPngUpload('../../product banner!.png');

        $resp = $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $file], ['Accept' => 'application/json'])
            ->assertStatus(201)
            ->assertJsonPath('data.extension', 'png')
            ->assertJsonPath('data.type', 'image');

        $fileName = (string) $resp->json('data.file_name');
        $origName = (string) $resp->json('data.file_original_name');
        $this->assertStringStartsWith('uploads/all/', $fileName);
        $this->assertStringNotContainsString('..', $origName);
        $this->assertStringNotContainsString('/', $origName);

        $fullPath = public_path($fileName);
        $this->createdFiles[] = $fullPath;
        $this->assertFileExists($fullPath);
    }

    public function test_mime_signature_mismatch_executable_and_dangerous_svg_uploads_are_rejected(): void
    {
        $seller = $this->createUser('seller');

        // 1. PHP script disguised as .jpg (MIME/magic-byte mismatch + executable signature)
        $fakeJpg = $this->makeRawUpload("<?php system(\$_GET['cmd']); ?>", 'avatar.jpg', 'image/jpeg');
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $fakeJpg], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // 2. Plain text disguised as .png (magic-byte mismatch)
        $fakePng = $this->makeRawUpload('not really a png file at all', 'fake.png', 'image/png');
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $fakePng], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // 3. Direct executable (.php)
        $phpFile = $this->makeRawUpload('<?php echo 1; ?>', 'shell.php', 'application/x-httpd-php');
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $phpFile], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // 4. Double-extension attack (shell.php.png with valid PNG bytes)
        $doubleExt = $this->makeRealPngUpload('shell.php.png');
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $doubleExt], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // 5. Dangerous SVG upload rejected on V1 upload endpoint
        $dirtySvg = $this->makeRawUpload(
            '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle r="10"/></svg>',
            'logo.svg',
            'image/svg+xml'
        );
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $dirtySvg], ['Accept' => 'application/json'])
            ->assertStatus(422);

        // 6. Windows PE binary disguised as .pdf
        $peExe = $this->makeRawUpload("MZ\x90\x00\x03\x00\x00\x00", 'invoice.pdf', 'application/pdf');
        $this->actingAs($seller, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $peExe], ['Accept' => 'application/json'])
            ->assertStatus(422);
    }

    public function test_unauthenticated_banned_and_cross_user_upload_and_delete_are_blocked(): void
    {
        $sellerA = $this->createUser('seller');
        $sellerB = $this->createUser('seller');
        $banned = $this->createUser('seller');
        $banned->banned = 1;
        $banned->save();

        // Unauthenticated upload blocked (401)
        $this->post('/api/v1/uploads', ['file' => $this->makeRealPngUpload()], ['Accept' => 'application/json'])
            ->assertStatus(401);

        // Banned user upload blocked (403)
        $this->actingAs($banned, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $this->makeRealPngUpload()], ['Accept' => 'application/json'])
            ->assertStatus(403);

        // Seller A uploads a valid image
        $resp = $this->actingAs($sellerA, 'sanctum')
            ->post('/api/v1/uploads', ['file' => $this->makeRealPngUpload('mine.png')], ['Accept' => 'application/json'])
            ->assertStatus(201);
        $uploadId = (int) $resp->json('data.id');
        $this->createdFiles[] = public_path((string) $resp->json('data.file_name'));

        // Seller B cannot delete Seller A's upload (403)
        $this->actingAs($sellerB, 'sanctum')
            ->deleteJson("/api/v1/uploads/{$uploadId}")
            ->assertStatus(403);
        $this->assertDatabaseHas('uploads', ['id' => $uploadId]);

        // Seller A can delete their own upload (200)
        $this->actingAs($sellerA, 'sanctum')
            ->deleteJson("/api/v1/uploads/{$uploadId}")
            ->assertOk();
        $this->assertSoftDeleted('uploads', ['id' => $uploadId]);
    }

    public function test_upload_security_rejects_oversized_files_and_path_traversal_downloads(): void
    {
        $service = app(UploadSecurityService::class);
        $file = $this->makeRealPngUpload('oversized.png');
        $result = $service->validate($file, false, 10); // 10 byte limit
        $this->assertFalse($result['ok']);
        $this->assertStringContainsString('maximum allowed size', (string) $result['error']);

        // Path traversal confinement check
        $this->assertNull($service->resolveSafePublicUploadPath('uploads/../../.env'));
        $this->assertNull($service->resolveSafePublicUploadPath('../.env'));
        $this->assertNull($service->resolveSafePublicUploadPath('/etc/passwd'));

        // Malicious upload record pointing outside uploads/ cannot be downloaded via attachment_download
        $badUpload = Upload::create([
            'file_original_name' => 'secret',
            'file_name' => 'uploads/../../.env',
            'user_id' => $this->createUser('admin')->id,
            'file_size' => 10,
            'extension' => 'env',
            'type' => 'document',
        ]);
        $this->get('/aiz-uploader/download/' . $badUpload->id)->assertStatus(404);
    }

    // ------------------------------------------------------------------
    // 2. Independent SVG Sanitizer (Clean-Room MIT Replacement for GPL-2.0 enshrined/svg-sanitize)
    // ------------------------------------------------------------------

    public function test_independent_svg_sanitizer_strips_xss_xxe_and_preserves_safe_vectors(): void
    {
        // 1. Strips <script>, onload, foreignObject, external xlink:href, javascript: style
        $dirty = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" onload="alert(1)">'
            . '<script>alert("xss")</script>'
            . '<foreignObject><body><img src="x" onerror="alert(2)"/></body></foreignObject>'
            . '<use xlink:href="https://evil.test/exploit.svg#x" />'
            . '<use href="#safeShape" />'
            . '<circle id="safeShape" cx="50" cy="50" r="40" fill="#112233" onclick="evil()" style="fill: red; background: url(javascript:alert(3))" />'
            . '</svg>';

        $clean = SvgSanitizer::sanitize($dirty);
        $this->assertNotNull($clean);
        $this->assertStringNotContainsString('<script', strtolower($clean));
        $this->assertStringNotContainsString('onload', strtolower($clean));
        $this->assertStringNotContainsString('onclick', strtolower($clean));
        $this->assertStringNotContainsString('foreignobject', strtolower($clean));
        $this->assertStringNotContainsString('evil.test', strtolower($clean));
        $this->assertStringNotContainsString('javascript:', strtolower($clean));
        $this->assertStringContainsString('<circle', $clean);
        $this->assertStringContainsString('href="#safeShape"', $clean);

        // 1b. Malformed XML SVG is rejected outright
        $this->assertNull(SvgSanitizer::sanitize('<svg><img src=x onerror=alert(1)></svg>'));

        // 2. Rejects XXE / DOCTYPE ENTITY declarations outright
        $xxe = '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>';
        $this->assertNull(SvgSanitizer::sanitize($xxe));

        // 3. Rejects PHP tags inside SVG
        $phpSvg = '<svg xmlns="http://www.w3.org/2000/svg"><?php echo 1; ?></svg>';
        $this->assertNull(SvgSanitizer::sanitize($phpSvg));
    }

    // ------------------------------------------------------------------
    // 3. CMS / Rich-Text HTML Sanitizer & Security Headers
    // ------------------------------------------------------------------

    public function test_cms_html_sanitizer_blocks_xss_and_preserves_legitimate_formatting(): void
    {
        $dirty = '<h2>Product Overview</h2>'
            . '<p style="color: #222; background: url(javascript:alert(1))">Safe <strong>bold</strong> text</p>'
            . '<script>alert("xss")</script>'
            . '<svg onload="alert(1)"><script>alert(2)</script></svg>'
            . '<img src="https://cdn.example.com/p.jpg" alt="Photo" onerror="alert(3)" />'
            . '<img src="javascript:alert(4)" />'
            . '<a href="javascript:alert(5)">Bad Link</a>'
            . '<a href="https://example.com/docs" target="_blank">Good Link</a>'
            . '<iframe src="https://evil.test"></iframe>';

        $clean = CmsHtmlSanitizer::clean($dirty);

        $this->assertStringContainsString('<h2>Product Overview</h2>', $clean);
        $this->assertStringContainsString('<strong>bold</strong>', $clean);
        $this->assertStringContainsString('https://cdn.example.com/p.jpg', $clean);
        $this->assertStringContainsString('rel="noopener noreferrer"', $clean);
        $this->assertStringNotContainsString('<script', strtolower($clean));
        $this->assertStringNotContainsString('<svg', strtolower($clean));
        $this->assertStringNotContainsString('<iframe', strtolower($clean));
        $this->assertStringNotContainsString('onerror', strtolower($clean));
        $this->assertStringNotContainsString('onload', strtolower($clean));
        $this->assertStringNotContainsString('javascript:', strtolower($clean));
    }

    public function test_security_headers_middleware_attaches_defensive_headers_to_api_and_web_responses(): void
    {
        $apiResp = $this->getJson('/api/v1/bootstrap');
        $apiResp->assertHeader('X-Content-Type-Options', 'nosniff');
        $apiResp->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $apiResp->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $this->assertStringContainsString("default-src 'none'", (string) $apiResp->headers->get('Content-Security-Policy'));

        $webResp = $this->get('/');
        $webResp->assertHeader('X-Content-Type-Options', 'nosniff');
        $webResp->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $webResp->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $this->assertNotEmpty($webResp->headers->get('Content-Security-Policy'));
    }

    // ------------------------------------------------------------------
    // 4. Audit Remediation Tests — MED-1 (S3 Upload) & LOW-2 (Safe Deletion)
    // ------------------------------------------------------------------

    public function test_legacy_and_v2_aiz_upload_controllers_s3_branch_run_without_undefined_variable(): void
    {
        $seller = $this->createUser('seller');
        Storage::fake('s3');

        $prevDriver = getenv('FILESYSTEM_DRIVER');
        $hadEnvKey = array_key_exists('FILESYSTEM_DRIVER', $_ENV);
        $prevEnvVal = $_ENV['FILESYSTEM_DRIVER'] ?? null;
        $hadServerKey = array_key_exists('FILESYSTEM_DRIVER', $_SERVER);
        $prevServerVal = $_SERVER['FILESYSTEM_DRIVER'] ?? null;

        putenv('FILESYSTEM_DRIVER=s3');
        $_ENV['FILESYSTEM_DRIVER'] = 's3';
        $_SERVER['FILESYSTEM_DRIVER'] = 's3';

        try {
            // 1. Legacy AizUploadController::upload() S3 branch (no undefined $arr error)
            $this->actingAs($seller, 'web');
            $req = Request::create('/aiz-uploader/upload', 'POST', ['no_compression' => '1'], [], [
                'aiz_file' => $this->makeRealPngUpload('banner_s3.png'),
            ]);
            $controller = app(AizUploadController::class);
            $out = $controller->upload($req);
            $this->assertSame('{}', $out);

            $legacyUpload = Upload::where('user_id', $seller->id)
                ->where('file_original_name', 'banner_s3')
                ->latest('id')
                ->first();
            $this->assertNotNull($legacyUpload);
            Storage::disk('s3')->assertExists($legacyUpload->file_name);
            $this->assertFileDoesNotExist(public_path($legacyUpload->file_name));

            // 2. Api\V2\AizUploadController::upload() S3 branch (no undefined $arr error)
            $v2Req = Request::create('/api/v2/file/upload', 'POST', [], [], [
                'aiz_file' => $this->makeRealPngUpload('mobile_s3.png'),
            ]);
            $v2Controller = app(\App\Http\Controllers\Api\V2\AizUploadController::class);
            $v2Resp = $v2Controller->upload($v2Req);
            $this->assertSame(200, $v2Resp->getStatusCode());
            $v2Body = json_decode((string) $v2Resp->getContent(), true);
            $this->assertTrue((bool) ($v2Body['result'] ?? false));

            $v2Upload = Upload::where('user_id', $seller->id)
                ->where('file_original_name', 'mobile_s3')
                ->latest('id')
                ->first();
            $this->assertNotNull($v2Upload);
            Storage::disk('s3')->assertExists($v2Upload->file_name);
            $this->assertFileDoesNotExist(public_path($v2Upload->file_name));
        } finally {
            if ($prevDriver === false) {
                putenv('FILESYSTEM_DRIVER');
            } else {
                putenv('FILESYSTEM_DRIVER=' . $prevDriver);
            }
            if ($hadEnvKey) {
                $_ENV['FILESYSTEM_DRIVER'] = $prevEnvVal;
            } else {
                unset($_ENV['FILESYSTEM_DRIVER']);
            }
            if ($hadServerKey) {
                $_SERVER['FILESYSTEM_DRIVER'] = $prevServerVal;
            } else {
                unset($_SERVER['FILESYSTEM_DRIVER']);
            }
        }
    }

    public function test_aiz_upload_controller_destroy_enforces_ownership_and_never_unlinks_outside_uploads(): void
    {
        $admin = $this->createUser('admin');
        $sellerA = $this->createUser('seller');
        $sellerB = $this->createUser('seller');
        $controller = app(AizUploadController::class);

        // 1. Canary file outside public/uploads must NEVER be unlinked by traversal file_name
        $canaryName = 'canary_traversal_' . Str::random(8) . '.txt';
        $canaryPath = storage_path('framework/' . $canaryName);
        file_put_contents($canaryPath, 'do-not-delete');
        $this->createdFiles[] = $canaryPath;

        $maliciousUpload = Upload::create([
            'file_original_name' => 'malicious',
            'file_name' => 'uploads/../../storage/framework/' . $canaryName,
            'user_id' => $admin->id,
            'file_size' => 13,
            'extension' => 'txt',
            'type' => 'document',
        ]);

        $this->actingAs($admin, 'web');
        $controller->destroy($maliciousUpload->id);
        $this->assertFileExists($canaryPath);
        $this->assertSoftDeleted('uploads', ['id' => $maliciousUpload->id]);

        // 2. Legitimate upload inside public/uploads/all/ cannot be deleted by another seller,
        //    but CAN be deleted by its owner (and file is safely removed)
        $destDir = public_path('uploads/all');
        if (!is_dir($destDir)) {
            mkdir($destDir, 0755, true);
        }
        $safeRel = 'uploads/all/test_destroy_' . Str::random(10) . '.png';
        $safeAbs = public_path($safeRel);
        file_put_contents($safeAbs, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='));
        $this->createdFiles[] = $safeAbs;

        $sellerAUpload = Upload::create([
            'file_original_name' => 'seller_a_img',
            'file_name' => $safeRel,
            'user_id' => $sellerA->id,
            'file_size' => filesize($safeAbs) ?: 10,
            'extension' => 'png',
            'type' => 'image',
        ]);

        // Seller B blocked by ownership check
        $this->actingAs($sellerB, 'web');
        $controller->destroy($sellerAUpload->id);
        $this->assertFileExists($safeAbs);
        $this->assertNull($sellerAUpload->fresh()->deleted_at);

        // Seller A succeeds and safely removes the confined file
        $this->actingAs($sellerA, 'web');
        $controller->destroy($sellerAUpload->id);
        $this->assertFileDoesNotExist($safeAbs);
        $this->assertSoftDeleted('uploads', ['id' => $sellerAUpload->id]);
    }
}
