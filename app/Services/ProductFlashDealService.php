<?php

namespace App\Services;

use App\Models\FlashDeal;
use App\Models\FlashDealProduct;
use App\Models\Product;

class ProductFlashDealService
{
    public function store(array $data, Product $product)
    {
        $collection = collect($data);

        if ($collection['flash_deal_id']) {
            $flash_deal_product = FlashDealProduct::firstOrNew([
                'flash_deal_id' => $collection['flash_deal_id'],
                'product_id' => $product->id,
            ]);
            $flash_deal_product->flash_deal_id = $collection['flash_deal_id'];
            $flash_deal_product->product_id = $product->id;
            if (isset($collection['flash_discount'])) {
                $flash_deal_product->discount = (float) $collection['flash_discount'];
            }
            if (!empty($collection['flash_discount_type'])) {
                $flash_deal_product->discount_type = (string) $collection['flash_discount_type'];
            }
            $flash_deal_product->save();
            PricingService::flush();
        }

    }

}
