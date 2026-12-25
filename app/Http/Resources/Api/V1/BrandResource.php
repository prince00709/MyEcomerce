<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BrandResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->getTranslation('name'),
            'slug' => $this->slug,
            'logo' => $this->logo ? uploaded_asset($this->logo) : null,
            'top' => (bool) $this->top,
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
            'products_count' => $this->when(isset($this->products_count_custom), fn () => (int) $this->products_count_custom),
        ];
    }
}
