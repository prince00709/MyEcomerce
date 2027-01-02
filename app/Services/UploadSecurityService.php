<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * Independent server-side upload validation, magic-byte inspection,
 * filename normalization, and path-traversal confinement service.
 */
class UploadSecurityService
{
    public const DEFAULT_MAX_BYTES = 52428800; // 50 MB

    /** @var array<string, string> */
    public const EXTENSION_CATEGORIES = [
        'jpg' => 'image',
        'jpeg' => 'image',
        'png' => 'image',
        'webp' => 'image',
        'gif' => 'image',
        'svg' => 'image',
        'pdf' => 'document',
        'csv' => 'document',
        'xlsx' => 'document',
        'mp4' => 'video',
        'webm' => 'video',
        'mov' => 'video',
        'avi' => 'video',
    ];

    private const DANGEROUS_EXTENSIONS = [
        'php', 'phtml', 'phar', 'php3', 'php4', 'php5', 'php7', 'php8', 'phps',
        'exe', 'dll', 'com', 'bat', 'cmd', 'msi', 'vbs', 'vbe', 'ps1', 'sh', 'bash',
        'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx',
        'html', 'htm', 'shtml', 'xhtml', 'svgz', 'xml', 'xsl', 'xslt',
        'htaccess', 'htpasswd', 'ini', 'env',
        'jsp', 'jspx', 'asp', 'aspx', 'cgi', 'pl', 'py', 'rb', 'swf',
    ];

    /**
     * Validate an uploaded file using extension allowlist, finfo server-side MIME detection,
     * magic-byte signature verification, and executable-content scanning.
     *
     * @return array{ok: bool, error: ?string, extension: string, mime: string, type: string, original_name: string, sanitized_svg: ?string}
     */
    public function validate(
        UploadedFile $file,
        bool $allowSvg = false,
        int $maxBytes = self::DEFAULT_MAX_BYTES
    ): array {
        if (!$file->isValid()) {
            return $this->fail('Uploaded file is invalid or incomplete.');
        }

        $realPath = $file->getRealPath();
        if (!$realPath || !is_file($realPath)) {
            return $this->fail('Uploaded file could not be read on server.');
        }

        $size = (int) ($file->getSize() ?: filesize($realPath) ?: 0);
        if ($size <= 0) {
            return $this->fail('Uploaded file is empty.');
        }
        if ($size > $maxBytes) {
            return $this->fail('Uploaded file exceeds the maximum allowed size.');
        }

        $rawOriginal = (string) $file->getClientOriginalName();
        if (str_contains($rawOriginal, "\0")) {
            return $this->fail('Invalid filename.');
        }

        // Normalize original filename and check for double-extension executable payloads
        $basename = basename(str_replace('\\', '/', $rawOriginal));
        $ext = strtolower(pathinfo($basename, PATHINFO_EXTENSION));
        if ($ext === '' || in_array($ext, self::DANGEROUS_EXTENSIONS, true)) {
            return $this->fail('This file type is not allowed for security reasons.');
        }

        if ($ext === 'svg' && !$allowSvg) {
            return $this->fail('SVG uploads are not allowed for security reasons.');
        }

        if (!array_key_exists($ext, self::EXTENSION_CATEGORIES)) {
            return $this->fail('Unsupported file extension.');
        }

        // Reject double extensions containing executable segments like shell.php.jpg
        $segments = explode('.', strtolower($basename));
        if (count($segments) > 2) {
            $middleSegments = array_slice($segments, 1, -1);
            foreach ($middleSegments as $seg) {
                if (in_array($seg, self::DANGEROUS_EXTENSIONS, true)) {
                    return $this->fail('Suspicious multi-extension filename rejected.');
                }
            }
        }

        // Server-side finfo MIME detection (never trust browser Content-Type)
        $detectedMime = $this->detectMime($realPath);
        $head = $this->readFileHead($realPath, 4096);

        // Reject executable binary/script headers unconditionally
        if ($this->containsExecutableSignature($head, $ext)) {
            return $this->fail('Executable or active script content is not allowed.');
        }

        // SVG strict sanitization path (only when explicitly enabled)
        $sanitizedSvg = null;
        if ($ext === 'svg') {
            $rawSvg = @file_get_contents($realPath);
            $cleanSvg = is_string($rawSvg) ? SvgSanitizer::sanitize($rawSvg) : null;
            if ($cleanSvg === null) {
                return $this->fail('SVG file contains unsafe or malformed content.');
            }
            $sanitizedSvg = $cleanSvg;
            $detectedMime = 'image/svg+xml';
        } else {
            if (str_contains($detectedMime, 'svg')) {
                return $this->fail('SVG uploads are not allowed for security reasons.');
            }

            if (!$this->matchesMagicBytesAndMime($ext, $detectedMime, $head)) {
                return $this->fail('File content signature does not match its extension.');
            }
        }

        $safeBase = $this->normalizeBaseName(pathinfo($basename, PATHINFO_FILENAME));

        return [
            'ok' => true,
            'error' => null,
            'extension' => $ext,
            'mime' => $detectedMime,
            'type' => self::EXTENSION_CATEGORIES[$ext],
            'original_name' => $safeBase,
            'sanitized_svg' => $sanitizedSvg,
        ];
    }

