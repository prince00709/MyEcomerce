<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Upload;
use Response;
use Auth;
use Storage;
use App\Services\SvgSanitizer;
use App\Services\UploadSecurityService;
use Illuminate\Support\Facades\Image;
use Str;

class AizUploadController extends Controller
{
    public function index(Request $request)
    {

        $all_uploads = (auth()->user()->user_type == 'seller') ? Upload::where('user_id', auth()->user()->id) : Upload::query();
        $search = null;
        $sort_by = null;

        if ($request->search != null) {
            $search = $request->search;
            $all_uploads->where('file_original_name', 'like', '%' . $request->search . '%');
        }

        $sort_by = $request->sort;
        switch ($request->sort) {
            case 'newest':
                $all_uploads->orderBy('created_at', 'desc');
                break;
            case 'oldest':
                $all_uploads->orderBy('created_at', 'asc');
                break;
            case 'smallest':
                $all_uploads->orderBy('file_size', 'asc');
                break;
            case 'largest':
                $all_uploads->orderBy('file_size', 'desc');
                break;
            default:
                $all_uploads->orderBy('created_at', 'desc');
                break;
        }

        $all_uploads = $all_uploads->paginate(60)->appends(request()->query());


        return (auth()->user()->user_type == 'seller')
            ? view('seller.uploads.index', compact('all_uploads', 'search', 'sort_by'))
            : view('backend.uploaded_files.index', compact('all_uploads', 'search', 'sort_by'));
    }

    public function create()
    {
        if(env('DEMO_MODE') == 'On'){
            flash(translate('Data can not change in demo mode.'))->info();
            return back();
        }

        return (auth()->user()->user_type == 'seller')
            ? view('seller.uploads.create')
            : view('backend.uploaded_files.create');
    }


    public function show_uploader(Request $request)
    {
        return view('uploader.aiz-uploader');
    }
    
    public function upload(Request $request)
    {
        $type = array(
            "jpg" => "image",
            "jpeg" => "image",
            "png" => "image",
            "svg" => "image",
            "webp" => "image",
            "gif" => "image",
            "mp4" => "video",
            "mpg" => "video",
            "mpeg" => "video",
            "webm" => "video",
            "ogg" => "video",
            "avi" => "video",
            "mov" => "video",
            "flv" => "video",
            "swf" => "video",
            "mkv" => "video",
            "wmv" => "video",
            "wma" => "audio",
            "aac" => "audio",
            "wav" => "audio",
            "mp3" => "audio",
            "zip" => "archive",
            "rar" => "archive",
            "7z" => "archive",
            "doc" => "document",
            "txt" => "document",
            "docx" => "document",
            "pdf" => "document",
            "csv" => "document",
            "xml" => "document",
            "ods" => "document",
            "xlr" => "document",
            "xls" => "document",
            "xlsx" => "document"
        );

        if ($request->hasFile('aiz_file')) {
            $security = app(UploadSecurityService::class);
            $check = $security->validate($request->file('aiz_file'), true, UploadSecurityService::DEFAULT_MAX_BYTES);
            if (!$check['ok']) {
                return response()->json(['error' => $check['error']], 422);
            }

            $upload = new Upload;
            $extension = $check['extension'];

            if (isset($type[$extension])) {
                $upload->file_original_name = $check['original_name'];

                if ($extension == 'svg') {
                    file_put_contents($request->file('aiz_file')->getRealPath(), (string) $check['sanitized_svg']);
                }

                $size = $request->file('aiz_file')->getSize();

                if ($type[$extension] == 'image' && $extension != 'svg') {
                    if (filter_var($request->input('no_compression'), FILTER_VALIDATE_BOOLEAN)) {
                        // "Upload without compromising picture quality": store the original
                        // image exactly as uploaded — no re-encode, no resize, no format change.
                        $path = 'uploads/all/' . Str::random(40) . '.' . $extension;
                        $request->file('aiz_file')->move(base_path('public/uploads/all'), basename($path));
                        clearstatcache();
                        $size = filesize(base_path('public/') . $path);
                    } else {
                    if (get_setting('uploaded_image_format') != "default") {
                        $extension = get_setting('uploaded_image_format');
                    }
                    try {
                        $path = 'uploads/all/'. Str::random(40) . '.' .$extension;
                        $img = Image::fromPath($request->file('aiz_file')->getRealPath())
                            ->toFormat($extension)
                            ->quality(75);
                        $height = $img->height();
                        $width = $img->width();

                        // Image optimization
                        if (get_setting('disable_image_optimization') != 1) {
                            if ($width > $height && $width > 1500) {
                                $img = $img->scale(width: 1500);
                            } elseif ($height > 1500) {
                                $img = $img->scale(height: 800);
                            }
                        }

                        file_put_contents(base_path('public/') . $path, $img->toBytes());
                        clearstatcache();
                        try {
                            app(\App\Services\WatermarkService::class)->applyToFile(base_path('public/') . $path, $extension);
                        } catch (\Throwable $e) {
                            \Illuminate\Support\Facades\Log::warning('Watermark processing failed in legacy uploader: ' . $e->getMessage());
                        }
                        clearstatcache();
                        $size = filesize(base_path('public/') . $path);
                    } catch (\Exception $e) {
                        //dd($e);
                    }
                    }
                }else{
                    $path = $request->file('aiz_file')->store('uploads/all', 'local');
                }

                if (env('FILESYSTEM_DRIVER') != 'local') {
                    // Return MIME type ala mimetype extension
                    $finfo = finfo_open(FILEINFO_MIME_TYPE);
                    // Get the MIME type of the file
                    $file_mime = finfo_file($finfo, base_path('public/') . $path);

                    Storage::disk(env('FILESYSTEM_DRIVER'))->put(
                        $path,
                        file_get_contents(base_path('public/') . $path),
                        [
                            'visibility' => 'public',
                            'ContentType' =>  $extension == 'svg' ? 'image/svg+xml' : $file_mime
                        ]
                    );

                    if ($check['original_name'] !== 'updates') {
                        $safeLocal = $security->resolveSafePublicUploadPath($path);
                        if ($safeLocal !== null && is_file($safeLocal)) {
                            @unlink($safeLocal);
                        }
                    }
                }

                $upload->extension = $extension;
                $upload->file_name = $path;
                $upload->user_id = Auth::user()->id;
                $upload->type = $type[$upload->extension];
                $upload->file_size = $size;
                $upload->save();
            }
            return '{}';
        }
    }

