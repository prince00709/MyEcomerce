<?php

namespace App\Services;

use App\Models\BusinessSetting;
use App\Models\Upload;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Applies the configured storefront watermark to uploaded raster images.
 *
 * Uses PHP GD directly so text/image opacity and PNG/WebP transparency can be
 * controlled pixel-accurately. The original file is only replaced after the
 * watermarked copy has been written successfully to a temporary file.
 */
class WatermarkService
{
    private const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

    private const POSITIONS = [
        'top-left',
        'top-center',
        'top-right',
        'center',
        'bottom-left',
        'bottom-center',
        'bottom-right',
    ];

    /**
     * Read a setting from the shared business_settings cache (kept fresh when
     * the admin saves settings, which clears the cache).
     */
    protected function setting(string $key, mixed $default = null): mixed
    {
        $settings = Cache::remember('business_settings', 86400, fn () => BusinessSetting::all());
        $setting = $settings->where('type', $key)->first();

        return $setting === null ? $default : $setting->value;
    }

    /**
     * Watermark is enabled when the stored flag is '1', 'on' or any truthy string.
     */
    public function isEnabled(): bool
    {
        $value = strtolower(trim((string) $this->setting('use_image_watermark', '0')));

        return in_array($value, ['1', 'on', 'true', 'yes'], true);
    }

    public function supportsExtension(string $extension): bool
    {
        return in_array(strtolower($extension), self::SUPPORTED_EXTENSIONS, true);
    }

    /**
     * Apply the configured watermark to the file in place.
     * Returns true only when the watermarked file was written.
     */
    public function applyToFile(string $absolutePath, ?string $extension = null): bool
    {
        $tmpPath = null;

        try {
            if (!$this->isEnabled()) {
                return false;
            }
            if (!is_file($absolutePath) || !is_readable($absolutePath)) {
                return false;
            }
            if (!function_exists('imagecreatetruecolor') || !function_exists('imagettftext')) {
                Log::warning('Watermark skipped: GD with FreeType support is not available.');

                return false;
            }

            $ext = strtolower($extension ?: pathinfo($absolutePath, PATHINFO_EXTENSION));
            if (!$this->supportsExtension($ext)) {
                return false;
            }

            $image = $this->loadImage($absolutePath, $ext);
            if (!$image) {
                Log::warning('Watermark skipped: image could not be decoded.', ['file' => $absolutePath]);

                return false;
            }

            $width = imagesx($image);
            $height = imagesy($image);
            if ($width < 2 || $height < 2) {
                imagedestroy($image);

                return false;
            }

            if ($ext === 'png' || $ext === 'webp') {
                imagealphablending($image, true);
                imagesavealpha($image, true);
            } else {
                imagealphablending($image, true);
            }

            $type = (string) $this->setting('image_watermark_type', 'text');
            $position = $this->normalizePosition((string) $this->setting('watermark_position', 'bottom-right'));
            $opacity = $this->normalizeOpacity($this->setting('watermark_opacity', 65));

            $applied = $type === 'image'
                ? $this->applyImageWatermark($image, $width, $height, $position, $opacity)
                : $this->applyTextWatermark($image, $width, $height, $position, $opacity);

            if (!$applied) {
                imagedestroy($image);

                return false;
            }

            $tmpPath = $absolutePath . '.wm-' . bin2hex(random_bytes(4)) . '.' . $ext;
            imagealphablending($image, false);
            imagesavealpha($image, true);
            $saved = $this->saveImage($image, $tmpPath, $ext);
            imagedestroy($image);

            clearstatcache(true, $tmpPath);
            if (!$saved || !is_file($tmpPath) || filesize($tmpPath) < 1) {
                if ($tmpPath && is_file($tmpPath)) {
                    @unlink($tmpPath);
                }

                return false;
            }

            if (!@rename($tmpPath, $absolutePath)) {
                if (!@copy($tmpPath, $absolutePath)) {
                    @unlink($tmpPath);

                    return false;
                }
                @unlink($tmpPath);
            }
            clearstatcache(true, $absolutePath);

            return true;
        } catch (\Throwable $e) {
            if ($tmpPath && is_file($tmpPath)) {
                @unlink($tmpPath);
            }
            Log::warning('Watermark processing failed: ' . $e->getMessage(), ['file' => $absolutePath]);

            return false;
        }
    }

