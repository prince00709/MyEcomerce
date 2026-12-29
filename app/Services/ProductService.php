<?php

namespace App\Services;

use AizPackages\CombinationGenerate\Services\CombinationService;
use App\Models\Cart;
use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\SellerCategory;
use App\Models\Shop;
use App\Models\User;
use App\Models\Wishlist;
use App\Utility\ProductUtility;
use Combinations;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ProductService
{
    public function store(array $data)
    {
        $collection = collect($data);

        $approved = 1;
        if (auth()->user()->user_type == 'seller') {
            $user_id = auth()->user()->id;
            if (get_setting('product_approve_by_admin') == 1) {
                $approved = 0;
            }
        } else {
            $user_id = User::where('user_type', 'admin')->first()->id;
        }
        $tags = array();
        if (!empty($collection['tags'][0])) {
            $decodedTags = json_decode($collection['tags'][0]);
            if (is_array($decodedTags) || is_object($decodedTags)) {
                foreach ($decodedTags as $key => $tag) {
                    if (isset($tag->value)) {
                        array_push($tags, $tag->value);
                    }
                }
            }
        }
        $collection['tags'] = implode(',', $tags);
        $discount_start_date = null;
        $discount_end_date   = null;
        if (!empty($collection['date_range'])) {
            $date_var               = explode(" to ", $collection['date_range']);
            $discount_start_date = strtotime($date_var[0]);
            $discount_end_date   = strtotime($date_var[1]);
        }
        unset($collection['date_range']);
        
        if ($collection['meta_title'] == null) {
            $collection['meta_title'] = $collection['name'];
        }
        if ($collection['meta_description'] == null) {
            $collection['meta_description'] = strip_tags($collection['description'] ?? '');
        }

        if ($collection['meta_img'] == null) {
            $collection['meta_img'] = $collection['thumbnail_img'] ?? null;
        }


        $shipping_cost = 0;
        if (isset($collection['shipping_type'])) {
            if ($collection['shipping_type'] == 'free') {
                $shipping_cost = 0;
            } elseif ($collection['shipping_type'] == 'flat_rate') {
                $shipping_cost = $collection['flat_shipping_cost'];
            }
        }
        unset($collection['flat_shipping_cost']);

        $slug = Str::slug($collection['name']);
        $same_slug_count = Product::where('slug', 'LIKE', $slug . '%')->count();
        $slug_suffix = $same_slug_count ? '-' . $same_slug_count + 1 : '';
        $slug .= $slug_suffix;

        $colors = json_encode(array());
        if (
            isset($collection['colors_active']) &&
            $collection['colors_active'] &&
            $collection['colors'] &&
            count($collection['colors']) > 0
        ) {
            $colors = json_encode($collection['colors']);
        }

        $options = ProductUtility::get_attribute_options($collection);

        $combinations = (new CombinationService())->generate_combination($options);
        
        if (count($combinations) > 0) {
            foreach ($combinations as $key => $combination) {
                $str = ProductUtility::get_combination_string($combination, $collection);

                unset($collection['price_' . str_replace('.', '_', $str)]);
                unset($collection['sku_' . str_replace('.', '_', $str)]);
                unset($collection['qty_' . str_replace('.', '_', $str)]);
                unset($collection['img_' . str_replace('.', '_', $str)]);
            }
        }

        unset($collection['colors_active']);

        $choice_options = array();
        if (isset($collection['choice_no']) && $collection['choice_no']) {
            $str = '';
            $item = array();
            foreach ($collection['choice_no'] as $key => $no) {
                $str = 'choice_options_' . $no;
                $item['attribute_id'] = $no;
                $attribute_data = array();
                // foreach (json_decode($request[$str][0]) as $key => $eachValue) {
                foreach ($collection[$str] as $key => $eachValue) {
                    // array_push($data, $eachValue->value);
                    array_push($attribute_data, $eachValue);
                }
                unset($collection[$str]);

                $item['values'] = $attribute_data;
                array_push($choice_options, $item);
            }
        }

        $choice_options = json_encode($choice_options, JSON_UNESCAPED_UNICODE);

        if (isset($collection['choice_no']) && $collection['choice_no']) {
            $attributes = json_encode($collection['choice_no']);
            unset($collection['choice_no']);
        } else {
            $attributes = json_encode(array());
        }

        $published = 1;
        if ($collection['button'] == 'unpublish' || $collection['button'] == 'draft') {
            $published = 0;
        }
        unset($collection['button']);

        $collection['has_warranty'] = isset($collection['has_warranty']) ? 1 : 0;

        if (isset($collection['warranty_note_id']) && $collection['warranty_note_id'] === '') {
            $collection['warranty_note_id'] = null;
        }
        if (isset($collection['warranty_id']) && $collection['warranty_id'] === '') {
            $collection['warranty_id'] = null;
        }

        foreach ([
            'category_ids', 'tab', 'fitments', '_method', 'id',
            'frequently_bought_selection_type', 'fq_bought_product_ids', 'fq_bought_product_category_id',
        ] as $transientKey) {
            unset($collection[$transientKey]);
        }

        $data = $collection->merge(compact(
            'user_id',
            'approved',
            'discount_start_date',
            'discount_end_date',
            'shipping_cost',
            'slug',
            'colors',
            'choice_options',
            'attributes',
            'published',
        ))->toArray();

        return Product::create($data);
    }

    public function update(array $data, Product $product)
    {
        $collection = collect($data);

        $slug = Str::slug($collection['name']);
        $slug = $collection['slug'] ? Str::slug($collection['slug']) : Str::slug($collection['name']);
        $same_slug_count = Product::where('slug', 'LIKE', $slug . '%')->count();
        $slug_suffix = $same_slug_count > 1 ? '-' . $same_slug_count + 1 : '';
        $slug .= $slug_suffix;

        if(addon_is_activated('refund_request') && !isset($collection['refundable'])){
            $collection['refundable'] = 0;
        }

        if(!isset($collection['is_quantity_multiplied'])){
            $collection['is_quantity_multiplied'] = 0;
        }

        if(!isset($collection['cash_on_delivery'])){
            $collection['cash_on_delivery'] = 0;
        }
        if(!isset($collection['featured'])){
            $collection['featured'] = 0;
        }
        if(!isset($collection['todays_deal'])){
            $collection['todays_deal'] = 0;
        }


        $tags = array();
        if (!empty($collection['tags'][0])) {
            $decodedTags = json_decode($collection['tags'][0]);
            if (is_array($decodedTags) || is_object($decodedTags)) {
                foreach ($decodedTags as $key => $tag) {
                    if (isset($tag->value)) {
                        array_push($tags, $tag->value);
                    }
                }
            }
        }
        $collection['tags'] = implode(',', $tags);
        $discount_start_date = null;
        $discount_end_date   = null;
        if (!empty($collection['date_range'])) {
            $date_var               = explode(" to ", $collection['date_range']);
            $discount_start_date = strtotime($date_var[0]);
            $discount_end_date   = strtotime($date_var[1]);
        }
        unset($collection['date_range']);
        
        if ($collection['meta_title'] == null) {
            $collection['meta_title'] = $collection['name'];
        }
        if ($collection['meta_description'] == null) {
            $collection['meta_description'] = strip_tags($collection['description'] ?? '');
        }

        if ($collection['meta_img'] == null) {
            $collection['meta_img'] = $collection['thumbnail_img'] ?? null;
        }

        if ($collection['lang'] != \default_language()) {
            unset($collection['name']);
            unset($collection['unit']);
            unset($collection['description']);
        }
        unset($collection['lang']);

        
        $shipping_cost = 0;
        if (isset($collection['shipping_type'])) {
            if ($collection['shipping_type'] == 'free') {
                $shipping_cost = 0;
            } elseif ($collection['shipping_type'] == 'flat_rate') {
                $shipping_cost = $collection['flat_shipping_cost'];
            }
        }
        unset($collection['flat_shipping_cost']);

        $colors = json_encode(array());
        if (
            isset($collection['colors_active']) && 
            $collection['colors_active'] &&
            $collection['colors'] &&
            count($collection['colors']) > 0
        ) {
            $colors = json_encode($collection['colors']);
        }

        $options = ProductUtility::get_attribute_options($collection);

        $combinations = (new CombinationService())->generate_combination($options);
        if (count($combinations) > 0) {
            foreach ($combinations as $key => $combination) {
                $str = ProductUtility::get_combination_string($combination, $collection);

                unset($collection['price_' . str_replace('.', '_', $str)]);
                unset($collection['sku_' . str_replace('.', '_', $str)]);
                unset($collection['qty_' . str_replace('.', '_', $str)]);
                unset($collection['img_' . str_replace('.', '_', $str)]);
            }
        }

        unset($collection['colors_active']);

        $choice_options = array();
        if (isset($collection['choice_no']) && $collection['choice_no']) {
            $str = '';
            $item = array();
            foreach ($collection['choice_no'] as $key => $no) {
                $str = 'choice_options_' . $no;
                $item['attribute_id'] = $no;
                $attribute_data = array();
                // foreach (json_decode($request[$str][0]) as $key => $eachValue) {
                foreach ($collection[$str] as $key => $eachValue) {
                    // array_push($data, $eachValue->value);
                    array_push($attribute_data, $eachValue);
                }
                unset($collection[$str]);

                $item['values'] = $attribute_data;
                array_push($choice_options, $item);
            }
        }

        $choice_options = json_encode($choice_options, JSON_UNESCAPED_UNICODE);

        if (isset($collection['choice_no']) && $collection['choice_no']) {
            $attributes = json_encode($collection['choice_no']);
            unset($collection['choice_no']);
        } else {
            $attributes = json_encode(array());
        }

        $collection['has_warranty'] = isset($collection['has_warranty']) ? 1 : 0;

        if (array_key_exists('warranty_note_id', $collection->toArray()) && ($collection['warranty_note_id'] === '' || $collection['warranty_note_id'] === null)) {
            $collection['warranty_note_id'] = null;
        }
        if (isset($collection['warranty_id']) && $collection['warranty_id'] === '') {
            $collection['warranty_id'] = null;
        }
        
        unset($collection['button']);
        // Request-only keys that are not product columns
        foreach ([
            'category_ids', 'tab', 'fitments', '_method', 'id',
            'frequently_bought_selection_type', 'fq_bought_product_ids', 'fq_bought_product_category_id',
            'sku', 'choice', 'choice_options_0',
        ] as $transientKey) {
            unset($collection[$transientKey]);
        }
        
        $data = $collection->merge(compact(
            'discount_start_date',
            'discount_end_date',
            'shipping_cost',
            'slug',
            'colors',
            'choice_options',
            'attributes',
        ))->toArray();
        
        $product->update($data);

        return $product;
    }
    
    public function product_duplicate_store($product)
    {
        $product_new = $product->replicate();
        $product_new->slug = $product_new->slug . '-' . Str::random(5);
        $product_new->approved = (get_setting('product_approve_by_admin') == 1 && $product->added_by != 'admin') ? 0 : 1;
        $product_new->save();

        return $product_new;
    }

    public function destroy($id)
    {
        $product = Product::findOrFail($id);
        $product->product_translations()->delete();
        $product->categories()->detach();
        $product->stocks()->delete();
        $product->taxes()->delete();
        $product->wishlists()->delete();
        $product->carts()->delete();
        $product->frequently_bought_products()->delete();
        $product->last_viewed_products()->delete();
        $product->flash_deal_products()->delete();
        deleteProductReview($product);
        Product::destroy($id);
    }

    public function product_search(array $data)
    {   
        $collection     = collect($data);
        $auth_user      = auth()->user();
        $productType    = $collection['product_type'];
        $products       = Product::query();
    
        if($collection['category'] != null ) {
            $category = Category::with('childrenCategories')->find($collection['category']);
            $products = $category->products();
        }
        
        $products = in_array($auth_user->user_type, ['admin', 'staff']) ? $products->where('products.added_by', 'admin') : $products->where('products.user_id', $auth_user->id);
        $products->where('published', '1')->where('auction_product', 0)->where('approved', '1');

        if($productType == 'physical'){
            $products->where('digital', 0)->where('wholesale_product', 0);
        }
        elseif($productType == 'digital'){
            $products->where('digital', 1);
        }
        elseif($productType == 'wholesale'){
            $products->where('wholesale_product', 1);
        }

        if($collection['product_id'] != null){
            $products->where('id', '!=' , $collection['product_id']);
        }
        
        if ($collection['search_key'] != null) {
            $products->where('name','like', '%' . $collection['search_key'] . '%');
        }    

        return $products->limit(20)->get();
    }

    public function setCategoryWiseDiscount(array $data)
    {
        try {
            $auth_user = auth()->user();

            $parseTimestamp = static function ($value): ?int {
                if ($value === null || $value === '') {
                    return null;
                }
                if (is_numeric($value)) {
                    $ts = (int) $value;
                    return $ts > 0 ? $ts : null;
                }
                $ts = strtotime((string) $value);
                return $ts !== false ? $ts : null;
            };

            $discount_start_date = $parseTimestamp($data['discount_start_date'] ?? $data['start_date'] ?? null);
            $discount_end_date = $parseTimestamp($data['discount_end_date'] ?? $data['end_date'] ?? null);

            if ($discount_start_date === null && $discount_end_date === null && !empty($data['date_range'])) {
                $date_var = explode(' to ', (string) $data['date_range']);
                $discount_start_date = $parseTimestamp($date_var[0] ?? null);
                $discount_end_date = $parseTimestamp($date_var[1] ?? null);
            }

            $wholesale_start_date = $parseTimestamp($data['wholesale_discount_start_date'] ?? $data['wholesale_start_date'] ?? null);
            $wholesale_end_date = $parseTimestamp($data['wholesale_discount_end_date'] ?? $data['wholesale_end_date'] ?? null);

            $retailDiscount = max(0.0, (float) ($data['discount'] ?? 0));
            $retailType = (($data['discount_type'] ?? 'percent') === 'amount') ? 'amount' : 'percent';
            if ($retailType === 'percent') {
                $retailDiscount = min(100.0, $retailDiscount);
            }

            $hasWholesaleInput = array_key_exists('wholesale_discount', $data);
            $wholesaleDiscount = max(0.0, (float) ($data['wholesale_discount'] ?? 0));
            $wholesaleType = (($data['wholesale_discount_type'] ?? 'percent') === 'amount') ? 'amount' : 'percent';
            if ($wholesaleType === 'percent') {
                $wholesaleDiscount = min(100.0, $wholesaleDiscount);
            }

            $applyToSeller = isset($data['apply_to_seller_products'])
                ? (bool) $data['apply_to_seller_products']
                : !empty($data['seller_product_discount']);

            $category = Category::find($data['category_id']);
            if (!$category) {
                return 0;
            }

            if ($auth_user && in_array($auth_user->user_type, ['admin', 'staff'], true)) {
                $payload = [
                    'discount' => $retailDiscount,
                    'discount_type' => $retailType,
                    'discount_start_date' => $retailDiscount > 0 ? $discount_start_date : null,
                    'discount_end_date' => $retailDiscount > 0 ? $discount_end_date : null,
                    'apply_to_seller_products' => $applyToSeller ? 1 : 0,
                ];

                if (array_key_exists('apply_to_subcategories', $data)) {
                    $payload['apply_to_subcategories'] = !empty($data['apply_to_subcategories']) ? 1 : 0;
                }

                if ($hasWholesaleInput) {
                    $payload['wholesale_discount'] = $wholesaleDiscount;
                    $payload['wholesale_discount_type'] = $wholesaleType;
                    $payload['wholesale_discount_start_date'] = $wholesaleDiscount > 0 ? $wholesale_start_date : null;
                    $payload['wholesale_discount_end_date'] = $wholesaleDiscount > 0 ? $wholesale_end_date : null;
                }

                // Non-destructive: save only on `categories` (never overwrite `products.discount`).
                $category->update($payload);
            } elseif ($auth_user && $auth_user->user_type === 'seller') {
                $sellerCat = SellerCategory::firstOrNew([
                    'seller_id' => $auth_user->id,
                    'category_id' => $category->id,
                ]);
                $sellerCat->discount = $retailDiscount;
                $sellerCat->discount_type = $retailType;
                $sellerCat->discount_start_date = $retailDiscount > 0 ? $discount_start_date : null;
                $sellerCat->discount_end_date = $retailDiscount > 0 ? $discount_end_date : null;
                if ($hasWholesaleInput) {
                    $sellerCat->wholesale_discount = $wholesaleDiscount;
                    $sellerCat->wholesale_discount_type = $wholesaleType;
                    $sellerCat->wholesale_discount_start_date = $wholesaleDiscount > 0 ? $wholesale_start_date : null;
                    $sellerCat->wholesale_discount_end_date = $wholesaleDiscount > 0 ? $wholesale_end_date : null;
                }
                $sellerCat->save();
            }

            PricingService::flush();

            return 1;
        } catch (\Exception $e) {
            Log::error('Discount update failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
                'user_id' => auth()->id(),
                'input_data' => $data,
            ]);

            return 0;
        }
    }

}