    /**
     * Normalize an original filename stem safely (no traversal, control chars, or empty result).
     */
    public function normalizeBaseName(string $name): string
    {
        $clean = str_replace(["\0", '../', '..\\', '/', '\\'], '', $name);
        $clean = preg_replace('/[\x00-\x1F\x7F<>:"|?*]+/', '', $clean) ?? '';
        $clean = trim($clean, " .-");
        if ($clean === '') {
            return 'file-' . Str::lower(Str::random(6));
        }
        return Str::limit($clean, 120, '');
    }

    /**
     * Resolve a relative upload path strictly inside public/uploads/ (prevents path traversal).
     */
    public function resolveSafePublicUploadPath(?string $relativePath): ?string
    {
        $rel = trim(str_replace('\\', '/', (string) ($relativePath ?? '')), '/');
        if ($rel === '' || str_contains($rel, "\0") || str_contains($rel, '..')) {
            return null;
        }
        if (!str_starts_with($rel, 'uploads/')) {
            return null;
        }

        $uploadsRoot = realpath(public_path('uploads'));
        if ($uploadsRoot === false) {
            return null;
        }

        $candidate = public_path($rel);
        $resolved = realpath($candidate);
        if ($resolved === false || !is_file($resolved)) {
            return null;
        }

        $normalizedRoot = rtrim(str_replace('\\', '/', $uploadsRoot), '/') . '/';
        $normalizedPath = str_replace('\\', '/', $resolved);

        if (!str_starts_with(strtolower($normalizedPath), strtolower($normalizedRoot))) {
            return null;
        }

        return $resolved;
    }

    protected function detectMime(string $realPath): string
    {
        if (function_exists('finfo_open')) {
            $finfo = @finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo) {
                $mime = @finfo_file($finfo, $realPath);
                @finfo_close($finfo);
                if (is_string($mime) && $mime !== '') {
                    return strtolower(trim($mime));
                }
            }
        }
        return 'application/octet-stream';
    }

    protected function readFileHead(string $realPath, int $bytes = 4096): string
    {
        $fp = @fopen($realPath, 'rb');
        if (!$fp) {
            return '';
        }
        $data = (string) fread($fp, $bytes);
        fclose($fp);
        return $data;
    }

    protected function containsExecutableSignature(string $head, string $ext): bool
    {
        if ($head === '') {
            return true;
        }

        // Windows PE (MZ), Linux ELF, Mach-O, shell shebang
        if (str_starts_with($head, 'MZ') || str_starts_with($head, "\x7FELF") || str_starts_with($head, '#!')) {
            return true;
        }

        // PHP tags or HTML script tags inside non-binary/image/document headers
        if (preg_match('/<\?(php|=)/i', $head)) {
            return true;
        }

        if ($ext === 'csv' && preg_match('/<\s*script\b/i', $head)) {
            return true;
        }

        return false;
    }

    protected function matchesMagicBytesAndMime(string $ext, string $mime, string $head): bool
    {
        return match ($ext) {
            'jpg', 'jpeg' => str_starts_with($head, "\xFF\xD8\xFF")
                && in_array($mime, ['image/jpeg', 'image/pjpeg'], true),

            'png' => str_starts_with($head, "\x89PNG\r\n\x1A\n")
                && $mime === 'image/png',

            'gif' => (str_starts_with($head, 'GIF87a') || str_starts_with($head, 'GIF89a'))
                && $mime === 'image/gif',

            'webp' => strlen($head) >= 12
                && substr($head, 0, 4) === 'RIFF'
                && substr($head, 8, 4) === 'WEBP'
                && $mime === 'image/webp',

            'pdf' => str_starts_with($head, '%PDF-')
                && in_array($mime, ['application/pdf', 'application/x-pdf'], true),

            'xlsx' => str_starts_with($head, "PK\x03\x04")
                && in_array($mime, [
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'application/zip',
                    'application/octet-stream',
                ], true),

            'csv' => !str_contains($head, "\0")
                && in_array($mime, ['text/plain', 'text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/x-csv'], true),

            'mp4' => strlen($head) >= 12
                && substr($head, 4, 4) === 'ftyp'
                && in_array($mime, ['video/mp4', 'application/mp4', 'video/quicktime', 'application/octet-stream'], true),

            'mov' => strlen($head) >= 12
                && in_array(substr($head, 4, 4), ['ftyp', 'moov', 'mdat', 'wide', 'free'], true)
                && in_array($mime, ['video/quicktime', 'video/mp4', 'application/octet-stream'], true),

            'webm' => str_starts_with($head, "\x1A\x45\xDF\xA3")
                && in_array($mime, ['video/webm', 'video/x-matroska', 'application/octet-stream'], true),

            'avi' => strlen($head) >= 12
                && substr($head, 0, 4) === 'RIFF'
                && substr($head, 8, 4) === 'AVI '
                && in_array($mime, ['video/x-msvideo', 'video/avi', 'video/msvideo'], true),

            default => false,
        };
    }

    /**
     * @return array{ok: bool, error: string, extension: string, mime: string, type: string, original_name: string, sanitized_svg: ?string}
     */
    private function fail(string $message): array
    {
        return [
            'ok' => false,
            'error' => $message,
            'extension' => '',
            'mime' => '',
            'type' => '',
            'original_name' => '',
            'sanitized_svg' => null,
        ];
    }
}
