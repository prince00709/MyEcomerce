<?php

namespace App\Exceptions;

use App\Utility\NgeniusUtility;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Exceptions\Handler as ExceptionHandler;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Routing\Exceptions\InvalidSignatureException;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

class Handler extends ExceptionHandler
{
    protected $dontReport = [
        //
    ];

    protected $dontFlash = [
        'current_password',
        'password',
        'password_confirmation',
    ];

    public function register()
    {
        $this->reportable(function (Throwable $e) {
            //
        });
    }

    public function render($request, Throwable $e)
    {
        if ($request->is('api/v1/*')) {
            return \App\Services\BackendMessages::translateResponse($this->renderApiV1Exception($e));
        }

        if ($e instanceof InvalidSignatureException || $request->is('invoice/*')) {
            return $this->renderInvoiceException($request, $e);
        }

        if ($e instanceof Redirectingexception) {
            return redirect()->back();
        }

        if ($this->isHttpException($e)) {
            if ($request->is('customer-products/admin')) {
                return NgeniusUtility::initPayment();
            }
        }

        $response = parent::render($request, $e);
        if ($request->is('api/*') && $response instanceof \Symfony\Component\HttpFoundation\JsonResponse) {
            return \App\Services\BackendMessages::translateResponse($response);
        }
        return $response;
    }

    protected function renderApiV1Exception(Throwable $e)
    {
        if ($e instanceof ValidationException) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Validation failed.',
                'data' => null,
                'errors' => $e->errors(),
            ], 422);
        }

        if ($e instanceof AuthenticationException) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
                'data' => null,
            ], 401);
        }

        if ($e instanceof AuthorizationException) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Forbidden.',
                'data' => null,
            ], 403);
        }

        if ($e instanceof ModelNotFoundException || $e instanceof NotFoundHttpException) {
            return response()->json([
                'success' => false,
                'message' => 'Resource not found.',
                'data' => null,
            ], 404);
        }

        if ($e instanceof TokenMismatchException) {
            return response()->json([
                'success' => false,
                'message' => 'CSRF token mismatch.',
                'data' => null,
            ], 419);
        }

        if ($e instanceof ThrottleRequestsException) {
            return response()->json([
                'success' => false,
                'message' => 'Too many requests. Please try again later.',
                'data' => null,
            ], 429);
        }

        if ($e instanceof HttpExceptionInterface) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Request error.',
                'data' => null,
            ], $e->getStatusCode());
        }

        return response()->json([
            'success' => false,
            'message' => config('app.debug') ? $e->getMessage() : 'Internal server error.',
            'data' => null,
        ], 500);
    }

    protected function renderInvoiceException($request, Throwable $e)
    {
        if ($e instanceof InvalidSignatureException) {
            $status = 403;
            $message = 'Invalid or expired invoice link.';
        } elseif ($e instanceof ThrottleRequestsException) {
            $status = 429;
            $message = 'Too many requests. Please try again later.';
        } elseif ($e instanceof ModelNotFoundException || $e instanceof NotFoundHttpException) {
            $status = 404;
            $message = 'Invoice not available.';
        } elseif ($e instanceof HttpExceptionInterface) {
            $status = $e->getStatusCode();
            $message = match ($status) {
                403 => 'Invalid or expired invoice link.',
                404 => 'Invoice not available.',
                default => 'Unable to process invoice request.',
            };
        } else {
            $status = 500;
            $message = 'Unable to process invoice request.';
        }

        if ($request->expectsJson()) {
            return response()->json([
                'success' => false,
                'message' => $message,
                'data' => null,
            ], $status, [
                'Cache-Control' => 'private, no-store, max-age=0',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return response($message, $status, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
