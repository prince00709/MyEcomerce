<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Upload;
use App\Services\UploadSecurityService;
use App\Services\WatermarkService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class UploadController extends Controller
{
    use ApiResponseTrait;

    public function __construct(protected UploadSecurityService $uploadSecurity)
    {
    }

    public function index(Request $request)
    {
        $user = $request->user();
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        $query = Upload::query();

        if (!in_array($user->user_type, ['admin', 'staff'], true)) {
            $query->where('user_id', $user->id);
        }
        if ($request->filled('search')) {
            $query->where('file_original_name', 'like', '%' . $request->search . '%');
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        $mapUpload = fn ($u) => [
            'id' => $u->id,
            'file_original_name' => $u->file_original_name,
            'file_name' => $u->file_name,
            'url' => uploaded_asset($u->id),
            'extension' => $u->extension,
            'type' => $u->type,
            'file_size' => (int) $u->file_size,
            'created_at' => optional($u->created_at)->toIso8601String(),
        ];

        if ($request->boolean('all')) {
            $items = $query->latest()->get()->map($mapUpload)->values();
            return $this->successResponse($items, 'Uploads retrieved successfully');
        }

        $uploads = $query->latest()->paginate(min(48, max(12, (int) $request->input('per_page', 24))));
        $items = $uploads->getCollection()->map($mapUpload)->values();

        return $this->paginatedResponse($uploads, $items, 'Uploads retrieved successfully');
    }

    public function store(Request $request)
    {
        $user = $request->user();
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        $request->validate([
            'file' => ['required', 'file', 'max:51200'],
        ]);

        $file = $request->file('file');
        $check = $this->uploadSecurity->validate($file, false, UploadSecurityService::DEFAULT_MAX_BYTES);
        if (!$check['ok']) {
            return $this->errorResponse(translate((string) $check['error']), 422);
        }

        $ext = $check['extension'];
        $originalName = $check['original_name'];
        $storedName = Str::random(32) . '.' . $ext;
        $relativePath = 'uploads/all/' . $storedName;

        $destDir = public_path('uploads/all');
        if (!is_dir($destDir)) {
            mkdir($destDir, 0755, true);
        }
        $file->move($destDir, $storedName);

        // Apply the configured watermark once, at upload time. GIF is left untouched.
        $storedPath = $destDir . DIRECTORY_SEPARATOR . $storedName;
        if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
            try {
                app(WatermarkService::class)->applyToFile($storedPath, $ext);
            } catch (\Throwable $e) {
                Log::warning('Watermark processing failed during upload: ' . $e->getMessage(), [
                    'file' => $storedPath,
                ]);
            }
        }

        $upload = new Upload();
        $upload->file_original_name = $originalName;
        $upload->file_name = $relativePath;
        $upload->user_id = $user->id;
        $upload->extension = $ext;
        $upload->type = $check['type'];
        $upload->file_size = filesize($storedPath) ?: 0;
        $upload->save();

        return $this->successResponse([
            'id' => $upload->id,
            'file_original_name' => $upload->file_original_name,
            'file_name' => $upload->file_name,
            'url' => uploaded_asset($upload->id),
            'extension' => $upload->extension,
            'type' => $upload->type,
            'file_size' => (int) $upload->file_size,
        ], translate('File uploaded successfully.'), 201);
    }

    public function destroy(int $id, Request $request)
    {
        $user = $request->user();
        if (!empty($user->banned)) {
            return $this->errorResponse(translate('Your account has been suspended.'), 403);
        }

        $upload = Upload::findOrFail($id);

        if (!in_array($user->user_type, ['admin', 'staff'], true) && (int) $upload->user_id !== (int) $user->id) {
            return $this->errorResponse(translate('You are not authorized to delete this file.'), 403);
        }

        if (!$request->boolean('force')) {
            $idStr = (string) $upload->id;
            $inProducts = DB::table('products')
                ->where('thumbnail_img', $idStr)
                ->orWhere('meta_img', $idStr)
                ->orWhereRaw('FIND_IN_SET(?, photos) > 0', [$idStr])
                ->exists();
            $inStocks = DB::table('product_stocks')
                ->where('image', $upload->id)
                ->exists();
            $inCategories = DB::table('categories')
                ->where('banner', $idStr)
                ->orWhere('icon', $idStr)
                ->orWhere('cover_image', $idStr)
                ->exists();
            $inBrands = DB::table('brands')
                ->where('logo', $idStr)
                ->exists();

            if ($inProducts || $inStocks || $inCategories || $inBrands) {
                return $this->errorResponse(translate('This file is currently in use by a product, category, or brand and cannot be deleted.'), 409);
            }
        }

        $safePath = $this->uploadSecurity->resolveSafePublicUploadPath($upload->file_name);
        if ($safePath !== null && is_file($safePath)) {
            @unlink($safePath);
        }
        $upload->delete();

        return $this->successResponse(null, translate('File deleted successfully.'));
    }
}