    protected function applyTextWatermark(\GdImage $image, int $width, int $height, string $position, int $opacity): bool
    {
        $fallbackText = trim((string) ($this->setting('website_name') ?: 'ecomerceNext'));
        if ($fallbackText === '') {
            $fallbackText = 'ecomerceNext';
        }
        $text = trim((string) $this->setting('watermark_text', $fallbackText));
        if ($text === '') {
            $text = $fallbackText;
        }

        $font = $this->resolveFontPath();
        if (!$font) {
            Log::warning('Watermark skipped: no TrueType font file is available.');

            return false;
        }

        $size = max(8, min(72, (int) $this->setting('watermark_text_size', 20)));
        [$r, $g, $b] = $this->normalizeHexColor((string) $this->setting('watermark_text_color', '#FFFFFF'));
        $padding = $this->paddingFor($width, $height);

        // Shrink the font if the text is wider than the image.
        $maxTextWidth = max(10, $width - ($padding * 2));
        for ($i = 0; $i < 12; $i++) {
            $box = imagettfbbox($size, 0, $font, $text);
            $textWidth = abs($box[2] - $box[0]);
            if ($textWidth <= $maxTextWidth || $size <= 8) {
                break;
            }
            $size = max(8, (int) floor($size * ($maxTextWidth / max(1, $textWidth))));
        }

        $box = imagettfbbox($size, 0, $font, $text);
        if (!$box) {
            return false;
        }
        $textWidth = abs($box[2] - $box[0]);
        $textHeight = abs($box[1] - $box[7]);

        [$x, $y] = $this->positionOffsets($position, $width, $height, $textWidth, $textHeight, $padding);

        // Convert top-left target to the baseline expected by imagettftext().
        $drawX = $x - $box[6];
        $drawY = $y - $box[7];

        $alpha = $this->opacityToAlpha($opacity);
        $color = imagecolorallocatealpha($image, $r, $g, $b, $alpha);
        if ($color === false) {
            return false;
        }

        imagettftext($image, $size, 0, $drawX, $drawY, $color, $font, $text);

        return true;
    }

    protected function applyImageWatermark(\GdImage $image, int $width, int $height, string $position, int $opacity): bool
    {
        $watermarkPath = $this->resolveLocalAssetPath((string) $this->setting('watermark_image', ''));
        if (!$watermarkPath) {
            Log::notice('Watermark skipped: watermark image is missing or not a local file.');

            return false;
        }

        $watermark = $this->loadImage($watermarkPath, strtolower(pathinfo($watermarkPath, PATHINFO_EXTENSION)));
        if (!$watermark) {
            Log::warning('Watermark skipped: watermark image could not be decoded.', ['file' => $watermarkPath]);

            return false;
        }

        $wmWidth = imagesx($watermark);
        $wmHeight = imagesy($watermark);
        if ($wmWidth < 1 || $wmHeight < 1) {
            imagedestroy($watermark);

            return false;
        }

        $sizePercent = max(5, min(100, (int) $this->setting('watermark_image_size', 40)));
        $maxWidth = max(1, (int) round($width * ($sizePercent / 100)));
        $maxHeight = max(1, (int) round($height * 0.9));
        $scale = min($maxWidth / $wmWidth, $maxHeight / $wmHeight, 1.0);
        $newWidth = max(1, (int) round($wmWidth * $scale));
        $newHeight = max(1, (int) round($wmHeight * $scale));

        $resized = imagecreatetruecolor($newWidth, $newHeight);
        if (!$resized) {
            imagedestroy($watermark);

            return false;
        }
        imagealphablending($resized, false);
        imagesavealpha($resized, true);
        imagefill($resized, 0, 0, imagecolorallocatealpha($resized, 0, 0, 0, 127));
        imagecopyresampled($resized, $watermark, 0, 0, 0, 0, $newWidth, $newHeight, $wmWidth, $wmHeight);
        imagedestroy($watermark);

        if ($opacity < 100) {
            $ratio = $opacity / 100;
            for ($px = 0; $px < $newWidth; $px++) {
                for ($py = 0; $py < $newHeight; $py++) {
                    $rgba = imagecolorat($resized, $px, $py);
                    $alpha = ($rgba >> 24) & 0x7F;
                    if ($alpha >= 127) {
                        continue; // fully transparent pixel
                    }
                    $newAlpha = 127 - (int) round((127 - $alpha) * $ratio);
                    $rgb = $rgba & 0xFFFFFF;
                    imagesetpixel($resized, $px, $py, ($newAlpha << 24) | $rgb);
                }
            }
        }

        $padding = $this->paddingFor($width, $height);
        [$x, $y] = $this->positionOffsets($position, $width, $height, $newWidth, $newHeight, $padding);

        imagealphablending($image, true);
        imagecopy($image, $resized, $x, $y, 0, 0, $newWidth, $newHeight);
        imagedestroy($resized);

        return true;
    }

