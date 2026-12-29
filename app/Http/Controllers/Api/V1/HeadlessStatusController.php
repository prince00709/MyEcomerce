<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class HeadlessStatusController extends Controller
{
    public function status(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'ecomerceNext Headless Laravel API',
            'api_v1' => url('/api/v1/bootstrap'),
            'frontend_url' => config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:3000')),
        ]);
    }

    public function refreshCsrf(): JsonResponse
    {
        return response()->json(['csrf_token' => csrf_token()]);
    }
}
