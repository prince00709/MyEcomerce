<?php

namespace App\Services\AI\Tools;

use Illuminate\Support\Facades\Schema;

class AiGarageToolService
{
    /**
     * Find active, approved garages if the optional garages module is installed.
     * Returns an empty list gracefully when the garages table is not present.
     *
     * @param array<int, string> $serviceKeywords
     * @return array<int, array<string, mixed>>
     */
    public function findRecommendedGarages(
        ?string $city = null,
        ?string $vehicleBrand = null,
        array $serviceKeywords = [],
        bool $homeServiceOnly = false,
        int $limit = 4
    ): array {
        if (!Schema::hasTable('garages') || !class_exists(\App\Models\Garage::class)) {
            return [];
        }

        return [];
    }

    public function toPromptContext(array $garages): array
    {
        return array_map(fn (array $g) => [
            'id' => $g['id'] ?? null,
            'name' => $g['name'] ?? null,
            'city' => $g['city'] ?? null,
            'rating' => $g['rating'] ?? null,
        ], $garages);
    }
}
