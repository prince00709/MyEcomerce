<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $stocks = $this->relationLoaded('stocks') ? $this->stocks : $this->stocks()->with('wholesalePrices')->get();
        $firstStock = $stocks->first();
        $sku = $firstStock?->sku ?: ($this->part_number ?: null);
        $totalQty = $this->variant_product
            ? (int) $stocks->sum('qty')
            : (int) ($firstStock?->qty ?? $this->current_stock ?? 0);

        $discountPct = (int) discount_in_percentage($this->resource);
        $minQty = max(1, (int) ($this->min_qty ?: 1));

        $basePriceNum = (float) home_base_price($this->resource, false);
        $discountedPriceNum = (float) home_discounted_base_price($this->resource, false);

        $lowestTier = null;
        if ($this->wholesale_product && $firstStock && $firstStock->relationLoaded('wholesalePrices') && $firstStock->wholesalePrices->isNotEmpty()) {
            $tier = $firstStock->wholesalePrices->sortBy('price')->first();
            if ($tier) {
                $lowestTier = [
                    'min_qty' => (int) $tier->min_qty,
                    'max_qty' => (int) $tier->max_qty,
                    'price' => (float) $tier->price,
                    'price_formatted' => single_price((float) $tier->price),
                ];
            }
        }

        $brand = $this->relationLoaded('brand') && $this->brand ? [
            'id' => $this->brand->id,
            'name' => $this->brand->getTranslation('name'),
            'slug' => $this->brand->slug,
            'logo' => $this->brand->logo ? uploaded_asset($this->brand->logo) : null,
        ] : null;

        return [
            'id' => $this->id,
            'name' => $this->getTranslation('name'),
            'slug' => $this->slug,
            'thumbnail' => $this->thumbnail_img ? uploaded_asset($this->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
            'sku' => $sku,
            'oem_number' => $this->oem_number,
            'part_number' => $this->part_number,
            'part_type' => $this->part_type,
            'brand' => $brand,
            'variant_product' => (bool) $this->variant_product,
            'wholesale_product' => (bool) $this->wholesale_product,
            'digital' => (bool) $this->digital,
            'in_stock' => $totalQty > 0,
            'total_qty' => $totalQty,
            'min_qty' => $minQty,
            'rating' => round((float) ($this->rating ?? 0), 1),
            'num_of_sale' => (int) ($this->num_of_sale ?? 0),
            'discount_pct' => $discountPct,
            'price' => round($discountedPriceNum, 2),
            'price_formatted' => home_discounted_base_price($this->resource),
            'old_price' => round($basePriceNum, 2),
            'old_price_formatted' => home_base_price($this->resource),
            'has_discount' => $basePriceNum > $discountedPriceNum,
            'lowest_wholesale_tier' => $lowestTier,
            'featured' => (bool) $this->featured,
            'todays_deal' => (bool) $this->todays_deal,
        ];
    }
}