    public function get_uploaded_files(Request $request)
    {
        $uploads = Upload::where('user_id', Auth::user()->id);
        if ($request->search != null) {
            $uploads->where('file_original_name', 'like', '%' . $request->search . '%');
        }
        if ($request->sort != null) {
            switch ($request->sort) {
                case 'newest':
                    $uploads->orderBy('created_at', 'desc');
                    break;
                case 'oldest':
                    $uploads->orderBy('created_at', 'asc');
                    break;
                case 'smallest':
                    $uploads->orderBy('file_size', 'asc');
                    break;
                case 'largest':
                    $uploads->orderBy('file_size', 'desc');
                    break;
                default:
                    $uploads->orderBy('created_at', 'desc');
                    break;
            }
        }
        return $uploads->paginate(60)->appends(request()->query());
    }

    public function destroy($id)
    {
        $upload = Upload::findOrFail($id);

        if (!in_array(auth()->user()->user_type, ['admin', 'staff'], true) && (int) $upload->user_id !== (int) auth()->user()->id) {
            flash(translate("You don't have permission for deleting this!"))->error();
            return back();
        }
        try {
            $security = app(UploadSecurityService::class);
            $safePath = $security->resolveSafePublicUploadPath($upload->file_name);
            if (env('FILESYSTEM_DRIVER') != 'local') {
                $rel = trim(str_replace('\\', '/', (string) $upload->file_name), '/');
                if ($rel !== '' && str_starts_with($rel, 'uploads/') && !str_contains($rel, '..') && !str_contains($rel, "\0")) {
                    Storage::disk(env('FILESYSTEM_DRIVER'))->delete($rel);
                }
                if ($safePath !== null && is_file($safePath)) {
                    @unlink($safePath);
                }
            } elseif ($safePath !== null && is_file($safePath)) {
                @unlink($safePath);
            }
            $upload->delete();
            flash(translate('File deleted successfully'))->success();
        } catch (\Exception $e) {
            $upload->delete();
            flash(translate('File deleted successfully'))->success();
        }
        return back();
    }

    public function bulk_uploaded_files_delete(Request $request)
    {
        if ($request->id) {
            foreach ($request->id as $file_id) {
                $this->destroy($file_id);
            }
            return 1;
        } else {
            return 0;
        }
    }

    public function get_preview_files(Request $request)
    {
        $ids = explode(',', $request->ids);
        $files = Upload::whereIn('id', $ids)
            ->orderByRaw("FIELD(id, " . implode(',', $ids) . ")")
            ->get();
        $new_file_array = [];
        foreach ($files as $file) {
            $file['file_name'] = my_asset($file->file_name);
            if ($file->external_link) {
                $file['file_name'] = $file->external_link;
            }
            $new_file_array[] = $file;
        }
        // dd($new_file_array);
        return $new_file_array;
        // return $files;
    }

    public function all_file()
    {
        $security = app(UploadSecurityService::class);
        $uploads = Upload::all();
        foreach ($uploads as $upload) {
            try {
                $safePath = $security->resolveSafePublicUploadPath($upload->file_name);
                if (env('FILESYSTEM_DRIVER') != 'local') {
                    $rel = trim(str_replace('\\', '/', (string) $upload->file_name), '/');
                    if ($rel !== '' && str_starts_with($rel, 'uploads/') && !str_contains($rel, '..') && !str_contains($rel, "\0")) {
                        Storage::disk(env('FILESYSTEM_DRIVER'))->delete($rel);
                    }
                    if ($safePath !== null && is_file($safePath)) {
                        @unlink($safePath);
                    }
                } elseif ($safePath !== null && is_file($safePath)) {
                    @unlink($safePath);
                }
                $upload->delete();
                flash(translate('File deleted successfully'))->success();
            } catch (\Exception $e) {
                $upload->delete();
                flash(translate('File deleted successfully'))->success();
            }
        }

        Upload::query()->truncate();

        return back();
    }

    //Download project attachment
    public function attachment_download($id)
    {
        $project_attachment = Upload::find($id);
        if (!$project_attachment) {
            return response('File not found.', 404);
        }
        $safePath = app(UploadSecurityService::class)->resolveSafePublicUploadPath($project_attachment->file_name);
        if ($safePath === null) {
            return response('File not found.', 404);
        }
        $downloadName = app(UploadSecurityService::class)->normalizeBaseName((string) $project_attachment->file_original_name)
            . '.' . strtolower((string) ($project_attachment->extension ?: pathinfo($safePath, PATHINFO_EXTENSION)));

        return Response::download($safePath, $downloadName, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
    //Download project attachment
    public function file_info(Request $request)
    {
        $file = Upload::findOrFail($request['id']);

        return (auth()->user()->user_type == 'seller')
            ? view('seller.uploads.info', compact('file'))
            : view('backend.uploaded_files.info', compact('file'));
    }
}
