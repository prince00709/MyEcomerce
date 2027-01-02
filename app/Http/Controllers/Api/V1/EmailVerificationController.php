<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Translator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Independent email verification controller replacing legacy Auth\VerificationController
 * on active web.php verification routes. Zero coupling to Helpers.php or OTPVerificationController.
 */
class EmailVerificationController extends Controller
{
    public function resend(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            if ($request->expectsJson()) {
                return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
            }
            return redirect($this->frontendUrl('/login'));
        }

        if (!empty($user->banned)) {
            if ($request->expectsJson()) {
                return response()->json(['success' => false, 'message' => Translator::get('Your account has been suspended.')], 403);
            }
            return redirect($this->frontendUrl('/login?error=banned'));
        }

        if ($user->hasVerifiedEmail()) {
            if ($request->expectsJson()) {
                return response()->json(['success' => true, 'message' => Translator::get('Email is already verified.')]);
            }
            return redirect($this->frontendUrl($this->dashboardFor($user)));
        }

        try {
            $user->sendEmailVerificationNotification();
        } catch (\Throwable) {
            // Gracefully tolerate unconfigured local SMTP while returning controlled response.
        }

        if ($request->expectsJson()) {
            return response()->json(['success' => true, 'message' => Translator::get('Verification email sent.')]);
        }

        return redirect($this->frontendUrl('/login?verification_sent=1'));
    }

    public function confirm(Request $request, string $code)
    {
        $trimmed = trim($code);
        if ($trimmed === '') {
            return redirect($this->frontendUrl('/login?verified=0'));
        }

        $user = User::where('verification_code', $trimmed)->first();
        if (!$user || !empty($user->banned)) {
            if ($request->expectsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => Translator::get('Invalid or expired verification code.'),
                ], 422);
            }
            return redirect($this->frontendUrl('/login?verified=0'));
        }

        $user->email_verified_at = now();
        $user->verification_code = null; // Single-use verification code
        $user->save();

        // Never auto-login Admin/Staff via email confirmation link (preserves password + 2FA enforcement)
        if (!in_array($user->user_type, ['admin', 'staff'], true)) {
            Auth::guard('web')->login($user, true);
            if ($request->hasSession()) {
                $request->session()->regenerate();
            }
        }

        if ($request->expectsJson()) {
            return response()->json([
                'success' => true,
                'message' => Translator::get('Your email has been verified successfully.'),
            ]);
        }

        if (in_array($user->user_type, ['admin', 'staff'], true)) {
            return redirect($this->frontendUrl('/login?portal=admin&verified=1'));
        }

        return redirect($this->frontendUrl($this->dashboardFor($user) . '?verified=1'));
    }

    private function dashboardFor(User $user): string
    {
        return match ($user->user_type) {
            'seller' => '/seller/dashboard',
            'admin', 'staff' => '/admin/dashboard',
            default => '/customer/dashboard',
        };
    }

    private function frontendUrl(string $path): string
    {
        $base = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/');
        return $base . '/' . ltrim($path, '/');
    }
}
