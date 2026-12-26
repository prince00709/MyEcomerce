<?php

namespace App\Http\Traits;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\ResourceCollection;

trait ApiResponseTrait
{
    protected function successResponse(
        mixed $data = null,
        string $message = 'Success',
        int $status = 200,
        ?array $meta = null
    ): JsonResponse {
        $payload = [
            'success' => true,
            'message' => \App\Services\BackendMessages::translate($message),
            'data' => $data,
        ];

        if ($meta !== null) {
            $payload['meta'] = $meta;
        }

        return response()->json($payload, $status);
    }

    protected function paginatedResponse(
        LengthAwarePaginator $paginator,
        mixed $items,
        string $message = 'Retrieved successfully',
        array $extraMeta = []
    ): JsonResponse {
        if ($items instanceof ResourceCollection) {
            $items = $items->resolve();
        }

        return response()->json([
            'success' => true,
            'message' => \App\Services\BackendMessages::translate($message),
            'data' => $items,
            'meta' => array_merge([
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ], $extraMeta),
        ]);
    }

    protected function errorResponse(
        string $message = 'An error occurred',
        int $status = 400,
        ?array $errors = null,
        mixed $data = null
    ): JsonResponse {
        $payload = [
            'success' => false,
            'message' => \App\Services\BackendMessages::translate($message),
            'data' => $data,
        ];

        if ($errors !== null) {
            $payload['errors'] = \App\Services\BackendMessages::errors($errors);
        }

        return response()->json($payload, $status);
    }
}