    protected function loadImage(string $path, string $extension): ?\GdImage
    {
        $image = null;
        switch ($extension) {
            case 'jpg':
            case 'jpeg':
                $image = @imagecreatefromjpeg($path);
                break;
            case 'png':
                $image = @imagecreatefrompng($path);
                break;
            case 'webp':
                if (!function_exists('imagecreatefromwebp')) {
                    return null;
                }
                $image = @imagecreatefromwebp($path);
                break;
            default:
                return null;
        }

        if (!$image) {
            return null;
        }

        if (!imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }
        if ($extension === 'png' || $extension === 'webp') {
            imagesavealpha($image, true);
            imagealphablending($image, true);
        }

        return $image;
    }

    protected function saveImage(\GdImage $image, string $path, string $extension): bool
    {
        switch ($extension) {
            case 'jpg':
            case 'jpeg':
                if ($extension === 'jpg' && imagejpeg($image, $path, 90)) {
                    return true;
                }
                if ($extension === 'jpeg' && imagejpeg($image, $path, 90)) {
                    return true;
                }
                // Source was .jpg/.jpeg; GD accepts either name.
                return imagejpeg($image, $path, 90);
            case 'png':
                return imagepng($image, $path, 6);
            case 'webp':
                if (!function_exists('imagewebp')) {
                    return false;
                }

                return imagewebp($image, $path, 90);
            default:
                return false;
        }
    }

    protected function resolveFontPath(): ?string
    {
        $candidates = [
            public_path('assets/fonts/robotoMedium.ttf'),
            public_path('assets/fonts/watermark-sans.ttf'),
            base_path('vendor/mpdf/mpdf/ttfonts/DejaVuSans-Bold.ttf'),
        ];
        foreach ($candidates as $candidate) {
            if (is_file($candidate) && is_readable($candidate)) {
                return $candidate;
            }
        }

        return null;
    }

