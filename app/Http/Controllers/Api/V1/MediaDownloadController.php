<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Upload;
use App\Services\UploadSecurityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Response;

/**
 * Independent media attachment download controller replacing legacy AizUploadController::attachment_download
 * on GET /aiz-uploader/download/{id} with strict path-traversal confinement.
 */
class MediaDownloadController extends Controller
{
    public function __construct(protected UploadSecurityService $uploadSecurity)
    {
    }

    public function download(Request $request, $id)
    {
        if (!is_numeric($id) || (int) $id <= 0) {
            return $this->notFoundResponse($request);
        }

        $upload = Upload::find((int) $id);
        if (!$upload) {
            return $this->notFoundResponse($request);
        }

        $safePath = $this->uploadSecurity->resolveSafePublicUploadPath($upload->file_name);
        if ($safePath === null) {
            return $this->notFoundResponse($request);
        }

        $ext = strtolower((string) ($upload->extension ?: pathinfo($safePath, PATHINFO_EXTENSION)));
        $downloadName = $this->uploadSecurity->normalizeBaseName((string) $upload->file_original_name)
            . ($ext !== '' ? '.' . $ext : '');

        return Response::download($safePath, $downloadName, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function notFoundResponse(Request $request)
    {
        if ($request->expectsJson()) {
            return response()->json(['success' => false, 'message' => 'File not found.'], 404);
        }

        return response('File not found.', 404);
    }
}
