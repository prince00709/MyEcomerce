<?php

namespace App\Support;

use App\Models\Upload;
use Illuminate\Support\Facades\Storage;

/**
 * Independent media URL resolver (zero coupling to app/Http/Helpers.php).
 */
final class MediaUrl
{
    /** @var array<string, ?string> */
    private static array $memo = [];

    /**
     * Resolve an Upload ID (or comma-separated ID list / array) to its public URL.
     */
    public static function forUpload(int|string|array|null $id): ?string
    {
        if (is_array($id)) {
            $id = reset($id);
        }

        if (is_string($id) && str_contains($id, ',')) {
            $id = trim(explode(',', $id)[0]);
        }

        if ($id === null || $id === '') {
            return null;
        }

        $key = (string) $id;
        if (array_key_exists($key, self::$memo)) {
            return self::$memo[$key];
        }

        if (!is_numeric($key)) {
            return self::$memo[$key] = self::forPath($key);
        }

        $upload = Upload::find((int) $key);
        if (!$upload) {
            return self::$memo[$key] = null;
        }

        if (!empty($upload->external_link)) {
            return self::$memo[$key] = (string) $upload->external_link;
        }

        return self::$memo[$key] = self::forPath((string) $upload->file_name);
    }

    /**
     * Resolve a stored relative media path into a public URL.
     */
    public static function forPath(?string $relativePath): ?string
    {
        $path = trim((string) ($relativePath ?? ''));
        if ($path === '') {
            return null;
        }

        if (preg_match('#^https?://#i', $path)) {
            return $path;
        }

        $clean = ltrim(str_replace('\\', '/', $path), '/');
        if (str_contains($clean, '..') || str_contains($clean, "\0")) {
            return null;
        }

        $driver = (string) config('filesystems.default', 'local');
        if ($driver !== 'local' && $driver !== 'public') {
            try {
                return Storage::disk($driver)->url($clean);
            } catch (\Throwable) {
                // Fall back to local public URL
            }
        }

        return url($clean);
    }

    public static function placeholder(): string
    {
        return url('assets/img/placeholder.jpg');
    }

    public static function flush(): void
    {
        self::$memo = [];
    }
}
