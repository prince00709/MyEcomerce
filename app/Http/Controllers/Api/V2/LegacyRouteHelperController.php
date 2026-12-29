<?php

namespace App\Http\Controllers\Api\V2;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;

class LegacyRouteHelperController extends Controller
{
    public function googleRecaptcha(): View
    {
        return view('frontend.google_recaptcha.app_recaptcha');
    }

    public function fallback(): JsonResponse
    {
        return response()->json([
            'data' => [],
            'success' => false,
            'status' => 404,
            'message' => 'Invalid Route',
        ]);
    }
}
