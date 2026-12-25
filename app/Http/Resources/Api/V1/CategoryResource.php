<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => (int) $this->parent_id,
            'level' => (int) $this->level,
            'name' => $this->getTranslation('name'),
            'slug' => $this->slug,
            'order_level' => (int) $this->order_level,
            'featured' => (bool) $this->featured,
            'banner' => $this->banner ? uploaded_asset($this->banner) : null,
            'icon' => $this->icon ? uploaded_asset($this->icon) : null,
            'cover_image' => $this->cover_image ? uploaded_asset($this->cover_image) : null,
            'meta_title' => $this->meta_title ?: $this->getTranslation('name'),
            'meta_description' => $this->meta_description ?: '',
            'meta_keywords' => $this->meta_keywords ?: '',
            'meta_image' => $this->banner ? uploaded_asset($this->banner) : ($this->cover_image ? uploaded_asset($this->cover_image) : null),
            'products_count' => $this->when(isset($this->products_count_custom), fn () => (int) $this->products_count_custom),
            'children' => $this->whenLoaded('childrenCategories', function () {
                return CategoryResource::collection($this->childrenCategories);
            }),
        ];
    }
}
