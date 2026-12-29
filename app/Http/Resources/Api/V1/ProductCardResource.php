<?php

namespace App\Http\Resources\Api\V1;

use App\Services\ModuleManager;
use App\Services\PricingService;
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

        $minQty = max(1, (int) ($this->min_qty ?: 1));
        $pricing = PricingService::resolve($this->resource, $firstStock, 1, $request->user());

        $basePriceNum = $pricing['retail_base_price'];
        $discountedPriceNum = $pricing['unit_price'];

        $lowestTier = null;
        if (
            $this->wholesale_product
            && ModuleManager::isEnabled('wholesale')
            && $firstStock
            && $firstStock->relationLoaded('wholesalePrices')
            && $firstStock->wholesalePrices->isNotEmpty()
        ) {
            $tier = $firstStock->wholesalePrices->sortBy('price')->first();
            if ($tier) {
                $lowestTier = [
                    'min_qty' => (int) $tier->min_qty,
                    'max_qty' => ($tier->max_qty !== null && (int) $tier->max_qty > 0) ? (int) $tier->max_qty : null,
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
            'in_stock' => $totalQty > 0 || !($this->stock_tracking ?? true),
            'total_qty' => $totalQty,
            'min_qty' => $minQty,
            'rating' => round((float) ($this->rating ?? 0), 1),
            'num_of_sale' => (int) ($this->num_of_sale ?? 0),
            'discount_pct' => $pricing['discount_pct'],
            'discount_source' => $pricing['discount_source'],
            'price' => $discountedPriceNum,
            'price_formatted' => single_price($discountedPriceNum),
            'old_price' => $basePriceNum,
            'old_price_formatted' => single_price($basePriceNum),
            'has_discount' => $pricing['has_discount'],
            'lowest_wholesale_tier' => $lowestTier,
            'featured' => (bool) $this->featured,
            'todays_deal' => (bool) $this->todays_deal,
        ];
    }
}