    /**
     * Resolve the configured watermark image (upload ID, relative URL or local absolute URL)
     * into a safe file path inside public/.
     */
    protected function resolveLocalAssetPath(string $value): ?string
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }

        if (ctype_digit($value)) {
            $upload = Upload::find((int) $value);
            if (!$upload || !$upload->file_name) {
                return null;
            }

            return $this->safePublicPath((string) $upload->file_name);
        }

        $appUrl = (string) config('app.url', '');
        $appHost = strtolower((string) parse_url($appUrl, PHP_URL_HOST));
        $appBasePath = rtrim((string) parse_url($appUrl, PHP_URL_PATH), '/');

        if (preg_match('#^https?://#i', $value)) {
            $host = strtolower((string) parse_url($value, PHP_URL_HOST));
            if ($host !== '' && $appHost !== '' && $host !== $appHost && !in_array($host, ['localhost', '127.0.0.1'], true)) {
                return null; // never fetch remote watermarks
            }
            $path = (string) parse_url($value, PHP_URL_PATH);
        } elseif (str_starts_with($value, '//')) {
            $parts = parse_url('https:' . $value);
            $host = strtolower((string) ($parts['host'] ?? ''));
            if ($host !== '' && $appHost !== '' && $host !== $appHost && !in_array($host, ['localhost', '127.0.0.1'], true)) {
                return null;
            }
            $path = (string) ($parts['path'] ?? '');
        } elseif (str_contains($value, '..')) {
            return null;
        } else {
            $path = $value;
        }

        $path = rawurldecode($path);
        if ($appBasePath !== '' && str_starts_with($path, $appBasePath . '/')) {
            $path = substr($path, strlen($appBasePath));
        }
        $path = ltrim($path, '/');
        if (str_starts_with($path, 'public/')) {
            $path = substr($path, strlen('public/'));
        }

        return $this->safePublicPath($path);
    }

    protected function safePublicPath(string $relative): ?string
    {
        $relative = ltrim(str_replace('\\', '/', trim($relative)), '/');
        if ($relative === '' || str_contains($relative, '..')) {
            return null;
        }

        $publicRoot = realpath(public_path());
        $candidate = public_path($relative);
        $real = realpath($candidate);
        if (!$publicRoot || !$real) {
            return null;
        }
        $publicRoot = rtrim(str_replace('\\', '/', $publicRoot), '/') . '/';
        $normalized = str_replace('\\', '/', $real);
        if (!str_starts_with($normalized, $publicRoot)) {
            return null;
        }
        if (!is_file($normalized) || !is_readable($normalized)) {
            return null;
        }
        if (!@getimagesize($normalized)) {
            return null;
        }

        return $real;
    }

    protected function paddingFor(int $width, int $height): int
    {
        return max(10, (int) round(min($width, $height) * 0.02));
    }

    protected function normalizePosition(string $position): string
    {
        $position = strtolower(trim($position));
        if ($position === 'top') {
            $position = 'top-center';
        } elseif ($position === 'bottom') {
            $position = 'bottom-center';
        }

        return in_array($position, self::POSITIONS, true) ? $position : 'bottom-right';
    }

    protected function normalizeOpacity(mixed $value): int
    {
        if (is_string($value) && str_contains($value, '.')) {
            $value = (float) $value * 100;
        }
        if (!is_numeric($value)) {
            return 65;
        }

        return max(0, min(100, (int) round((float) $value)));
    }

    protected function opacityToAlpha(int $opacity): int
    {
        return 127 - (int) round(127 * ($opacity / 100));
    }

    /**
     * @return array{0:int,1:int,2:int}
     */
    protected function normalizeHexColor(string $value): array
    {
        $value = trim($value);
        if (preg_match('/^#?([0-9a-fA-F]{3})$/', $value, $m)) {
            return [
                hexdec(str_repeat($m[1][0], 2)),
                hexdec(str_repeat($m[1][1], 2)),
                hexdec(str_repeat($m[1][2], 2)),
            ];
        }
        if (preg_match('/^#?([0-9a-fA-F]{6})/', $value, $m)) {
            return [
                hexdec(substr($m[1], 0, 2)),
                hexdec(substr($m[1], 2, 2)),
                hexdec(substr($m[1], 4, 2)),
            ];
        }
        if (preg_match('/rgba?\(\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})/i', $value, $m)) {
            return [min(255, (int) $m[1]), min(255, (int) $m[2]), min(255, (int) $m[3])];
        }

        return [255, 255, 255];
    }

    /**
     * Top-left position of a box inside the image for the given anchor.
     *
     * @return array{0:int,1:int}
     */
    protected function positionOffsets(string $position, int $imageWidth, int $imageHeight, int $boxWidth, int $boxHeight, int $padding): array
    {
        [$vertical, $horizontal] = array_pad(explode('-', $position, 2), 2, 'center');
        if ($position === 'center') {
            $vertical = 'center';
            $horizontal = 'center';
        }

        $x = match ($horizontal) {
            'left' => $padding,
            'right' => $imageWidth - $boxWidth - $padding,
            default => (int) round(($imageWidth - $boxWidth) / 2),
        };
        $y = match ($vertical) {
            'top' => $padding,
            'bottom' => $imageHeight - $boxHeight - $padding,
            default => (int) round(($imageHeight - $boxHeight) / 2),
        };

        $x = max(0, min($x, max(0, $imageWidth - $boxWidth)));
        $y = max(0, min($y, max(0, $imageHeight - $boxHeight)));

        return [(int) $x, (int) $y];
    }
}
