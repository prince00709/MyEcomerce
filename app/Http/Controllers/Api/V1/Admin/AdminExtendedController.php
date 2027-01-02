<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\Addon;
use App\Models\Attribute;
use App\Models\AttributeValue;
use App\Models\Blog;
use App\Models\BlogCategory;
use App\Models\BusinessSetting;
use App\Models\Carrier;
use App\Models\CarrierRange;
use App\Models\CarrierRangePrice;
use App\Models\City;
use App\Models\Color;
use App\Models\Conversation;
use App\Models\Country;
use App\Models\Coupon;
use App\Models\Currency;
use App\Models\FlashDeal;
use App\Models\FlashDealProduct;
use App\Models\FrequentlyBoughtProduct;
use App\Models\HomepageSection;
use App\Models\Language;
use App\Models\Message;
use App\Models\Note;
use App\Models\Page;
use App\Models\PaymentMethod;
use App\Models\PickupPoint;
use App\Models\Product;
use App\Models\ProductQuery;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\ProductTranslation;
use App\Models\ProductVehicleFitment;
use App\Models\Review;
use App\Models\RfqRequest;
use App\Models\SellerWithdrawRequest;
use App\Models\Shop;
use App\Models\State;
use App\Models\Subscriber;
use App\Models\Tax;
use App\Models\Ticket;
use App\Models\TicketReply;
use App\Models\Upload;
use App\Models\User;
use App\Models\Zone;
use App\Services\HomepageService;
use App\Services\Localization;
use App\Services\ProductCoreService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class AdminExtendedController extends Controller
{
    use ApiResponseTrait;
    use ChecksAdminPermissions;

    protected function clearCommerceSettingsCache(): void
    {
        Cache::forget('business_settings');
        Cache::forget('addons');
        Cache::forget('api_v1_bootstrap_currencies_v2');
        Cache::forget('api_v1_bootstrap_languages');
        HomepageService::clearCache();
    }

    /* =====================================================================
     * PRODUCT DETAIL, FULL EDIT & COMPATIBILITY TOGGLE
     * ===================================================================== */

    public function showProduct(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products', 'manage_wholesale_products'])) {
            return $denied;
        }

        $relations = [
            'stocks',
            'product_translations',
            'categories',
            'taxes',
            'flash_deal_products',
            'vehicle_fitments',
            'frequently_bought_products.frequently_bought_product',
            'main_category.category_translations',
            'brand.brand_translations',
            'user',
        ];
        if (Schema::hasTable('wholesale_prices')) {
            $relations[] = 'stocks.wholesalePrices';
        }
        $p = Product::with($relations)->findOrFail($id);

        $resolveUploads = function (?string $csv) {
            if (!$csv) {
                return [];
            }
            $ids = array_values(array_filter(array_map('intval', explode(',', $csv))));
            if (empty($ids)) {
                return [];
            }
            $uploads = Upload::whereIn('id', $ids)->get()->keyBy('id');
            return collect($ids)->map(function ($uid) use ($uploads) {
                $u = $uploads->get($uid);
                return [
                    'id' => $uid,
                    'url' => uploaded_asset($uid),
                    'file_original_name' => $u?->file_original_name ?? ('File #' . $uid),
                    'extension' => $u?->extension ?? '',
                    'type' => $u?->type ?? 'image',
                ];
            })->values()->all();
        };

        $videoLinks = [];
        $rawVideoLink = $p->video_link;
        if (is_array($rawVideoLink)) {
            $videoLinks = array_values(array_filter(array_map('trim', $rawVideoLink)));
        } elseif (is_string($rawVideoLink) && trim($rawVideoLink) !== '') {
            $decoded = json_decode($rawVideoLink, true);
            if (is_array($decoded)) {
                $videoLinks = array_values(array_filter($decoded));
            } else {
                $videoLinks = [trim($rawVideoLink)];
            }
        }

        $flashDealProd = $p->flash_deal_products->first();
        $fqBought = $p->frequently_bought_products;
        $fqCategoryRow = $fqBought->firstWhere('category_id', '!=', null);
        $fqProductRows = $fqBought->whereNotNull('frequently_bought_product_id')->values();
        $fqType = $p->frequently_bought_selection_type ?: ($fqCategoryRow ? 'category' : 'product');

        $colors = json_decode($p->colors ?: '[]', true) ?: [];
        $choiceAttrs = json_decode($p->attributes ?: '[]', true) ?: [];
        $choiceOpts = json_decode($p->choice_options ?: '[]', true) ?: [];

        $mapWholesale = fn ($s) => ($s->relationLoaded('wholesalePrices') ? $s->wholesalePrices : collect())
            ->sortBy('min_qty')
            ->map(fn ($w) => [
                'id' => $w->id,
                'min_qty' => (int) $w->min_qty,
                'max_qty' => $w->max_qty !== null ? (int) $w->max_qty : null,
                'price' => (float) $w->price,
            ])->values()->all();

        $hasVariants = $p->stocks->count() > 1 || ($p->stocks->count() === 1 && $p->stocks->first()->variant !== '');
        $variants = $hasVariants
            ? $p->stocks->map(fn ($s) => [
                'id' => $s->id,
                'variant' => $s->variant,
                'price' => (float) $s->price,
                'sku' => $s->sku ?? '',
                'qty' => (int) $s->qty,
                'image' => $s->image ? (string) $s->image : '',
                'image_url' => $s->image ? uploaded_asset($s->image) : null,
                'wholesale_prices' => $mapWholesale($s),
            ])->values()->all()
            : [];
        $primaryStock = $p->stocks->first();
        $topWholesalePrices = $primaryStock ? $mapWholesale($primaryStock) : [];

        $refundNote = (!empty($p->refund_note_id) && Schema::hasTable('notes'))
            ? Note::find($p->refund_note_id)?->getTranslation('description')
            : null;
        $warrantyNote = (!empty($p->warranty_note_id) && Schema::hasTable('notes'))
            ? Note::find($p->warranty_note_id)?->getTranslation('description')
            : null;

        return $this->successResponse([
            'id' => $p->id,
            'name' => $p->getTranslation('name'),
            'slug' => $p->slug,
            'category_id' => $p->category_id,
            'category_ids' => $p->categories->pluck('id')->values()->all() ?: ($p->category_id ? [$p->category_id] : []),
            'category_name' => $p->main_category?->getTranslation('name'),
            'brand_id' => $p->brand_id,
            'brand_name' => $p->brand?->getTranslation('name'),
            'unit' => $p->getTranslation('unit') ?: ($p->unit ?: 'pc'),
            'weight' => (float) ($p->weight ?? 0),
            'min_qty' => (int) ($p->min_qty ?: 1),
            'tags' => $p->tags ? array_values(array_filter(array_map('trim', explode(',', $p->tags)))) : [],
            'barcode' => $p->barcode ?? '',
            'description' => $p->getTranslation('description') ?? '',
            'refundable' => (bool) ($p->refundable ?? false),
            'refund_note_id' => $p->refund_note_id ?? null,
            'refund_note_text' => $refundNote,
            'added_by' => $p->added_by,
            'seller_name' => $p->user?->name ?? 'Admin',

            // Status & Flash Deal & Taxes
            'published' => (bool) $p->published,
            'approved' => (bool) $p->approved,
            'featured' => (bool) $p->featured,
            'todays_deal' => (bool) $p->todays_deal,
            'flash_deal_id' => $flashDealProd?->flash_deal_id ?? null,
            'flash_discount' => $flashDealProd ? (float) ($flashDealProd->discount ?? 0) : 0,
            'flash_discount_type' => $flashDealProd ? ($flashDealProd->discount_type ?: 'percent') : '',
            'tax_exempt' => (bool) ($p->tax_exempt ?? false),
            'taxes' => $p->taxes->map(fn ($t) => [
                'tax_id' => (int) $t->tax_id,
                'tax' => (float) $t->tax,
                'tax_type' => $t->tax_type ?: 'amount',
            ])->values()->all(),

            // Files & Media
            'photos' => $p->photos ?? '',
            'photos_files' => $resolveUploads($p->photos),
            'thumbnail_img' => $p->thumbnail_img ? (string) $p->thumbnail_img : '',
            'thumbnail_files' => $resolveUploads($p->thumbnail_img ? (string) $p->thumbnail_img : null),
            'thumbnail_url' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            'short_video' => $p->short_video ?? '',
            'short_video_files' => $resolveUploads($p->short_video ?? null),
            'short_video_thumbnail' => $p->short_video_thumbnail ?? '',
            'short_video_thumbnail_files' => $resolveUploads($p->short_video_thumbnail ?? null),
            'video_link' => $videoLinks,
            'pdf' => $p->pdf ?? '',
            'pdf_files' => $resolveUploads($p->pdf ?? null),

            // Price & Stock
            'colors_active' => count($colors) > 0,
            'colors' => $colors,
            'choice_attributes' => array_map('intval', $choiceAttrs),
            'choice_options' => $choiceOpts,
            'unit_price' => (float) $p->unit_price,
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'purchase_price' => $p->purchase_price !== null ? (float) $p->purchase_price : null,
            'wholesale_product' => (bool) ($p->wholesale_product ?? false),
            'wholesale_prices' => $topWholesalePrices,
            'stock_tracking' => (bool) ($p->stock_tracking ?? true),
            'digital' => (bool) ($p->digital ?? false),
            'file_name' => $p->file_name ?? '',
            'file_path' => $p->file_path ?? '',
            'archived_at' => $p->archived_at ? optional($p->archived_at)->toIso8601String() : null,
            'primary_stock_id' => $primaryStock?->id,
            'discount_start_date' => $p->discount_start_date ? date('Y-m-d\TH:i', (int) $p->discount_start_date) : '',
            'discount_end_date' => $p->discount_end_date ? date('Y-m-d\TH:i', (int) $p->discount_end_date) : '',
            'discount' => (float) $p->discount,
            'discount_type' => $p->discount_type ?: 'amount',
            'earn_point' => (float) ($p->earn_point ?? 0),
            'current_stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
            'sku' => $p->stocks->first()?->sku ?: ($p->part_number ?? ''),
            'external_link' => $p->external_link ?? '',
            'external_link_btn' => $p->external_link_btn ?? '',
            'variants' => $variants,
            'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 1),
            'stock_visibility_state' => $p->stock_visibility_state ?: 'quantity',
            'num_of_sale' => (int) $p->num_of_sale,

            // SEO
            'meta_title' => $p->meta_title ?? '',
            'meta_description' => $p->meta_description ?? '',
            'meta_img' => $p->meta_img ? (string) $p->meta_img : '',
            'meta_img_files' => $resolveUploads($p->meta_img ? (string) $p->meta_img : null),

            // Shipping
            'cash_on_delivery' => (bool) ($p->cash_on_delivery ?? true),
            'shipping_type' => $p->shipping_type ?: 'free',
            'shipping_cost' => (float) ($p->shipping_cost ?? 0),
            'is_quantity_multiplied' => (bool) ($p->is_quantity_multiplied ?? false),
            'est_shipping_days' => $p->est_shipping_days ? (int) $p->est_shipping_days : null,

            // Spare Parts
            'oem_number' => $p->oem_number ?? '',
            'part_number' => $p->part_number ?? '',
            'part_condition' => $p->part_condition ?: 'new',
            'part_type' => $p->part_type ?: 'oem',
            'warranty_text' => $p->warranty_text ?? '',
            'fitments' => $p->vehicle_fitments->map(fn ($f) => [
                'vehicle_make_id' => $f->vehicle_make_id,
                'vehicle_model_id' => $f->vehicle_model_id,
                'vehicle_year_id' => $f->vehicle_year_id,
                'vehicle_engine_id' => $f->vehicle_engine_id,
            ])->values()->all(),

            // Warranty
            'has_warranty' => (bool) ($p->has_warranty ?? false),
            'warranty_id' => $p->warranty_id ?? null,
            'warranty_note_id' => $p->warranty_note_id ?? null,
            'warranty_note_text' => $warrantyNote,

            // Frequently Bought
            'frequently_bought_selection_type' => $fqType,
            'fq_bought_product_ids' => $fqProductRows->pluck('frequently_bought_product_id')->map(fn ($v) => (int) $v)->values()->all(),
            'fq_bought_products' => $fqProductRows->map(fn ($row) => [
                'id' => (int) $row->frequently_bought_product_id,
                'name' => $row->frequently_bought_product?->getTranslation('name') ?? ('Product #' . $row->frequently_bought_product_id),
                'thumbnail' => $row->frequently_bought_product?->thumbnail_img ? uploaded_asset($row->frequently_bought_product->thumbnail_img) : null,
                'unit_price' => (float) ($row->frequently_bought_product?->unit_price ?? 0),
            ])->values()->all(),
            'fq_bought_product_category_id' => $fqCategoryRow?->category_id ? (int) $fqCategoryRow->category_id : null,
        ]);
    }

    public function updateProduct(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products', 'manage_wholesale_products'])) {
            return $denied;
        }

        $product = Product::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'category_ids' => ['nullable', 'array'],
            'category_ids.*' => ['integer', 'exists:categories,id'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'unit' => ['nullable', 'string', 'max:50'],
            'weight' => ['nullable', 'numeric', 'min:0'],
            'min_qty' => ['nullable', 'integer', 'min:1'],
            'tags' => ['nullable'],
            'barcode' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'refundable' => ['nullable', 'boolean'],
            'refund_note_id' => ['nullable', 'integer'],
            'published' => ['nullable', 'boolean'],
            'approved' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'todays_deal' => ['nullable', 'boolean'],
            'digital' => ['nullable', 'boolean'],
            'file_name' => ['nullable', 'string', 'max:255'],
            'file_path' => ['nullable', 'string', 'max:255'],
            'stock_tracking' => ['nullable', 'boolean'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'wholesale_product' => ['nullable', 'boolean'],
            'wholesale_prices' => ['nullable', 'array'],
            'wholesale_prices.*.min_qty' => ['required_with:wholesale_prices', 'integer', 'min:1'],
            'wholesale_prices.*.max_qty' => ['nullable', 'integer', 'min:1'],
            'wholesale_prices.*.price' => ['required_with:wholesale_prices', 'numeric', 'min:0'],

            'flash_deal_id' => ['nullable', 'integer', 'exists:flash_deals,id'],
            'flash_discount' => ['nullable', 'numeric', 'min:0'],
            'flash_discount_type' => ['nullable', 'in:amount,percent'],

            'tax_exempt' => ['nullable', 'boolean'],
            'taxes' => ['nullable', 'array'],
            'taxes.*.tax_id' => ['required_with:taxes', 'integer'],
            'taxes.*.tax' => ['nullable', 'numeric', 'min:0'],
            'taxes.*.tax_type' => ['nullable', 'in:amount,percent'],

            'photos' => ['nullable', 'string'],
            'thumbnail_img' => ['nullable', 'string'],
            'short_video' => ['nullable', 'string'],
            'short_video_thumbnail' => ['nullable', 'string'],
            'video_link' => ['nullable', 'array'],
            'video_link.*' => ['nullable', 'string', 'max:500'],
            'pdf' => ['nullable', 'string'],

            'colors_active' => ['nullable', 'boolean'],
            'colors' => ['nullable', 'array'],
            'choice_attributes' => ['nullable', 'array'],
            'choice_options' => ['nullable', 'array'],
            'unit_price' => ['required', 'numeric', 'min:0'],
            'discount_start_date' => ['nullable', 'string'],
            'discount_end_date' => ['nullable', 'string'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:amount,percent'],
            'earn_point' => ['nullable', 'numeric', 'min:0'],
            'current_stock' => ['nullable', 'integer', 'min:0'],
            'sku' => ['nullable', 'string', 'max:120'],
            'external_link' => ['nullable', 'string', 'max:500'],
            'external_link_btn' => ['nullable', 'string', 'max:255'],
            'variants' => ['nullable', 'array'],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.variant' => ['required_with:variants', 'string', 'max:255'],
            'variants.*.price' => ['required_with:variants', 'numeric', 'min:0'],
            'variants.*.sku' => ['nullable', 'string', 'max:120'],
            'variants.*.qty' => ['required_with:variants', 'integer', 'min:0'],
            'variants.*.image' => ['nullable', 'string'],
            'variants.*.wholesale_prices' => ['nullable', 'array'],
            'low_stock_quantity' => ['nullable', 'integer', 'min:0'],
            'stock_visibility_state' => ['nullable', 'in:quantity,text,hide'],

            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string'],
            'meta_img' => ['nullable', 'string'],

            'cash_on_delivery' => ['nullable', 'boolean'],
            'shipping_type' => ['nullable', 'in:free,flat_rate'],
            'shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'is_quantity_multiplied' => ['nullable', 'boolean'],
            'est_shipping_days' => ['nullable', 'integer', 'min:1'],

            'oem_number' => ['nullable', 'string', 'max:120'],
            'part_number' => ['nullable', 'string', 'max:120'],
            'part_condition' => ['nullable', 'in:new,used,refurbished'],
            'part_type' => ['nullable', 'string', 'max:40'],
            'warranty_text' => ['nullable', 'string', 'max:255'],
            'fitments' => ['nullable', 'array'],
            'fitments.*.vehicle_make_id' => ['nullable', 'integer'],
            'fitments.*.vehicle_model_id' => ['nullable', 'integer'],
            'fitments.*.vehicle_year_id' => ['nullable', 'integer'],
            'fitments.*.vehicle_engine_id' => ['nullable', 'integer'],

            'has_warranty' => ['nullable', 'boolean'],
            'warranty_id' => ['nullable', 'integer'],
            'warranty_note_id' => ['nullable', 'integer'],

            'frequently_bought_selection_type' => ['nullable', 'in:product,category'],
            'fq_bought_product_ids' => ['nullable', 'array'],
            'fq_bought_product_ids.*' => ['integer'],
            'fq_bought_product_category_id' => ['nullable', 'integer'],
        ]);

        if (($validated['discount_type'] ?? $product->discount_type ?? 'amount') === 'percent' && (float) ($validated['discount'] ?? 0) > 100) {
            return $this->errorResponse(translate('Percentage discount cannot exceed 100%.'), 422);
        }
        $startTs = array_key_exists('discount_start_date', $validated)
            ? (!empty($validated['discount_start_date']) ? (strtotime($validated['discount_start_date']) ?: null) : null)
            : $product->discount_start_date;
        $endTs = array_key_exists('discount_end_date', $validated)
            ? (!empty($validated['discount_end_date']) ? (strtotime($validated['discount_end_date']) ?: null) : null)
            : $product->discount_end_date;
        if ($startTs && $endTs && $endTs < $startTs) {
            return $this->errorResponse(translate('Discount end date must be on or after the start date.'), 422);
        }

        $coreService = app(ProductCoreService::class);
        $variantsProvided = $request->has('variants');
        $wholesalePricesProvided = $request->has('wholesale_prices');

        DB::transaction(function () use ($product, $validated, $request, $coreService, $variantsProvided, $wholesalePricesProvided) {
            $columns = Schema::getColumnListing('products');
            $hasCol = fn (string $col) => in_array($col, $columns, true);

            $product->name = $validated['name'];
            $product->category_id = $validated['category_id'];
            $product->brand_id = $validated['brand_id'] ?? null;
            if (array_key_exists('unit', $validated) && $validated['unit'] !== null) {
                $product->unit = $validated['unit'];
            }
            if ($hasCol('weight') && array_key_exists('weight', $validated)) {
                $product->weight = (float) ($validated['weight'] ?? 0);
            }
            $product->min_qty = $validated['min_qty'] ?? 1;
            if (array_key_exists('tags', $validated)) {
                $tagsVal = $validated['tags'];
                $product->tags = is_array($tagsVal)
                    ? implode(',', array_filter(array_map('trim', $tagsVal)))
                    : (string) ($tagsVal ?? '');
            }
            if ($hasCol('barcode') && array_key_exists('barcode', $validated)) {
                $product->barcode = $validated['barcode'];
            }
            $product->description = \App\Services\CmsHtmlSanitizer::clean($validated['description'] ?? '');
            if ($hasCol('refundable') && array_key_exists('refundable', $validated)) {
                $product->refundable = !empty($validated['refundable']) ? 1 : 0;
            }
            if ($hasCol('refund_note_id') && array_key_exists('refund_note_id', $validated)) {
                $product->refund_note_id = $validated['refund_note_id'];
            }

            // Media
            if (array_key_exists('photos', $validated)) {
                $product->photos = $validated['photos'] ?: null;
            }
            if (array_key_exists('thumbnail_img', $validated)) {
                $thumb = $validated['thumbnail_img'] ?: null;
                if (!$thumb && $product->photos) {
                    $thumb = explode(',', $product->photos)[0] ?? null;
                }
                $product->thumbnail_img = $thumb ? explode(',', (string) $thumb)[0] : null;
            }
            if ($hasCol('short_video') && array_key_exists('short_video', $validated)) {
                $product->short_video = $validated['short_video'] ?: null;
            }
            if ($hasCol('short_video_thumbnail') && array_key_exists('short_video_thumbnail', $validated)) {
                $product->short_video_thumbnail = $validated['short_video_thumbnail'] ?: null;
            }
            if ($hasCol('video_link') && array_key_exists('video_link', $validated)) {
                $links = array_values(array_filter(array_map('trim', $validated['video_link'] ?? [])));
                $product->video_link = count($links) > 0 ? $links : null;
            }
            if ($hasCol('pdf') && array_key_exists('pdf', $validated)) {
                $product->pdf = $validated['pdf'] ?: null;
            }

            // Price, Stock & Variants (preserve existing variant attributes if catalog.attributes is disabled)
            $attributesEnabled = \App\Services\ModuleManager::isEnabled('catalog.attributes');
            if ($attributesEnabled) {
                if (array_key_exists('colors_active', $validated) || array_key_exists('colors', $validated)) {
                    $colorsActive = !empty($validated['colors_active']);
                    $product->colors = json_encode($colorsActive ? array_values($validated['colors'] ?? []) : []);
                }
                if (array_key_exists('choice_attributes', $validated)) {
                    $product->attributes = json_encode(array_map('strval', array_values($validated['choice_attributes'] ?? [])));
                }
                if (array_key_exists('choice_options', $validated)) {
                    $product->choice_options = json_encode(array_values($validated['choice_options'] ?? []));
                }
            }
            $product->unit_price = $validated['unit_price'];
            if ($hasCol('purchase_price') && array_key_exists('purchase_price', $validated)) {
                $product->purchase_price = $validated['purchase_price'] !== null ? (float) $validated['purchase_price'] : null;
            }
            if ($hasCol('wholesale_product') && $request->has('wholesale_product')) {
                $product->wholesale_product = $request->boolean('wholesale_product') ? 1 : 0;
            }
            if ($hasCol('stock_tracking') && array_key_exists('stock_tracking', $validated)) {
                $product->stock_tracking = $validated['stock_tracking'] ? 1 : 0;
            }
            if ($hasCol('digital') && array_key_exists('digital', $validated)) {
                $product->digital = !empty($validated['digital']) ? 1 : 0;
            }
            if ($hasCol('file_name') && array_key_exists('file_name', $validated)) {
                $product->file_name = $validated['file_name'];
            }
            if ($hasCol('file_path') && array_key_exists('file_path', $validated)) {
                $product->file_path = $validated['file_path'];
            }
            if ($hasCol('tax_exempt') && array_key_exists('tax_exempt', $validated)) {
                $product->tax_exempt = !empty($validated['tax_exempt']) ? 1 : 0;
            }
            $product->discount = $validated['discount'] ?? 0;
            $product->discount_type = $validated['discount_type'] ?? 'amount';
            if (array_key_exists('discount_start_date', $validated)) {
                $product->discount_start_date = !empty($validated['discount_start_date']) ? (strtotime($validated['discount_start_date']) ?: null) : null;
            }
            if (array_key_exists('discount_end_date', $validated)) {
                $product->discount_end_date = !empty($validated['discount_end_date']) ? (strtotime($validated['discount_end_date']) ?: null) : null;
            }
            if ($hasCol('earn_point') && array_key_exists('earn_point', $validated)) {
                $product->earn_point = (float) ($validated['earn_point'] ?? 0);
            }
            if ($hasCol('external_link') && array_key_exists('external_link', $validated)) {
                $product->external_link = $validated['external_link'];
            }
            if ($hasCol('external_link_btn') && array_key_exists('external_link_btn', $validated)) {
                $product->external_link_btn = $validated['external_link_btn'];
            }
            if ($hasCol('low_stock_quantity') && array_key_exists('low_stock_quantity', $validated)) {
                $product->low_stock_quantity = (int) ($validated['low_stock_quantity'] ?? 1);
            }
            if ($hasCol('stock_visibility_state') && array_key_exists('stock_visibility_state', $validated)) {
                $product->stock_visibility_state = $validated['stock_visibility_state'] ?? 'quantity';
            }

            // SEO
            if (array_key_exists('meta_title', $validated)) {
                $product->meta_title = !empty($validated['meta_title']) ? $validated['meta_title'] : $validated['name'];
            }
            if (array_key_exists('meta_description', $validated)) {
                $product->meta_description = !empty($validated['meta_description'])
                    ? $validated['meta_description']
                    : strip_tags($validated['description'] ?? '');
            }
            if (array_key_exists('meta_img', $validated)) {
                $product->meta_img = !empty($validated['meta_img']) ? $validated['meta_img'] : $product->thumbnail_img;
            }

            // Shipping
            if ($hasCol('cash_on_delivery') && array_key_exists('cash_on_delivery', $validated)) {
                $product->cash_on_delivery = !empty($validated['cash_on_delivery']) ? 1 : 0;
            }
            if ($hasCol('shipping_type') && array_key_exists('shipping_type', $validated)) {
                $product->shipping_type = $validated['shipping_type'] ?? 'free';
            }
            if ($hasCol('shipping_cost') && array_key_exists('shipping_cost', $validated)) {
                $product->shipping_cost = ($product->shipping_type ?? 'free') === 'flat_rate'
                    ? (float) ($validated['shipping_cost'] ?? 0)
                    : 0;
            }
            if ($hasCol('is_quantity_multiplied') && array_key_exists('is_quantity_multiplied', $validated)) {
                $product->is_quantity_multiplied = !empty($validated['is_quantity_multiplied']) ? 1 : 0;
            }
            if ($hasCol('est_shipping_days') && array_key_exists('est_shipping_days', $validated)) {
                $product->est_shipping_days = $validated['est_shipping_days'];
            }

            // Spare Parts
            if ($hasCol('oem_number')) {
                $product->oem_number = $validated['oem_number'] ?? null;
            }
            if ($hasCol('part_number')) {
                $product->part_number = $validated['part_number'] ?? null;
            }
            if ($hasCol('part_condition') && array_key_exists('part_condition', $validated)) {
                $product->part_condition = $validated['part_condition'] ?? 'new';
            }
            if ($hasCol('part_type')) {
                $product->part_type = $validated['part_type'] ?? 'oem';
            }
            if ($hasCol('warranty_text') && array_key_exists('warranty_text', $validated)) {
                $product->warranty_text = $validated['warranty_text'];
            }

            // Warranty
            if ($hasCol('has_warranty') && array_key_exists('has_warranty', $validated)) {
                $product->has_warranty = !empty($validated['has_warranty']) ? 1 : 0;
            }
            if ($hasCol('warranty_id') && array_key_exists('warranty_id', $validated)) {
                $product->warranty_id = !empty($validated['has_warranty']) ? $validated['warranty_id'] : null;
            }
            if ($hasCol('warranty_note_id') && array_key_exists('warranty_note_id', $validated)) {
                $product->warranty_note_id = !empty($validated['has_warranty']) ? $validated['warranty_note_id'] : null;
            }

            // Frequently Bought
            if ($hasCol('frequently_bought_selection_type') && array_key_exists('frequently_bought_selection_type', $validated)) {
                $product->frequently_bought_selection_type = $validated['frequently_bought_selection_type'] ?? 'product';
            }

            foreach (['published', 'approved', 'featured', 'todays_deal'] as $flag) {
                if ($request->has($flag)) {
                    $product->{$flag} = $request->boolean($flag) ? 1 : 0;
                }
            }
            $product->save();

            // Categories
            $catIds = array_values(array_unique(array_merge([$validated['category_id']], $validated['category_ids'] ?? [])));
            $product->categories()->sync($catIds);

            // Stocks / Variants & Wholesale Tiers (safe in-place upsert preserving stock IDs & wholesale tiers;
            // Correction #12: when catalog.attributes is disabled, never mutate or delete existing variants!)
            $coreService->syncVariantsAndWholesale(
                $product,
                $validated,
                $variantsProvided && $attributesEnabled,
                $wholesalePricesProvided,
                $wholesalePricesProvided ? (array) $request->input('wholesale_prices', []) : null,
                'SG-'
            );

            // Taxes
            if (array_key_exists('taxes', $validated)) {
                $product->taxes()->delete();
                foreach ($validated['taxes'] ?? [] as $t) {
                    ProductTax::create([
                        'product_id' => $product->id,
                        'tax_id' => (int) $t['tax_id'],
                        'tax' => (float) ($t['tax'] ?? 0),
                        'tax_type' => $t['tax_type'] ?? 'amount',
                    ]);
                }
            }

            // Flash Deal (stored on flash_deal_products only; never overwrite products.discount)
            if (array_key_exists('flash_deal_id', $validated)) {
                $product->flash_deal_products()->delete();
                if (!empty($validated['flash_deal_id'])) {
                    FlashDealProduct::updateOrCreate(
                        ['flash_deal_id' => $validated['flash_deal_id'], 'product_id' => $product->id],
                        [
                            'discount' => isset($validated['flash_discount']) ? (float) $validated['flash_discount'] : 0,
                            'discount_type' => !empty($validated['flash_discount_type']) ? (string) $validated['flash_discount_type'] : 'percent',
                        ]
                    );
                }
                \App\Services\PricingService::flush();
            }

            // Vehicle Fitments
            if (Schema::hasTable('product_vehicle_fitments') && array_key_exists('fitments', $validated)) {
                $product->vehicle_fitments()->delete();
                foreach ($validated['fitments'] ?? [] as $fit) {
                    if (empty($fit['vehicle_make_id']) || empty($fit['vehicle_model_id'])) {
                        continue;
                    }
                    ProductVehicleFitment::create([
                        'product_id' => $product->id,
                        'vehicle_make_id' => (int) $fit['vehicle_make_id'],
                        'vehicle_model_id' => (int) $fit['vehicle_model_id'],
                        'vehicle_year_id' => !empty($fit['vehicle_year_id']) ? (int) $fit['vehicle_year_id'] : null,
                        'vehicle_engine_id' => !empty($fit['vehicle_engine_id']) ? (int) $fit['vehicle_engine_id'] : null,
                    ]);
                }
            }

            // Frequently Bought
            if (Schema::hasTable('frequently_bought_products') && array_key_exists('frequently_bought_selection_type', $validated)) {
                $product->frequently_bought_products()->delete();
                $fqType = $validated['frequently_bought_selection_type'] ?? 'product';
                if ($fqType === 'product' && !empty($validated['fq_bought_product_ids'])) {
                    foreach (array_unique($validated['fq_bought_product_ids']) as $fqId) {
                        FrequentlyBoughtProduct::insert([
                            'product_id' => $product->id,
                            'frequently_bought_product_id' => (int) $fqId,
                        ]);
                    }
                } elseif ($fqType === 'category' && !empty($validated['fq_bought_product_category_id'])) {
                    FrequentlyBoughtProduct::insert([
                        'product_id' => $product->id,
                        'category_id' => (int) $validated['fq_bought_product_category_id'],
                    ]);
                }
            }

            $defaultLang = Localization::defaultLanguage();
            ProductTranslation::updateOrCreate(
                ['product_id' => $product->id, 'lang' => $defaultLang],
                ['name' => $product->name, 'unit' => $product->unit, 'description' => $product->description]
            );
        });

        return $this->successResponse($product->fresh(['stocks.wholesalePrices']), translate('Product updated successfully.'));
    }

    public function toggleProductField(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }
        $product = Product::findOrFail($id);
        $allowed = ['published', 'approved', 'featured', 'todays_deal'];

        if ($request->filled('field') && in_array($request->field, $allowed, true)) {
            $field = $request->field;
            $product->{$field} = $request->has('value') ? ($request->boolean('value') ? 1 : 0) : ($product->{$field} ? 0 : 1);
        } else {
            foreach ($allowed as $field) {
                if ($request->has($field)) {
                    $product->{$field} = $request->boolean($field) ? 1 : 0;
                }
            }
        }
        $product->save();

        return $this->successResponse($product, translate('Product status updated.'));
    }

    /* =====================================================================
     * COMPATIBILITY ALIASES FOR EXISTING ADMIN PAGES
     * ===================================================================== */

    public function verifySellerAlias(int $id, Request $request)
    {
        $shop = Shop::findOrFail($id);
        $shop->verification_status = $request->has('verification_status')
            ? ($request->boolean('verification_status') ? 1 : 0)
            : ($shop->verification_status ? 0 : 1);
        $shop->save();

        return $this->successResponse($shop, translate('Seller verification status updated.'));
    }

    public function b2bAccountsList()
    {
        $accounts = User::with('customerGroup')
            ->withCount('orders')
            ->where('account_type', 'business')
            ->latest()
            ->get()
            ->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone,
                'company_name' => $u->company_name,
                'commercial_registration_no' => $u->commercial_registration_no,
                'vat_number' => $u->vat_number,
                'b2b_status' => $u->b2b_status ?: 'pending',
                'customer_group_id' => $u->customer_group_id,
                'customer_group' => $u->customerGroup?->localizedName(),
                'orders_count' => (int) ($u->orders_count ?? 0),
                'banned' => (bool) ($u->banned ?? false),
                'city' => $u->city ?? null,
                'address' => $u->address ?? null,
                'created_at' => optional($u->created_at)->format('d M Y'),
            ])->values();

        return $this->successResponse($accounts);
    }

    public function rfqsList()
    {
        $rfqs = RfqRequest::with(['user', 'items'])
            ->latest()
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'reference_code' => $r->reference_code ?: ('RFQ-' . str_pad((string) $r->id, 5, '0', STR_PAD_LEFT)),
                'company_name' => $r->company_name,
                'contact_name' => $r->contact_name,
                'email' => $r->email,
                'phone' => $r->phone,
                'vat_number' => $r->vat_number,
                'city' => $r->city,
                'notes' => $r->notes,
                'status' => $r->status ?: 'pending',
                'admin_response' => $r->admin_response,
                'quoted_total' => $r->quoted_total !== null ? (float) $r->quoted_total : null,
                'quoted_total_formatted' => $r->quoted_total !== null ? single_price((float) $r->quoted_total) : null,
                'items_count' => $r->items->count(),
                'items' => $r->items->map(fn ($it) => [
                    'id' => $it->id,
                    'product_id' => $it->product_id,
                    'sku' => $it->sku,
                    'oem_number' => $it->oem_number,
                    'part_name' => $it->part_name,
                    'quantity' => (int) $it->quantity,
                    'target_price' => $it->target_price !== null ? (float) $it->target_price : null,
                ])->values(),
                'created_at' => optional($r->created_at)->format('d M Y, h:i A'),
            ])->values();

        return $this->successResponse($rfqs);
    }

    public function homepageSectionsList()
    {
        $sections = HomepageSection::orderBy('sort_order')->orderBy('id')->get();
        $banners = \App\Models\TopBanner::orderBy('sort_order')->orderBy('id')->get();
        $testimonials = \App\Models\Testimonial::orderBy('sort_order')->orderBy('id')->get();
        $partners = \App\Models\Partner::orderBy('sort_order')->orderBy('id')->get();

        return $this->successResponse([
            'sections' => $sections,
            'banners' => $banners,
            'top_banners' => $banners,
            'testimonials' => $testimonials,
            'partners' => $partners,
        ]);
    }

    /* =====================================================================
     * ATTRIBUTES & COLORS
     * ===================================================================== */

    public function attributes(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes', 'view_products', 'edit_products'])) {
            return $denied;
        }
        $attrs = Attribute::with('attribute_values')->orderBy('name')->get()->map(fn ($a) => [
            'id' => $a->id,
            'name' => $a->name,
            'values' => $a->attribute_values->map(fn ($v) => ['id' => $v->id, 'value' => $v->value, 'color_code' => $v->color_code])->values(),
        ])->values();

        $colors = Color::orderBy('name')->get(['id', 'name', 'code']);

        return $this->successResponse([
            'attributes' => $attrs,
            'colors' => $colors,
        ]);
    }

    public function storeAttribute(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes'])) {
            return $denied;
        }
        $validated = $request->validate(['name' => ['required', 'string', 'max:120']]);
        $attr = Attribute::create(['name' => $validated['name']]);
        return $this->successResponse($attr, translate('Attribute created.'), 201);
    }

    public function storeAttributeValue(int $attributeId, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes'])) {
            return $denied;
        }
        Attribute::findOrFail($attributeId);
        $validated = $request->validate([
            'value' => ['required', 'string', 'max:120'],
            'color_code' => ['nullable', 'string', 'max:40'],
        ]);
        $val = AttributeValue::create([
            'attribute_id' => $attributeId,
            'value' => $validated['value'],
            'color_code' => $validated['color_code'] ?? null,
        ]);
        return $this->successResponse($val, translate('Attribute value added.'), 201);
    }

    public function deleteAttribute(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes'])) {
            return $denied;
        }
        $attr = Attribute::findOrFail($id);
        $attr->attribute_values()->delete();
        $attr->delete();
        return $this->successResponse(null, translate('Attribute deleted.'));
    }

    public function storeColor(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes'])) {
            return $denied;
        }
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => ['required', 'string', 'max:20'],
        ]);
        $color = Color::create($validated);
        return $this->successResponse($color, translate('Color added.'), 201);
    }

    public function deleteColor(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_attributes'])) {
            return $denied;
        }
        Color::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Color deleted.'));
    }

    /* =====================================================================
     * REVIEWS MODERATION
     * ===================================================================== */

    public function reviews(Request $request)
    {
        $query = Review::with(['product.product_translations', 'user']);
        if ($request->filled('rating')) {
            $query->where('rating', (int) $request->rating);
        }
        $reviews = $query->latest()->limit(100)->get()->map(fn ($r) => [
            'id' => $r->id,
            'product_name' => $r->product?->getTranslation('name') ?? ('Product #' . $r->product_id),
            'customer_name' => $r->user?->name ?? ($r->custom_reviewer_name ?: 'Customer'),
            'rating' => (int) $r->rating,
            'comment' => $r->comment,
            'status' => (bool) $r->status,
            'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
        ])->values();

        return $this->successResponse($reviews);
    }

    public function toggleReview(int $id)
    {
        $review = Review::findOrFail($id);
        $review->status = $review->status ? 0 : 1;
        $review->save();
        return $this->successResponse(['id' => $review->id, 'status' => (bool) $review->status], translate('Review status updated.'));
    }

    /* =====================================================================
     * SHIPPING (KSA PROVIDERS, STRATEGY, CONFIG, COUNTRIES, CARRIERS, ZONES, PICKUP)
     * ===================================================================== */

    protected function settingOrEnv(string $settingKey, ?string $envKey = null, string $default = ''): string
    {
        $val = BusinessSetting::where('type', $settingKey)->value('value');
        if ($val !== null && $val !== '') {
            return (string) $val;
        }
        if ($envKey !== null) {
            $envVal = env($envKey);
            if ($envVal !== null && $envVal !== '') {
                return (string) $envVal;
            }
        }
        return $default;
    }

    protected function upsertSetting(string $type, string $value): void
    {
        $row = BusinessSetting::where('type', $type)->first();
        if (!$row) {
            $row = new BusinessSetting();
            $row->type = $type;
        }
        $row->value = $value;
        $row->save();
    }

    public function shippingOverview()
    {
        $zones = Zone::with('carrier_range_prices')->orderBy('id', 'asc')->get()->map(function ($z) {
            $price = (float) (optional($z->carrier_range_prices->first())->price ?? 0);
            return [
                'id' => (int) $z->id,
                'name' => $z->name,
                'status' => (int) $z->status,
                'rate' => round($price, 2),
                'rate_formatted' => single_price($price),
            ];
        })->values();

        $countries = Country::orderByRaw("CASE WHEN code = 'BD' THEN 0 WHEN status = 1 THEN 1 ELSE 2 END")
            ->orderByDesc('status')
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'status']);

        $ksaProviders = [
            [
                'key' => 'pathao',
                'name' => 'Pathao Courier (Bangladesh)',
                'abbr' => 'PTH',
                'color' => '#E11D48',
                'badges' => ['Bangladesh', 'Same-Day Dhaka', 'COD'],
                'active' => $this->settingOrEnv('shipping_provider_pathao_active', null, '1') === '1',
                'sandbox' => $this->settingOrEnv('shipping_provider_pathao_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'description' => 'Nationwide Bangladesh courier with automated parcel booking, Dhaka/Chattogram express delivery, and COD collection.',
                'credentials' => [
                    'PATHAO_CLIENT_ID' => $this->settingOrEnv('PATHAO_CLIENT_ID', 'PATHAO_CLIENT_ID', ''),
                    'PATHAO_CLIENT_SECRET' => $this->settingOrEnv('PATHAO_CLIENT_SECRET', 'PATHAO_CLIENT_SECRET', ''),
                ],
            ],
            [
                'key' => 'steadfast',
                'name' => 'Steadfast Courier (Bangladesh)',
                'abbr' => 'STF',
                'color' => '#0D9488',
                'badges' => ['Bangladesh', '64 Districts', 'COD'],
                'active' => $this->settingOrEnv('shipping_provider_steadfast_active', null, '1') === '1',
                'sandbox' => false,
                'supports_sandbox' => false,
                'description' => 'Fast 64-district Bangladesh delivery network with real-time tracking and automated COD reconciliation.',
                'credentials' => [
                    'STEADFAST_API_KEY' => $this->settingOrEnv('STEADFAST_API_KEY', 'STEADFAST_API_KEY', ''),
                    'STEADFAST_SECRET_KEY' => $this->settingOrEnv('STEADFAST_SECRET_KEY', 'STEADFAST_SECRET_KEY', ''),
                ],
            ],
            [
                'key' => 'redx',
                'name' => 'RedX Delivery (Bangladesh)',
                'abbr' => 'RDX',
                'color' => '#DC2626',
                'badges' => ['Bangladesh', 'Express', 'Tracking'],
                'active' => $this->settingOrEnv('shipping_provider_redx_active', null, '0') === '1',
                'sandbox' => false,
                'supports_sandbox' => false,
                'description' => 'Doorstep logistics across Bangladesh with hub pickup and instant tracking updates.',
                'credentials' => [
                    'REDX_API_TOKEN' => $this->settingOrEnv('REDX_API_TOKEN', 'REDX_API_TOKEN', ''),
                ],
            ],
            [
                'key' => 'dhl',
                'name' => 'DHL Express (International)',
                'abbr' => 'DHL',
                'color' => '#D97706',
                'badges' => ['Global', 'Air Express', 'Customs'],
                'active' => $this->settingOrEnv('shipping_provider_dhl_active', null, '1') === '1',
                'sandbox' => $this->settingOrEnv('shipping_provider_dhl_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'description' => 'International cross-border air express shipping for global customers with end-to-end customs clearance.',
                'credentials' => [
                    'DHL_API_KEY' => $this->settingOrEnv('DHL_API_KEY', 'DHL_API_KEY', ''),
                ],
            ],
            [
                'key' => 'local_ksa',
                'name' => 'Standard Express Delivery',
                'abbr' => 'EXP',
                'color' => '#15803D',
                'badges' => ['Local & Global', 'Flat / Zone Rate'],
                'active' => $this->settingOrEnv('shipping_provider_local_ksa_active', null, '1') === '1',
                'sandbox' => false,
                'supports_sandbox' => false,
                'description' => 'Direct in-house or standard courier delivery for Dhaka metro, nationwide Bangladesh, and international orders.',
                'credentials' => [
                    'LOCAL_KSA_DELIVERY_LABEL' => $this->settingOrEnv('LOCAL_KSA_DELIVERY_LABEL', 'LOCAL_KSA_DELIVERY_LABEL', 'Standard Express Delivery'),
                ],
            ],
        ];

        $maskProviderSecrets = static function (array $providers): array {
            $secretFields = [
                'PATHAO_CLIENT_SECRET',
                'STEADFAST_API_KEY',
                'STEADFAST_SECRET_KEY',
                'REDX_API_TOKEN',
                'DHL_API_KEY',
            ];
            foreach ($providers as &$provider) {
                foreach (($provider['credentials'] ?? []) as $field => $val) {
                    if (in_array($field, $secretFields, true) && trim((string) $val) !== '') {
                        $provider['credentials'][$field] = '********';
                    }
                }
            }
            return $providers;
        };
        $ksaProviders = $maskProviderSecrets($ksaProviders);

        $carriers = Carrier::with(['carrier_ranges.carrier_range_prices'])
            ->orderBy('name')
            ->get()
            ->map(function (Carrier $c) {
                $ranges = $c->carrier_ranges->sortBy('delimiter1')->values()->map(function (CarrierRange $r) {
                    $prices = [];
                    foreach ($r->carrier_range_prices as $p) {
                        $prices[(string) $p->zone_id] = round((float) $p->price, 2);
                    }
                    return [
                        'id' => (int) $r->id,
                        'billing_type' => $r->billing_type ?: 'weight_based',
                        'delimiter1' => (float) $r->delimiter1,
                        'delimiter2' => (float) $r->delimiter2,
                        'prices' => $prices,
                    ];
                })->values();

                $logoUrl = null;
                if (!empty($c->logo)) {
                    $logoUrl = is_numeric($c->logo) ? uploaded_asset((int) $c->logo) : (string) $c->logo;
                }

                return [
                    'id' => (int) $c->id,
                    'name' => $c->name,
                    'logo' => $c->logo,
                    'logo_url' => $logoUrl,
                    'transit_time' => $c->transit_time,
                    'free_shipping' => (int) $c->free_shipping,
                    'status' => (int) $c->status,
                    'billing_type' => $ranges->first()['billing_type'] ?? 'weight_based',
                    'ranges' => $ranges,
                ];
            })->values();

        $pickupPoints = PickupPoint::orderBy('name')->get()->map(fn (PickupPoint $p) => [
            'id' => (int) $p->id,
            'name' => $p->name,
            'address' => $p->address,
            'phone' => $p->phone,
            'pick_up_status' => (int) ($p->pick_up_status ?? 1),
            'cash_on_pickup_status' => (int) ($p->cash_on_pickup_status ?? 1),
        ])->values();

        $fieldState = $this->settingOrEnv('checkout_field_state', null, $this->settingOrEnv('has_state', null, '1')) === '1';

        return $this->successResponse([
            'shipping_type' => $this->settingOrEnv('shipping_type', null, 'product_wise_shipping'),
            'flat_rate_shipping_cost' => $this->settingOrEnv('flat_rate_shipping_cost', null, '0'),
            'shipping_cost_admin' => $this->settingOrEnv('shipping_cost_admin', null, '0'),
            'has_state' => $fieldState,
            'checkout_address_fields' => [
                'country' => $this->settingOrEnv('checkout_field_country', null, '1') === '1',
                'state' => $fieldState,
                'city' => $this->settingOrEnv('checkout_field_city', null, '1') === '1',
                'area' => $this->settingOrEnv('checkout_field_area', null, '0') === '1',
                'postal_code' => $this->settingOrEnv('checkout_field_postal_code', null, '1') === '1',
            ],
            'ksa_providers' => $ksaProviders,
            'countries' => $countries,
            'carriers' => $carriers,
            'zones' => $zones,
            'pickup_points' => $pickupPoints,
        ]);
    }

    public function toggleShippingProvider(Request $request)
    {
        $validated = $request->validate([
            'provider' => ['required', 'in:pathao,steadfast,redx,dhl,local_ksa'],
            'active' => ['required', 'boolean'],
        ]);
        $key = 'shipping_provider_' . $validated['provider'] . '_active';
        $this->upsertSetting($key, $validated['active'] ? '1' : '0');
        $this->clearCommerceSettingsCache();

        return $this->successResponse([
            'provider' => $validated['provider'],
            'active' => (bool) $validated['active'],
        ], translate('Shipping provider status updated.'));
    }

    public function saveShippingProviderCredentials(Request $request)
    {
        $validated = $request->validate([
            'provider' => ['required', 'in:pathao,steadfast,redx,dhl,local_ksa'],
            'sandbox' => ['nullable', 'boolean'],
            'credentials' => ['required', 'array'],
        ]);

        $allowedByProvider = [
            'pathao' => ['PATHAO_CLIENT_ID', 'PATHAO_CLIENT_SECRET'],
            'steadfast' => ['STEADFAST_API_KEY', 'STEADFAST_SECRET_KEY'],
            'redx' => ['REDX_API_TOKEN'],
            'dhl' => ['DHL_API_KEY'],
            'local_ksa' => ['LOCAL_KSA_DELIVERY_LABEL'],
        ];

        $secretFields = [
            'PATHAO_CLIENT_SECRET',
            'STEADFAST_API_KEY',
            'STEADFAST_SECRET_KEY',
            'REDX_API_TOKEN',
            'DHL_API_KEY',
        ];

        foreach ($allowedByProvider[$validated['provider']] as $field) {
            if (array_key_exists($field, $validated['credentials'])) {
                $incoming = trim((string) ($validated['credentials'][$field] ?? ''));
                // Preserve existing stored credentials when masked or left blank.
                if (in_array($field, $secretFields, true) && ($incoming === '' || $incoming === '********')) {
                    continue;
                }
                $this->upsertSetting($field, $incoming);
            }
        }

        if (in_array($validated['provider'], ['pathao', 'dhl'], true) && array_key_exists('sandbox', $validated)) {
            $this->upsertSetting('shipping_provider_' . $validated['provider'] . '_sandbox', !empty($validated['sandbox']) ? '1' : '0');
        }

        $this->clearCommerceSettingsCache();

        return $this->successResponse([
            'provider' => $validated['provider'],
        ], translate('Shipping provider credentials saved.'));
    }

    public function updateShippingStrategy(Request $request)
    {
        $validated = $request->validate([
            'shipping_type' => ['required', 'in:product_wise_shipping,flat_rate,seller_wise_shipping,area_wise_shipping,carrier_wise_shipping'],
        ]);
        $this->upsertSetting('shipping_type', $validated['shipping_type']);
        $this->clearCommerceSettingsCache();

        return $this->successResponse($validated, translate('Shipping strategy updated.'));
    }

    public function updateShippingConfig(Request $request)
    {
        $validated = $request->validate([
            'flat_rate_shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'shipping_cost_admin' => ['nullable', 'numeric', 'min:0'],
            'has_state' => ['nullable', 'boolean'],
            'checkout_field_country' => ['nullable', 'boolean'],
            'checkout_field_state' => ['nullable', 'boolean'],
            'checkout_field_city' => ['nullable', 'boolean'],
            'checkout_field_area' => ['nullable', 'boolean'],
            'checkout_field_postal_code' => ['nullable', 'boolean'],
            'checkout_address_fields' => ['nullable', 'array'],
            'checkout_address_fields.country' => ['nullable', 'boolean'],
            'checkout_address_fields.state' => ['nullable', 'boolean'],
            'checkout_address_fields.city' => ['nullable', 'boolean'],
            'checkout_address_fields.area' => ['nullable', 'boolean'],
            'checkout_address_fields.postal_code' => ['nullable', 'boolean'],
        ]);

        if (array_key_exists('flat_rate_shipping_cost', $validated)) {
            $this->upsertSetting('flat_rate_shipping_cost', (string) $validated['flat_rate_shipping_cost']);
        }
        if (array_key_exists('shipping_cost_admin', $validated)) {
            $this->upsertSetting('shipping_cost_admin', (string) $validated['shipping_cost_admin']);
        }

        $fields = $validated['checkout_address_fields'] ?? [];
        $countryVal = array_key_exists('checkout_field_country', $validated)
            ? $validated['checkout_field_country']
            : ($fields['country'] ?? null);
        $stateVal = array_key_exists('checkout_field_state', $validated)
            ? $validated['checkout_field_state']
            : ($fields['state'] ?? (array_key_exists('has_state', $validated) ? $validated['has_state'] : null));
        $cityVal = array_key_exists('checkout_field_city', $validated)
            ? $validated['checkout_field_city']
            : ($fields['city'] ?? null);
        $areaVal = array_key_exists('checkout_field_area', $validated)
            ? $validated['checkout_field_area']
            : ($fields['area'] ?? null);
        $postalVal = array_key_exists('checkout_field_postal_code', $validated)
            ? $validated['checkout_field_postal_code']
            : ($fields['postal_code'] ?? null);

        if ($countryVal !== null) {
            $this->upsertSetting('checkout_field_country', $countryVal ? '1' : '0');
        }
        if ($stateVal !== null) {
            $this->upsertSetting('has_state', $stateVal ? '1' : '0');
            $this->upsertSetting('checkout_field_state', $stateVal ? '1' : '0');
        }
        if ($cityVal !== null) {
            $this->upsertSetting('checkout_field_city', $cityVal ? '1' : '0');
        }
        if ($areaVal !== null) {
            $this->upsertSetting('checkout_field_area', $areaVal ? '1' : '0');
        }
        if ($postalVal !== null) {
            $this->upsertSetting('checkout_field_postal_code', $postalVal ? '1' : '0');
        }

        $this->clearCommerceSettingsCache();

        return $this->successResponse($validated, translate('Shipping configuration saved.'));
    }

    public function toggleZone(int $id)
    {
        $zone = Zone::findOrFail($id);
        $zone->status = $zone->status ? 0 : 1;
        $zone->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse(['id' => $zone->id, 'status' => (int) $zone->status], translate('Zone status updated.'));
    }

    public function toggleCarrier(int $id)
    {
        $carrier = Carrier::findOrFail($id);
        $carrier->status = $carrier->status ? 0 : 1;
        $carrier->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse(['id' => $carrier->id, 'status' => (int) $carrier->status], translate('Carrier status updated.'));
    }

    public function toggleCountry(int $id)
    {
        $country = Country::findOrFail($id);
        $country->status = $country->status ? 0 : 1;
        $country->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($country, translate('Country status updated.'));
    }

    public function storeCountry(Request $request)
    {
        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => ['required', 'string', 'size:2', 'alpha', Rule::unique('countries', 'code')],
            'status' => ['nullable', 'boolean'],
        ]);
        $country = Country::create([
            'name' => trim($validated['name']),
            'code' => strtoupper(trim($validated['code'])),
            'status' => array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1,
        ]);
        $this->clearCommerceSettingsCache();
        return $this->successResponse($country, translate('Country added.'), 201);
    }

    public function updateCountry(Request $request, int $id)
    {
        $country = Country::findOrFail($id);
        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => ['required', 'string', 'size:2', 'alpha', Rule::unique('countries', 'code')->ignore($country->id)],
            'status' => ['nullable', 'boolean'],
        ]);
        $country->name = trim($validated['name']);
        $country->code = strtoupper(trim($validated['code']));
        if (array_key_exists('status', $validated)) {
            $country->status = $validated['status'] ? 1 : 0;
        }
        $country->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($country, translate('Country updated.'));
    }

    public function bulkStatusCountries(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
            'status' => ['required', 'boolean'],
        ]);
        $status = $validated['status'] ? 1 : 0;
        $affected = Country::whereIn('id', $validated['ids'])->update(['status' => $status]);
        $this->clearCommerceSettingsCache();
        return $this->successResponse(
            ['updated' => $affected, 'status' => $status],
            translate($status ? 'Selected countries activated.' : 'Selected countries deactivated.')
        );
    }

    protected function syncCarrierRanges(Carrier $carrier, array $validated): void
    {
        $carrier->carrier_ranges()->delete();
        $carrier->carrier_range_prices()->delete();

        if (!empty($validated['free_shipping'])) {
            return;
        }

        $billingType = $validated['billing_type'] ?? 'weight_based';
        $ranges = $validated['ranges'] ?? [];
        foreach ($ranges as $range) {
            $min = (float) ($range['delimiter1'] ?? 0);
            $max = (float) ($range['delimiter2'] ?? 0);
            if ($max < $min) {
                continue;
            }
            $cr = CarrierRange::create([
                'carrier_id' => $carrier->id,
                'billing_type' => $billingType,
                'delimiter1' => $min,
                'delimiter2' => $max,
            ]);
            foreach (($range['prices'] ?? []) as $zoneId => $price) {
                if ($price === '' || $price === null) {
                    continue;
                }
                CarrierRangePrice::create([
                    'carrier_id' => $carrier->id,
                    'carrier_range_id' => $cr->id,
                    'zone_id' => (int) $zoneId,
                    'price' => max(0, (float) $price),
                ]);
            }
        }
    }

    public function storeCarrier(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'logo' => ['nullable'],
            'transit_time' => ['required', 'string', 'max:120'],
            'free_shipping' => ['nullable', 'boolean'],
            'billing_type' => ['nullable', 'in:weight_based,price_based'],
            'ranges' => ['nullable', 'array'],
            'ranges.*.delimiter1' => ['required_with:ranges', 'numeric', 'min:0'],
            'ranges.*.delimiter2' => ['required_with:ranges', 'numeric', 'min:0'],
            'ranges.*.prices' => ['nullable', 'array'],
        ]);

        $carrier = DB::transaction(function () use ($validated) {
            $carrier = new Carrier();
            $carrier->name = trim($validated['name']);
            if (array_key_exists('logo', $validated) && $validated['logo'] !== '' && $validated['logo'] !== null) {
                $carrier->logo = is_numeric($validated['logo']) ? (int) $validated['logo'] : (string) $validated['logo'];
            }
            $carrier->transit_time = trim($validated['transit_time']);
            $carrier->free_shipping = !empty($validated['free_shipping']) ? 1 : 0;
            $carrier->status = 1;
            $carrier->save();

            $this->syncCarrierRanges($carrier, $validated);
            return $carrier->load('carrier_ranges.carrier_range_prices');
        });

        $this->clearCommerceSettingsCache();
        return $this->successResponse($carrier, translate('Carrier created.'), 201);
    }

    public function updateCarrier(Request $request, int $id)
    {
        $carrier = Carrier::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'logo' => ['nullable'],
            'transit_time' => ['required', 'string', 'max:120'],
            'free_shipping' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'billing_type' => ['nullable', 'in:weight_based,price_based'],
            'ranges' => ['nullable', 'array'],
            'ranges.*.delimiter1' => ['required_with:ranges', 'numeric', 'min:0'],
            'ranges.*.delimiter2' => ['required_with:ranges', 'numeric', 'min:0'],
            'ranges.*.prices' => ['nullable', 'array'],
        ]);

        $carrier = DB::transaction(function () use ($carrier, $validated) {
            $carrier->name = trim($validated['name']);
            if (array_key_exists('logo', $validated)) {
                $carrier->logo = ($validated['logo'] === '' || $validated['logo'] === null)
                    ? null
                    : (is_numeric($validated['logo']) ? (int) $validated['logo'] : (string) $validated['logo']);
            }
            $carrier->transit_time = trim($validated['transit_time']);
            $carrier->free_shipping = !empty($validated['free_shipping']) ? 1 : 0;
            if (array_key_exists('status', $validated)) {
                $carrier->status = $validated['status'] ? 1 : 0;
            }
            $carrier->save();

            if (array_key_exists('ranges', $validated) || !empty($validated['free_shipping'])) {
                $this->syncCarrierRanges($carrier, $validated);
            }
            return $carrier->load('carrier_ranges.carrier_range_prices');
        });

        $this->clearCommerceSettingsCache();
        return $this->successResponse($carrier, translate('Carrier updated.'));
    }

    public function deleteCarrier(int $id)
    {
        $carrier = Carrier::findOrFail($id);
        $carrier->carrier_ranges()->delete();
        $carrier->carrier_range_prices()->delete();
        $carrier->delete();
        $this->clearCommerceSettingsCache();
        return $this->successResponse(null, translate('Carrier deleted.'));
    }

    public function storeZone(Request $request)
    {
        $validated = $request->validate(['name' => ['required', 'string', 'max:191']]);
        $zone = Zone::create(['name' => trim($validated['name']), 'status' => 1]);
        $this->clearCommerceSettingsCache();
        return $this->successResponse($zone, translate('Shipping zone created.'), 201);
    }

    public function updateZone(Request $request, int $id)
    {
        $zone = Zone::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'status' => ['nullable', 'boolean'],
        ]);
        $zone->name = trim($validated['name']);
        if (array_key_exists('status', $validated)) {
            $zone->status = $validated['status'] ? 1 : 0;
        }
        $zone->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($zone, translate('Shipping zone updated.'));
    }

    public function deleteZone(int $id)
    {
        $zone = Zone::findOrFail($id);
        DB::transaction(function () use ($zone) {
            CarrierRangePrice::where('zone_id', $zone->id)->delete();
            Country::where('zone_id', $zone->id)->update(['zone_id' => 0]);
            $zone->delete();
        });
        $this->clearCommerceSettingsCache();
        return $this->successResponse(null, translate('Zone deleted.'));
    }

    public function storePickupPoint(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'address' => ['required', 'string', 'max:500'],
            'phone' => ['required', 'string', 'max:40'],
            'pick_up_status' => ['nullable', 'boolean'],
            'cash_on_pickup_status' => ['nullable', 'boolean'],
        ]);
        $point = new PickupPoint();
        $point->name = trim($validated['name']);
        $point->address = trim($validated['address']);
        $point->phone = trim($validated['phone']);
        $point->pick_up_status = array_key_exists('pick_up_status', $validated) ? ($validated['pick_up_status'] ? 1 : 0) : 1;
        $point->cash_on_pickup_status = array_key_exists('cash_on_pickup_status', $validated) ? ($validated['cash_on_pickup_status'] ? 1 : 0) : 1;
        $point->staff_id = $request->user()->id;
        $point->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($point, translate('Pickup point created.'), 201);
    }

    public function updatePickupPoint(Request $request, int $id)
    {
        $point = PickupPoint::findOrFail($id);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'address' => ['required', 'string', 'max:500'],
            'phone' => ['required', 'string', 'max:40'],
            'pick_up_status' => ['nullable', 'boolean'],
            'cash_on_pickup_status' => ['nullable', 'boolean'],
        ]);
        $point->name = trim($validated['name']);
        $point->address = trim($validated['address']);
        $point->phone = trim($validated['phone']);
        if (array_key_exists('pick_up_status', $validated)) {
            $point->pick_up_status = $validated['pick_up_status'] ? 1 : 0;
        }
        if (array_key_exists('cash_on_pickup_status', $validated)) {
            $point->cash_on_pickup_status = $validated['cash_on_pickup_status'] ? 1 : 0;
        }
        $point->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($point, translate('Pickup point updated.'));
    }

    public function togglePickupPoint(int $id)
    {
        $point = PickupPoint::findOrFail($id);
        $point->pick_up_status = $point->pick_up_status ? 0 : 1;
        $point->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse(
            ['id' => $point->id, 'pick_up_status' => (int) $point->pick_up_status],
            translate('Pickup point status updated.')
        );
    }

    public function deletePickupPoint(int $id)
    {
        PickupPoint::findOrFail($id)->delete();
        $this->clearCommerceSettingsCache();
        return $this->successResponse(null, translate('Pickup point deleted.'));
    }

    /* =====================================================================
     * PAYMENTS, KSA GATEWAYS, MANUAL OFFLINE METHODS, CURRENCIES & TAXES
     * ===================================================================== */

    protected function isPaymentActive(string $settingKey, ?string $pmTableName = null, bool $default = false): bool
    {
        $bs = BusinessSetting::where('type', $settingKey)->value('value');
        if ($bs !== null) {
            return (string) $bs === '1';
        }
        if ($pmTableName && Schema::hasTable('payment_methods')) {
            $pm = PaymentMethod::where('name', $pmTableName)->first();
            if ($pm) {
                return (int) $pm->active === 1;
            }
        }
        return $default;
    }

    public function paymentsOverview()
    {
        $gatewayKeys = [
            'sslcommerz_payment', 'bkash', 'nagad', 'bank_transfer_payment',
            'cash_payment', 'stripe_payment', 'paypal_payment', 'offline_payment',
        ];
        $gateways = BusinessSetting::whereIn('type', $gatewayKeys)->pluck('value', 'type');

        $ksaMethods = [
            [
                'key' => 'sslcommerz',
                'setting_key' => 'sslcommerz_payment',
                'pm_name' => 'sslcommerz',
                'title' => 'SSLCommerz (Bangladesh Cards & MFS)',
                'badges' => ['Bangladesh', 'Visa/MC', 'bKash/Nagad'],
                'color' => '#0F4C81',
                'active' => $this->isPaymentActive('sslcommerz_payment', 'sslcommerz', true),
                'sandbox' => $this->settingOrEnv('sslcommerz_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'sandbox_hint' => 'Use SSLCommerz Sandbox credentials for testing Bangladesh cards & mobile banking.',
                'credentials' => [
                    'SSLCOMMERZ_STORE_ID' => $this->settingOrEnv('SSLCOMMERZ_STORE_ID', 'SSLCOMMERZ_STORE_ID', ''),
                    'SSLCOMMERZ_STORE_PASSWD' => $this->settingOrEnv('SSLCOMMERZ_STORE_PASSWD', 'SSLCOMMERZ_STORE_PASSWD', ''),
                ],
            ],
            [
                'key' => 'bkash',
                'setting_key' => 'bkash',
                'pm_name' => 'bkash',
                'title' => 'bKash Payment (Bangladesh)',
                'badges' => ['Bangladesh', 'MFS', 'Instant'],
                'color' => '#E2136E',
                'active' => $this->isPaymentActive('bkash', 'bkash', true),
                'sandbox' => $this->settingOrEnv('bkash_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'sandbox_hint' => 'Enable Sandbox mode to test bKash tokenized checkout before going live.',
                'credentials' => [
                    'BKASH_APP_KEY' => $this->settingOrEnv('BKASH_APP_KEY', 'BKASH_APP_KEY', ''),
                    'BKASH_APP_SECRET' => $this->settingOrEnv('BKASH_APP_SECRET', 'BKASH_APP_SECRET', ''),
                    'BKASH_USERNAME' => $this->settingOrEnv('BKASH_USERNAME', 'BKASH_CHECKOUT_USER_NAME', ''),
                    'BKASH_PASSWORD' => $this->settingOrEnv('BKASH_PASSWORD', 'BKASH_CHECKOUT_PASSWORD', ''),
                ],
            ],
            [
                'key' => 'nagad',
                'setting_key' => 'nagad',
                'pm_name' => 'nagad',
                'title' => 'Nagad Payment (Bangladesh)',
                'badges' => ['Bangladesh', 'MFS'],
                'color' => '#F7941D',
                'active' => $this->isPaymentActive('nagad', 'nagad', true),
                'sandbox' => $this->settingOrEnv('nagad_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'sandbox_hint' => 'Test Nagad mobile wallet payments in sandbox mode.',
                'credentials' => [
                    'NAGAD_MERCHANT_ID' => $this->settingOrEnv('NAGAD_MERCHANT_ID', 'NAGAD_MERCHANT_ID', ''),
                    'NAGAD_MERCHANT_NUMBER' => $this->settingOrEnv('NAGAD_MERCHANT_NUMBER', 'NAGAD_MERCHANT_NUMBER', ''),
                    'NAGAD_PG_PUBLIC_KEY' => $this->settingOrEnv('NAGAD_PG_PUBLIC_KEY', 'NAGAD_PG_PUBLIC_KEY', ''),
                    'NAGAD_MERCHANT_PRIVATE_KEY' => $this->settingOrEnv('NAGAD_MERCHANT_PRIVATE_KEY', 'NAGAD_MERCHANT_PRIVATE_KEY', ''),
                ],
            ],
            [
                'key' => 'bank_transfer',
                'setting_key' => 'bank_transfer_payment',
                'pm_name' => 'bank_transfer',
                'title' => 'Bank Transfer (BEFTN / SWIFT)',
                'badges' => ['Bangladesh', 'International', 'B2B'],
                'color' => '#1D4ED8',
                'active' => $this->isPaymentActive('bank_transfer_payment', 'bank_transfer', true),
                'sandbox' => false,
                'supports_sandbox' => false,
                'sandbox_hint' => '',
                'credentials' => [
                    'SAUDI_BANK_NAME' => $this->settingOrEnv('SAUDI_BANK_NAME', 'SAUDI_BANK_NAME', 'BRAC Bank — Bangladesh'),
                    'SAUDI_BANK_BENEFICIARY' => $this->settingOrEnv('SAUDI_BANK_BENEFICIARY', 'SAUDI_BANK_BENEFICIARY', 'MarketHub Commerce Ltd.'),
                    'SAUDI_BANK_IBAN' => $this->settingOrEnv('SAUDI_BANK_IBAN', 'SAUDI_BANK_IBAN', 'BRAKBDDH / Routing 060261726'),
                    'SAUDI_BANK_ACCOUNT_NUMBER' => $this->settingOrEnv('SAUDI_BANK_ACCOUNT_NUMBER', 'SAUDI_BANK_ACCOUNT_NUMBER', ''),
                ],
            ],
            [
                'key' => 'cash_payment',
                'setting_key' => 'cash_payment',
                'pm_name' => null,
                'title' => 'Cash on Delivery (COD — Bangladesh)',
                'badges' => ['BDT', 'Pay on Delivery'],
                'color' => '#16A34A',
                'active' => $this->isPaymentActive('cash_payment', null, true),
                'sandbox' => false,
                'supports_sandbox' => false,
                'sandbox_hint' => 'Allows customers in Bangladesh to pay in cash (BDT) upon doorstep delivery.',
                'credentials' => [],
            ],
        ];

        $otherMethods = [
            [
                'key' => 'stripe',
                'setting_key' => 'stripe_payment',
                'pm_name' => 'stripe',
                'abbr' => 'S',
                'title' => 'Stripe (International Cards)',
                'badges' => ['Visa', 'Mastercard', 'Amex'],
                'color' => '#635BFF',
                'active' => $this->isPaymentActive('stripe_payment', 'stripe', false),
                'sandbox' => false,
                'supports_sandbox' => false,
                'credentials' => [
                    'STRIPE_KEY' => $this->settingOrEnv('STRIPE_KEY', 'STRIPE_KEY', ''),
                    'STRIPE_SECRET' => $this->settingOrEnv('STRIPE_SECRET', 'STRIPE_SECRET', ''),
                ],
            ],
            [
                'key' => 'paypal',
                'setting_key' => 'paypal_payment',
                'pm_name' => 'paypal',
                'abbr' => 'PP',
                'title' => 'PayPal Express',
                'badges' => ['PayPal', 'Global'],
                'color' => '#003087',
                'active' => $this->isPaymentActive('paypal_payment', 'paypal', false),
                'sandbox' => $this->settingOrEnv('paypal_sandbox', null, '1') === '1',
                'supports_sandbox' => true,
                'credentials' => [
                    'PAYPAL_CLIENT_ID' => $this->settingOrEnv('PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_ID', ''),
                    'PAYPAL_CLIENT_SECRET' => $this->settingOrEnv('PAYPAL_CLIENT_SECRET', 'PAYPAL_CLIENT_SECRET', ''),
                ],
            ],
            [
                'key' => 'offline_payment',
                'setting_key' => 'offline_payment',
                'pm_name' => null,
                'abbr' => 'OF',
                'title' => 'Custom Offline / Cheque Payments',
                'badges' => ['Manual', 'B2B'],
                'color' => '#334155',
                'active' => $this->isPaymentActive('offline_payment', null, false),
                'sandbox' => false,
                'supports_sandbox' => false,
                'credentials' => [],
            ],
        ];

        $manual = Schema::hasTable('manual_payment_methods')
            ? DB::table('manual_payment_methods')->orderByDesc('id')->get()
            : collect();

        // Never expose stored secrets to the admin frontend; only show masked placeholders.
        $maskSecrets = function (array $methods) {
            $secretFields = ['SSLCOMMERZ_STORE_PASSWD', 'BKASH_APP_SECRET', 'BKASH_PASSWORD', 'NAGAD_MERCHANT_PRIVATE_KEY', 'STRIPE_SECRET', 'PAYPAL_CLIENT_SECRET'];
            foreach ($methods as &$method) {
                foreach (($method['credentials'] ?? []) as $field => $value) {
                    if (in_array($field, $secretFields, true) && trim((string) $value) !== '') {
                        $method['credentials'][$field] = '********';
                    }
                }
                if (isset($method['credentials']['NAGAD_PG_PUBLIC_KEY']) && trim((string) $method['credentials']['NAGAD_PG_PUBLIC_KEY']) !== '') {
                    $method['credentials']['NAGAD_PG_PUBLIC_KEY'] = '********';
                }
            }
            return $methods;
        };
        $gateways = $gateways->all();
        $ksaMethods = $maskSecrets($ksaMethods);
        $otherMethods = $maskSecrets($otherMethods);

        return $this->successResponse([
            'gateways' => $gateways,
            'ksa_methods' => $ksaMethods,
            'other_methods' => $otherMethods,
            'currencies' => Currency::orderByDesc('status')->orderBy('code')->get(),
            'taxes' => Tax::orderBy('name')->get(),
            'manual_payment_methods' => $manual,
        ]);
    }

    public function togglePaymentMethod(Request $request)
    {
        $validated = $request->validate([
            'key' => ['required', 'in:sslcommerz,bkash,nagad,bank_transfer,cash_payment,stripe,paypal,offline_payment'],
            'active' => ['required', 'boolean'],
        ]);

        $map = [
            'sslcommerz' => ['setting' => 'sslcommerz_payment', 'pm' => 'sslcommerz'],
            'bkash' => ['setting' => 'bkash', 'pm' => 'bkash'],
            'nagad' => ['setting' => 'nagad', 'pm' => 'nagad'],
            'bank_transfer' => ['setting' => 'bank_transfer_payment', 'pm' => 'bank_transfer'],
            'cash_payment' => ['setting' => 'cash_payment', 'pm' => null],
            'stripe' => ['setting' => 'stripe_payment', 'pm' => 'stripe'],
            'paypal' => ['setting' => 'paypal_payment', 'pm' => 'paypal'],
            'offline_payment' => ['setting' => 'offline_payment', 'pm' => null],
        ];

        $target = $map[$validated['key']];
        $this->upsertSetting($target['setting'], $validated['active'] ? '1' : '0');

        if ($target['pm'] && Schema::hasTable('payment_methods')) {
            PaymentMethod::where('name', $target['pm'])->update(['active' => $validated['active'] ? 1 : 0]);
        }

        $this->clearCommerceSettingsCache();

        return $this->successResponse([
            'key' => $validated['key'],
            'active' => (bool) $validated['active'],
        ], translate('Payment method status updated.'));
    }

    public function savePaymentCredentials(Request $request)
    {
        $validated = $request->validate([
            'key' => ['required', 'in:sslcommerz,bkash,nagad,bank_transfer,stripe,paypal'],
            'sandbox' => ['nullable', 'boolean'],
            'credentials' => ['required', 'array'],
        ]);

        $allowed = [
            'sslcommerz' => ['SSLCOMMERZ_STORE_ID', 'SSLCOMMERZ_STORE_PASSWD'],
            'bkash' => ['BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_USERNAME', 'BKASH_PASSWORD'],
            'nagad' => ['NAGAD_MERCHANT_ID', 'NAGAD_MERCHANT_NUMBER', 'NAGAD_PG_PUBLIC_KEY', 'NAGAD_MERCHANT_PRIVATE_KEY'],
            'bank_transfer' => ['SAUDI_BANK_NAME', 'SAUDI_BANK_BENEFICIARY', 'SAUDI_BANK_IBAN', 'SAUDI_BANK_ACCOUNT_NUMBER'],
            'stripe' => ['STRIPE_KEY', 'STRIPE_SECRET'],
            'paypal' => ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
        ];

        $secretFields = ['SSLCOMMERZ_STORE_PASSWD', 'BKASH_APP_SECRET', 'BKASH_PASSWORD', 'NAGAD_MERCHANT_PRIVATE_KEY', 'NAGAD_PG_PUBLIC_KEY', 'STRIPE_SECRET', 'PAYPAL_CLIENT_SECRET'];
        foreach ($allowed[$validated['key']] as $field) {
            if (array_key_exists($field, $validated['credentials'])) {
                $incoming = trim((string) ($validated['credentials'][$field] ?? ''));
                // Blank or masked secret keeps the existing stored value.
                if (in_array($field, $secretFields, true) && ($incoming === '' || $incoming === '********')) {
                    continue;
                }
                $this->upsertSetting($field, $incoming);
            }
        }

        $sandboxMap = [
            'sslcommerz' => 'sslcommerz_sandbox',
            'bkash' => 'bkash_sandbox',
            'nagad' => 'nagad_sandbox',
            'paypal' => 'paypal_sandbox',
        ];
        if (isset($sandboxMap[$validated['key']]) && array_key_exists('sandbox', $validated)) {
            $this->upsertSetting($sandboxMap[$validated['key']], !empty($validated['sandbox']) ? '1' : '0');
        }

        $this->clearCommerceSettingsCache();

        return $this->successResponse([
            'key' => $validated['key'],
        ], translate('Payment credentials saved successfully.'));
    }

    public function storeCurrency(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'symbol' => ['required', 'string', 'max:20'],
            'code' => ['required', 'string', 'max:12'],
            'exchange_rate' => ['required', 'numeric', 'min:0.0001'],
        ]);
        $currency = Currency::create([
            'name' => $validated['name'],
            'symbol' => $validated['symbol'],
            'code' => strtoupper($validated['code']),
            'exchange_rate' => $validated['exchange_rate'],
            'status' => 1,
        ]);
        $this->clearCommerceSettingsCache();
        return $this->successResponse($currency, translate('Currency added.'), 201);
    }

    public function toggleCurrency(int $id)
    {
        $currency = Currency::findOrFail($id);
        $currency->status = $currency->status ? 0 : 1;
        $currency->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($currency, translate('Currency status updated.'));
    }

    public function bulkCurrencyStatus(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'exists:currencies,id'],
            'status' => ['required', 'boolean'],
        ]);
        $status = $validated['status'] ? 1 : 0;
        Currency::whereIn('id', $validated['ids'])->update(['status' => $status]);
        $this->clearCommerceSettingsCache();
        return $this->successResponse(
            ['updated' => count($validated['ids']), 'status' => $status],
            $status ? translate('Selected currencies activated.') : translate('Selected currencies deactivated.')
        );
    }

    public function storeTax(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'tax' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'tax_type' => ['nullable', 'in:percent,flat'],
        ]);
        $tax = Tax::create([
            'name' => $validated['name'],
            'tax' => (float) ($validated['tax'] ?? 0),
            'tax_type' => $validated['tax_type'] ?? 'percent',
            'tax_status' => 1,
        ]);
        return $this->successResponse($tax, translate('Tax added.'), 201);
    }

    public function toggleTax(int $id)
    {
        $tax = Tax::findOrFail($id);
        $tax->tax_status = $tax->tax_status ? 0 : 1;
        $tax->save();
        return $this->successResponse($tax, translate('Tax status updated.'));
    }

    public function deleteTax(int $id)
    {
        $tax = Tax::findOrFail($id);
        $usedBy = Schema::hasTable('product_taxes')
            ? DB::table('product_taxes')->where('tax_id', $tax->id)->distinct('product_id')->count('product_id')
            : 0;
        if ($usedBy > 0) {
            return $this->errorResponse(
                translate('This tax is used by products. Remove it from those products before deleting.') . ' (' . $usedBy . ')',
                422
            );
        }
        $tax->delete();
        \App\Services\TaxCalculator::flush();
        return $this->successResponse(null, translate('Tax deleted.'));
    }

    public function storeManualPayment(Request $request)
    {
        if (!Schema::hasTable('manual_payment_methods')) {
            return $this->errorResponse(translate('Manual payment methods table missing.'), 400);
        }
        $validated = $request->validate([
            'type' => ['required', 'in:custom_payment,bank_payment,check_payment'],
            'heading' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:2000'],
        ]);
        $id = DB::table('manual_payment_methods')->insertGetId([
            'type' => $validated['type'],
            'heading' => $validated['heading'],
            'description' => $validated['description'] ?? '',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        return $this->successResponse(['id' => $id], translate('Manual payment method added.'), 201);
    }

    public function updateManualPayment(int $id, Request $request)
    {
        if (!Schema::hasTable('manual_payment_methods')) {
            return $this->errorResponse(translate('Manual payment methods table missing.'), 400);
        }
        $validated = $request->validate([
            'type' => ['required', 'in:custom_payment,bank_payment,check_payment'],
            'heading' => ['required', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:2000'],
        ]);
        $updated = DB::table('manual_payment_methods')->where('id', $id)->update([
            'type' => $validated['type'],
            'heading' => $validated['heading'],
            'description' => $validated['description'] ?? '',
            'updated_at' => now(),
        ]);
        if (!$updated) {
            return $this->errorResponse(translate('Manual payment method not found.'), 404);
        }
        return $this->successResponse(['id' => $id], translate('Manual payment method updated.'));
    }

    public function deleteManualPayment(int $id)
    {
        if (Schema::hasTable('manual_payment_methods')) {
            DB::table('manual_payment_methods')->where('id', $id)->delete();
        }
        return $this->successResponse(null, translate('Manual payment method deleted.'));
    }

    /* =====================================================================
     * MARKETING, COUPONS, CMS PAGES, SUBSCRIBERS, BLOGS & FLASH DEALS
     * ===================================================================== */

    public function coupons()
    {
        $usages = DB::table('coupon_usages')
            ->select('coupon_id', DB::raw('COUNT(*) as total'))
            ->groupBy('coupon_id')
            ->pluck('total', 'coupon_id');

        $now = time();
        $rows = Coupon::latest()->get()->map(function ($c) use ($usages, $now) {
            $details = is_string($c->details) ? (json_decode($c->details, true) ?: []) : (is_array($c->details) ? $c->details : []);
            $startTs = (int) ($c->start_date ?: 0);
            $endTs = (int) ($c->end_date ?: 0);
            return [
                'id' => (int) $c->id,
                'code' => (string) $c->code,
                'type' => (string) ($c->type ?: 'cart_base'),
                'discount' => (float) $c->discount,
                'discount_type' => (string) ($c->discount_type ?: 'percent'),
                'min_buy' => (float) ($details['min_buy'] ?? 0),
                'max_discount' => (float) ($details['max_discount'] ?? 0),
                'product_ids' => array_values(array_map('intval', (array) ($details['product_ids'] ?? []))),
                'usage_limit' => (int) ($details['usage_limit'] ?? 0),
                'per_user_limit' => (int) ($details['per_user_limit'] ?? 0),
                'note' => (string) ($details['note'] ?? ''),
                'voucher_color' => (string) ($details['voucher_color'] ?? '#4F46E5'),
                'banner' => (string) ($details['banner'] ?? ''),
                'start_date' => $startTs,
                'end_date' => $endTs,
                'start_date_iso' => $startTs ? date('Y-m-d', $startTs) : '',
                'end_date_iso' => $endTs ? date('Y-m-d', $endTs) : '',
                'status' => (bool) ($c->status ?? 1),
                'is_expired' => $endTs > 0 && $endTs < $now,
                'usage_count' => (int) ($usages[$c->id] ?? 0),
            ];
        })->values();

        return $this->successResponse($rows);
    }

    public function storeCoupon(Request $request)
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:60', 'unique:coupons,code'],
            'type' => ['nullable', 'in:cart_base,product_base,welcome_base'],
            'discount' => ['required', 'numeric', 'min:0'],
            'discount_type' => ['required', 'in:amount,percent'],
            'min_buy' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'product_ids' => ['nullable', 'array'],
            'product_ids.*' => ['integer'],
            'usage_limit' => ['nullable', 'integer', 'min:0'],
            'per_user_limit' => ['nullable', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
            'voucher_color' => ['nullable', 'string', 'max:32'],
            'banner' => ['nullable', 'string', 'max:500'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'status' => ['nullable', 'boolean'],
        ]);

        $coupon = new Coupon();
        $coupon->user_id = $request->user()->id;
        $coupon->type = $validated['type'] ?? 'cart_base';
        $coupon->code = strtoupper(trim($validated['code']));
        $coupon->discount = $validated['discount'];
        $coupon->discount_type = $validated['discount_type'];
        $coupon->start_date = !empty($validated['start_date']) ? strtotime($validated['start_date']) : time();
        $coupon->end_date = !empty($validated['end_date']) ? strtotime($validated['end_date'] . ' 23:59:59') : strtotime('+90 days');
        $coupon->details = json_encode([
            'min_buy' => (float) ($validated['min_buy'] ?? 0),
            'max_discount' => (float) ($validated['max_discount'] ?? 0),
            'product_ids' => array_values(array_map('intval', (array) ($validated['product_ids'] ?? []))),
            'usage_limit' => (int) ($validated['usage_limit'] ?? 0),
            'per_user_limit' => (int) ($validated['per_user_limit'] ?? 0),
            'note' => (string) ($validated['note'] ?? ''),
            'voucher_color' => (string) ($validated['voucher_color'] ?? '#4F46E5'),
            'banner' => (string) ($validated['banner'] ?? ''),
        ]);
        $coupon->status = array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1;
        $coupon->save();

        \App\Services\HomepageService::clearCache();
        return $this->successResponse($coupon, translate('Coupon created.'), 201);
    }

    public function updateCoupon(int $id, Request $request)
    {
        $coupon = Coupon::findOrFail($id);
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:60', 'unique:coupons,code,' . $id],
            'type' => ['nullable', 'in:cart_base,product_base,welcome_base'],
            'discount' => ['required', 'numeric', 'min:0'],
            'discount_type' => ['required', 'in:amount,percent'],
            'min_buy' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'product_ids' => ['nullable', 'array'],
            'product_ids.*' => ['integer'],
            'usage_limit' => ['nullable', 'integer', 'min:0'],
            'per_user_limit' => ['nullable', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:255'],
            'voucher_color' => ['nullable', 'string', 'max:32'],
            'banner' => ['nullable', 'string', 'max:500'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'status' => ['nullable', 'boolean'],
        ]);

        $coupon->type = $validated['type'] ?? $coupon->type;
        $coupon->code = strtoupper(trim($validated['code']));
        $coupon->discount = $validated['discount'];
        $coupon->discount_type = $validated['discount_type'];
        if (!empty($validated['start_date'])) {
            $coupon->start_date = strtotime($validated['start_date']);
        }
        if (!empty($validated['end_date'])) {
            $coupon->end_date = strtotime($validated['end_date'] . ' 23:59:59');
        }
        $coupon->details = json_encode([
            'min_buy' => (float) ($validated['min_buy'] ?? 0),
            'max_discount' => (float) ($validated['max_discount'] ?? 0),
            'product_ids' => array_values(array_map('intval', (array) ($validated['product_ids'] ?? []))),
            'usage_limit' => (int) ($validated['usage_limit'] ?? 0),
            'per_user_limit' => (int) ($validated['per_user_limit'] ?? 0),
            'note' => (string) ($validated['note'] ?? ''),
            'voucher_color' => (string) ($validated['voucher_color'] ?? '#4F46E5'),
            'banner' => (string) ($validated['banner'] ?? ''),
        ]);
        if (array_key_exists('status', $validated)) {
            $coupon->status = $validated['status'] ? 1 : 0;
        }
        $coupon->save();

        \App\Services\HomepageService::clearCache();
        return $this->successResponse($coupon, translate('Coupon updated.'));
    }

    public function toggleCoupon(int $id)
    {
        $coupon = Coupon::findOrFail($id);
        $coupon->status = $coupon->status ? 0 : 1;
        $coupon->save();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($coupon, translate('Coupon status updated.'));
    }

    public function deleteCoupon(int $id)
    {
        Coupon::findOrFail($id)->delete();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse(null, translate('Coupon deleted.'));
    }

    public function duplicateCoupon(int $id, Request $request)
    {
        $src = Coupon::findOrFail($id);
        $copy = $src->replicate();
        $copy->user_id = $request->user()->id;
        $copy->code = strtoupper($src->code . '_' . Str::random(3));
        $copy->status = 0;
        $copy->save();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($copy, translate('Coupon duplicated.'), 201);
    }

    public function subscribers()
    {
        return $this->successResponse(
            Subscriber::latest()->limit(500)->get()->map(fn ($s) => [
                'id' => (int) $s->id,
                'email' => (string) $s->email,
                'created_at' => optional($s->created_at)->format('Y-m-d H:i'),
            ])->values()
        );
    }

    public function storeSubscriber(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:190'],
        ]);
        $existing = Subscriber::where('email', strtolower(trim($validated['email'])))->first();
        if ($existing) {
            return $this->successResponse($existing, translate('Subscriber already exists.'));
        }
        $sub = Subscriber::create(['email' => strtolower(trim($validated['email']))]);
        return $this->successResponse($sub, translate('Subscriber added.'), 201);
    }

    public function updateSubscriber(int $id, Request $request)
    {
        $sub = Subscriber::findOrFail($id);
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:190', 'unique:subscribers,email,' . $id],
        ]);
        $sub->email = strtolower(trim($validated['email']));
        $sub->save();
        return $this->successResponse($sub, translate('Subscriber updated.'));
    }

    public function deleteSubscriber(int $id)
    {
        Subscriber::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Subscriber removed.'));
    }

    public function bulkImportSubscribers(Request $request)
    {
        $validated = $request->validate([
            'emails' => ['required', 'string', 'max:20000'],
        ]);
        $parts = preg_split('/[\s,;]+/', $validated['emails']) ?: [];
        $added = 0;
        foreach ($parts as $raw) {
            $email = strtolower(trim($raw));
            if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                if (!Subscriber::where('email', $email)->exists()) {
                    Subscriber::create(['email' => $email]);
                    $added++;
                }
            }
        }
        return $this->successResponse(['added' => $added], translate('Imported :count new subscriber(s).', ['count' => $added]), 201);
    }

    public function bulkDeleteSubscribers(Request $request)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);
        $deleted = Subscriber::whereIn('id', $validated['ids'])->delete();
        return $this->successResponse(['deleted' => $deleted], translate('Removed :count subscriber(s).', ['count' => $deleted]));
    }

    public function pages()
    {
        return $this->successResponse(Page::orderBy('id')->get(['id', 'title', 'slug', 'type', 'content', 'meta_title', 'meta_description', 'updated_at']));
    }

    public function updatePage(int $id, Request $request)
    {
        $page = Page::findOrFail($id);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'content' => ['nullable', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
        ]);
        $page->title = $validated['title'];
        $page->content = array_key_exists('content', $validated)
            ? \App\Services\CmsHtmlSanitizer::clean($validated['content'] ?? '')
            : $page->content;
        $page->meta_title = $validated['meta_title'] ?? $page->meta_title;
        $page->meta_description = $validated['meta_description'] ?? $page->meta_description;
        $page->save();
        return $this->successResponse($page, translate('Page updated.'));
    }

    public function deletePage(int $id)
    {
        Page::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Page deleted.'));
    }

    public function blogs()
    {
        $blogs = Blog::with('category')->latest()->get()->map(fn ($b) => [
            'id' => (int) $b->id,
            'title' => (string) $b->title,
            'slug' => (string) $b->slug,
            'category_id' => (int) $b->category_id,
            'category_name' => $b->category?->category_name,
            'short_description' => (string) ($b->short_description ?? ''),
            'description' => (string) ($b->description ?? ''),
            'meta_title' => (string) ($b->meta_title ?? ''),
            'meta_description' => (string) ($b->meta_description ?? ''),
            'tags' => (string) ($b->tags ?? ''),
            'is_featured' => (bool) ($b->is_featured ?? false),
            'banner' => $b->banner ? (is_numeric($b->banner) ? uploaded_asset($b->banner) : $b->banner) : null,
            'banner_raw' => $b->banner ? (string) $b->banner : '',
            'status' => (bool) $b->status,
            'created_at' => optional($b->created_at)->format('Y-m-d'),
        ])->values();

        $catCounts = Blog::select('category_id', DB::raw('COUNT(*) as total'))
            ->groupBy('category_id')
            ->pluck('total', 'category_id');

        $categories = BlogCategory::orderBy('category_name')->get(['id', 'category_name', 'slug'])->map(fn ($c) => [
            'id' => (int) $c->id,
            'category_name' => (string) $c->category_name,
            'slug' => (string) $c->slug,
            'posts_count' => (int) ($catCounts[$c->id] ?? 0),
        ])->values();

        return $this->successResponse([
            'blogs' => $blogs,
            'categories' => $categories,
        ]);
    }

    private function resolveBlogBannerId(?string $raw, int $userId): ?int
    {
        $val = trim((string) ($raw ?? ''));
        if ($val === '') {
            return null;
        }
        if (is_numeric($val)) {
            return (int) $val > 0 ? (int) $val : null;
        }
        // Extract relative path like "uploads/..." from full URL or leading slash, confined to public/uploads
        $path = ltrim((string) parse_url($val, PHP_URL_PATH), '/');
        if (preg_match('#(uploads/.+)$#', $path, $m)) {
            $rel = $m[1];
            $safeFull = app(\App\Services\UploadSecurityService::class)->resolveSafePublicUploadPath($rel);
            if ($safeFull === null) {
                return null;
            }
            $existing = \App\Models\Upload::where('file_name', $rel)->first();
            if ($existing) {
                return (int) $existing->id;
            }
            $upload = \App\Models\Upload::create([
                'file_original_name' => app(\App\Services\UploadSecurityService::class)->normalizeBaseName(pathinfo($rel, PATHINFO_FILENAME)),
                'file_name' => $rel,
                'user_id' => $userId,
                'file_size' => filesize($safeFull) ?: 0,
                'extension' => strtolower(pathinfo($rel, PATHINFO_EXTENSION) ?: 'jpg'),
                'type' => 'image',
            ]);
            return (int) $upload->id;
        }
        return null;
    }

    public function storeBlog(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:blog_categories,id'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'description' => ['required', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'tags' => ['nullable', 'string', 'max:255'],
            'is_featured' => ['nullable', 'boolean'],
            'banner' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', 'boolean'],
        ]);

        $blog = new Blog();
        $blog->category_id = $validated['category_id'];
        $blog->title = $validated['title'];
        $blog->slug = Str::slug($validated['title']) . '-' . Str::random(4);
        $blog->short_description = strip_tags((string) ($validated['short_description'] ?? ''));
        $blog->description = \App\Services\CmsHtmlSanitizer::clean($validated['description']);
        $blog->banner = $this->resolveBlogBannerId($validated['banner'] ?? null, (int) ($request->user()->id ?? 1));
        $blog->meta_title = !empty($validated['meta_title']) ? $validated['meta_title'] : $validated['title'];
        $blog->meta_description = $validated['meta_description'] ?? ($validated['short_description'] ?? '');
        $blog->tags = $validated['tags'] ?? '';
        $blog->is_featured = !empty($validated['is_featured']) ? 1 : 0;
        $blog->status = array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1;
        $blog->save();

        return $this->successResponse($blog, translate('Blog post published.'), 201);
    }

    public function updateBlog(int $id, Request $request)
    {
        $blog = Blog::findOrFail($id);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category_id' => ['required', 'integer', 'exists:blog_categories,id'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'description' => ['required', 'string'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'tags' => ['nullable', 'string', 'max:255'],
            'is_featured' => ['nullable', 'boolean'],
            'banner' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', 'boolean'],
        ]);

        $blog->category_id = $validated['category_id'];
        $blog->title = $validated['title'];
        $blog->short_description = strip_tags((string) ($validated['short_description'] ?? ''));
        $blog->description = \App\Services\CmsHtmlSanitizer::clean($validated['description']);
        if (array_key_exists('banner', $validated)) {
            $blog->banner = $this->resolveBlogBannerId($validated['banner'] ?? null, (int) ($request->user()->id ?? 1));
        }
        $blog->meta_title = !empty($validated['meta_title']) ? $validated['meta_title'] : $validated['title'];
        $blog->meta_description = $validated['meta_description'] ?? ($validated['short_description'] ?? '');
        if (array_key_exists('status', $validated)) {
            $blog->status = $validated['status'] ? 1 : 0;
        }
        $blog->save();

        return $this->successResponse($blog, translate('Blog post updated.'));
    }

    public function toggleBlog(int $id)
    {
        $blog = Blog::findOrFail($id);
        $blog->status = $blog->status ? 0 : 1;
        $blog->save();
        return $this->successResponse($blog, translate('Blog status updated.'));
    }

    public function deleteBlog(int $id)
    {
        Blog::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Blog post deleted.'));
    }

    public function storeBlogCategory(Request $request)
    {
        $validated = $request->validate(['category_name' => ['required', 'string', 'max:191']]);
        $cat = BlogCategory::create([
            'category_name' => $validated['category_name'],
            'slug' => Str::slug($validated['category_name']),
        ]);
        return $this->successResponse($cat, translate('Blog category created.'), 201);
    }

    public function updateBlogCategory(int $id, Request $request)
    {
        $cat = BlogCategory::findOrFail($id);
        $validated = $request->validate(['category_name' => ['required', 'string', 'max:191']]);
        $cat->category_name = $validated['category_name'];
        $cat->slug = Str::slug($validated['category_name']);
        $cat->save();
        return $this->successResponse($cat, translate('Blog category updated.'));
    }

    public function deleteBlogCategory(int $id)
    {
        BlogCategory::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Blog category deleted.'));
    }

    public function flashDeals()
    {
        $now = time();
        $dealProducts = DB::table('flash_deal_products')
            ->join('products', 'products.id', '=', 'flash_deal_products.product_id')
            ->select(
                'flash_deal_products.flash_deal_id',
                'flash_deal_products.product_id',
                'flash_deal_products.discount',
                'flash_deal_products.discount_type',
                'products.name as product_name',
                'products.unit_price',
                'products.thumbnail_img'
            )
            ->get()
            ->groupBy('flash_deal_id');

        $deals = FlashDeal::latest()->get()->map(function ($d) use ($dealProducts, $now) {
            $startTs = (int) ($d->start_date ?: 0);
            $endTs = (int) ($d->end_date ?: 0);
            $state = 'active';
            if ($endTs > 0 && $endTs < $now) {
                $state = 'expired';
            } elseif ($startTs > $now) {
                $state = 'scheduled';
            }
            $bannerUrl = $d->banner
                ? (is_numeric($d->banner) ? uploaded_asset($d->banner) : (string) $d->banner)
                : null;
            $attached = collect($dealProducts->get($d->id, []))->map(function ($p) {
                $disc = (float) ($p->discount ?? 0);
                return [
                    'product_id' => (int) $p->product_id,
                    'name' => (string) $p->product_name,
                    'price_formatted' => single_price((float) $p->unit_price),
                    'image' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
                    'discount' => $disc,
                    'discount_type' => (string) ($p->discount_type ?: 'percent'),
                    'has_zero_discount' => $disc <= 0,
                ];
            })->values();

            $zeroDiscountCount = $attached->where('has_zero_discount', true)->count();
            $hasZeroDiscountWarning = (bool) $d->status && $state !== 'expired' && $zeroDiscountCount > 0;

            return [
                'id' => (int) $d->id,
                'title' => (string) $d->title,
                'slug' => (string) $d->slug,
                'start_date' => $startTs,
                'end_date' => $endTs,
                'start_date_iso' => $startTs ? date('Y-m-d', $startTs) : '',
                'end_date_iso' => $endTs ? date('Y-m-d', $endTs) : '',
                'status' => (bool) $d->status,
                'featured' => (bool) $d->featured,
                'background_color' => (string) ($d->background_color ?: '#111827'),
                'text_color' => (string) ($d->text_color ?: 'white'),
                'banner' => $bannerUrl,
                'banner_raw' => $d->banner ? (string) $d->banner : '',
                'state' => $state,
                'zero_discount_count' => $zeroDiscountCount,
                'has_zero_discount_warning' => $hasZeroDiscountWarning,
                'products' => $attached,
            ];
        })->values();

        $warningDealsCount = $deals->where('has_zero_discount_warning', true)->count();
        $warningItemsCount = (int) $deals->where('has_zero_discount_warning', true)->sum('zero_discount_count');

        $catalogProducts = Product::with('thumbnail')
            ->where('published', 1)
            ->orderByDesc('featured')
            ->orderByDesc('num_of_sale')
            ->limit(150)
            ->get(['id', 'name', 'unit_price', 'thumbnail_img'])
            ->map(fn ($p) => [
                'id' => (int) $p->id,
                'name' => (string) $p->name,
                'price_formatted' => single_price((float) $p->unit_price),
                'image' => $p->thumbnail?->file_name ? my_asset($p->thumbnail->file_name) : null,
            ])->values();

        return $this->successResponse([
            'deals' => $deals,
            'catalog_products' => $catalogProducts,
            'zero_discount_warning_deals_count' => $warningDealsCount,
            'zero_discount_warning_items_count' => $warningItemsCount,
        ]);
    }

    public function storeFlashDeal(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'background_color' => ['nullable', 'string', 'max:32'],
            'text_color' => ['nullable', 'string', 'max:32'],
            'banner' => ['nullable', 'string', 'max:500'],
            'featured' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'products' => ['nullable', 'array'],
            'products.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'products.*.discount' => ['nullable', 'numeric', 'min:0'],
            'products.*.discount_type' => ['nullable', 'in:percent,amount'],
        ]);

        $deal = new FlashDeal();
        $deal->title = $validated['title'];
        $deal->slug = Str::slug($validated['title']) . '-' . Str::random(4);
        $deal->start_date = strtotime($validated['start_date']);
        $deal->end_date = strtotime($validated['end_date'] . ' 23:59:59');
        $deal->background_color = $validated['background_color'] ?? '#111827';
        $deal->text_color = $validated['text_color'] ?? 'white';
        $deal->banner = $validated['banner'] ?? null;
        $deal->status = array_key_exists('status', $validated) ? ($validated['status'] ? 1 : 0) : 1;
        $deal->featured = array_key_exists('featured', $validated) ? ($validated['featured'] ? 1 : 0) : 1;
        $deal->save();

        if (!empty($validated['products'])) {
            $now = now();
            foreach ($validated['products'] as $item) {
                DB::table('flash_deal_products')->insert([
                    'flash_deal_id' => $deal->id,
                    'product_id' => (int) $item['product_id'],
                    'discount' => (float) ($item['discount'] ?? 10),
                    'discount_type' => (string) ($item['discount_type'] ?? 'percent'),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        \App\Services\PricingService::flush();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($deal, translate('Flash deal created.'), 201);
    }

    public function updateFlashDeal(int $id, Request $request)
    {
        $deal = FlashDeal::findOrFail($id);
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'background_color' => ['nullable', 'string', 'max:32'],
            'text_color' => ['nullable', 'string', 'max:32'],
            'banner' => ['nullable', 'string', 'max:500'],
            'featured' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'products' => ['nullable', 'array'],
            'products.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'products.*.discount' => ['nullable', 'numeric', 'min:0'],
            'products.*.discount_type' => ['nullable', 'in:percent,amount'],
        ]);

        $deal->title = $validated['title'];
        $deal->start_date = strtotime($validated['start_date']);
        $deal->end_date = strtotime($validated['end_date'] . ' 23:59:59');
        $deal->background_color = $validated['background_color'] ?? $deal->background_color;
        $deal->text_color = $validated['text_color'] ?? $deal->text_color;
        if (array_key_exists('banner', $validated)) {
            $deal->banner = $validated['banner'] ?: null;
        }
        if (array_key_exists('status', $validated)) {
            $deal->status = $validated['status'] ? 1 : 0;
        }
        if (array_key_exists('featured', $validated)) {
            $deal->featured = $validated['featured'] ? 1 : 0;
        }
        $deal->save();

        if (array_key_exists('products', $validated)) {
            DB::table('flash_deal_products')->where('flash_deal_id', $deal->id)->delete();
            $now = now();
            foreach ((array) $validated['products'] as $item) {
                DB::table('flash_deal_products')->insert([
                    'flash_deal_id' => $deal->id,
                    'product_id' => (int) $item['product_id'],
                    'discount' => (float) ($item['discount'] ?? 10),
                    'discount_type' => (string) ($item['discount_type'] ?? 'percent'),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        \App\Services\PricingService::flush();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($deal, translate('Flash deal updated.'));
    }

    public function toggleFlashDeal(int $id)
    {
        $deal = FlashDeal::findOrFail($id);
        $deal->status = $deal->status ? 0 : 1;
        $deal->save();
        \App\Services\PricingService::flush();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($deal, translate('Flash deal status updated.'));
    }

    public function toggleFlashDealFeatured(int $id)
    {
        $deal = FlashDeal::findOrFail($id);
        $deal->featured = $deal->featured ? 0 : 1;
        $deal->save();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($deal, translate('Flash deal featured status updated.'));
    }

    public function deleteFlashDeal(int $id)
    {
        DB::table('flash_deal_products')->where('flash_deal_id', $id)->delete();
        FlashDeal::findOrFail($id)->delete();
        \App\Services\PricingService::flush();
        \App\Services\HomepageService::clearCache();
        return $this->successResponse(null, translate('Flash deal deleted.'));
    }

    public function duplicateFlashDeal(int $id)
    {
        $src = FlashDeal::findOrFail($id);
        $copy = $src->replicate();
        $copy->title = $src->title . ' (Copy)';
        $copy->slug = Str::slug($copy->title) . '-' . Str::random(4);
        $copy->status = 0;
        $copy->featured = 0;
        $copy->save();

        $prods = DB::table('flash_deal_products')->where('flash_deal_id', $src->id)->get();
        $now = now();
        foreach ($prods as $p) {
            DB::table('flash_deal_products')->insert([
                'flash_deal_id' => $copy->id,
                'product_id' => $p->product_id,
                'discount' => $p->discount,
                'discount_type' => $p->discount_type,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
        \App\Services\HomepageService::clearCache();
        return $this->successResponse($copy, translate('Flash deal duplicated.'), 201);
    }

    public function affiliateOverview()
    {
        $affiliates = Schema::hasTable('affiliate_users')
            ? DB::table('affiliate_users')
                ->leftJoin('users', 'users.id', '=', 'affiliate_users.user_id')
                ->select('affiliate_users.id', 'users.name as user_name', 'users.email as user_email', 'affiliate_users.balance', 'affiliate_users.status', 'affiliate_users.created_at')
                ->orderByDesc('affiliate_users.id')
                ->limit(100)
                ->get()
            : collect();

        return $this->successResponse([
            'config' => [
                'affiliate_signup_enabled' => (bool) get_setting('affiliate_signup_enabled', '1'),
                'affiliate_auto_approve' => (bool) get_setting('affiliate_auto_approve', '0'),
                'affiliate_commission_rate' => (float) get_setting('affiliate_commission_rate', '5'),
                'affiliate_min_withdraw' => (float) get_setting('affiliate_min_withdraw', '500'),
                'affiliate_cookie_days' => (int) get_setting('affiliate_cookie_days', '30'),
            ],
            'affiliates' => $affiliates,
        ]);
    }

    public function updateAffiliateConfig(Request $request)
    {
        $validated = $request->validate([
            'affiliate_signup_enabled' => ['boolean'],
            'affiliate_auto_approve' => ['boolean'],
            'affiliate_commission_rate' => ['required', 'numeric', 'min:0', 'max:80'],
            'affiliate_min_withdraw' => ['required', 'numeric', 'min:0'],
            'affiliate_cookie_days' => ['required', 'integer', 'min:1', 'max:365'],
        ]);

        foreach ($validated as $k => $v) {
            BusinessSetting::updateOrCreate(
                ['type' => $k],
                ['value' => is_bool($v) ? ($v ? '1' : '0') : (string) $v]
            );
        }
        Cache::forget('business_settings');
        return $this->successResponse($validated, translate('Affiliate settings saved.'));
    }

    public function clubPointsOverview()
    {
        $points = Schema::hasTable('club_points')
            ? DB::table('club_points')
                ->leftJoin('users', 'users.id', '=', 'club_points.user_id')
                ->select('club_points.id', 'users.name as user_name', 'users.email as user_email', 'club_points.points', 'club_points.convert_status', 'club_points.created_at')
                ->orderByDesc('club_points.id')
                ->limit(100)
                ->get()
            : collect();

        return $this->successResponse([
            'config' => [
                'club_point_enabled' => (bool) get_setting('club_point_enabled', '1'),
                'club_point_per_currency' => (float) get_setting('club_point_per_currency', '1'),
                'club_point_convert_rate' => (float) get_setting('club_point_convert_rate', '10'),
                'club_point_min_convert' => (int) get_setting('club_point_min_convert', '100'),
            ],
            'points' => $points,
        ]);
    }

    public function updateClubPointConfig(Request $request)
    {
        $validated = $request->validate([
            'club_point_enabled' => ['boolean'],
            'club_point_per_currency' => ['required', 'numeric', 'min:0'],
            'club_point_convert_rate' => ['required', 'numeric', 'min:1'],
            'club_point_min_convert' => ['required', 'integer', 'min:1'],
        ]);

        foreach ($validated as $k => $v) {
            BusinessSetting::updateOrCreate(
                ['type' => $k],
                ['value' => is_bool($v) ? ($v ? '1' : '0') : (string) $v]
            );
        }
        Cache::forget('business_settings');
        return $this->successResponse($validated, translate('Club Point settings saved.'));
    }

    public function awardClubPoints(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'points' => ['required', 'numeric', 'min:1'],
        ]);
        $user = User::where('email', strtolower(trim($validated['email'])))->first();
        if (!$user) {
            return $this->errorResponse(translate('No customer found with that email.'), 404);
        }
        if (!Schema::hasTable('club_points')) {
            return $this->errorResponse(translate('Club points table not available.'), 422);
        }
        $id = DB::table('club_points')->insertGetId([
            'user_id' => $user->id,
            'points' => (float) $validated['points'],
            'order_id' => 0,
            'convert_status' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        return $this->successResponse(['id' => $id], translate('Bonus points awarded to :name.', ['name' => $user->name]), 201);
    }

    public function redeemClubPoint(int $id)
    {
        if (!Schema::hasTable('club_points')) {
            return $this->errorResponse(translate('Club points table not available.'), 422);
        }
        $row = DB::table('club_points')->where('id', $id)->first();
        if (!$row) {
            return $this->errorResponse(translate('Club point entry not found.'), 404);
        }
        $next = $row->convert_status ? 0 : 1;
        DB::table('club_points')->where('id', $id)->update([
            'convert_status' => $next,
            'updated_at' => now(),
        ]);
        return $this->successResponse(['id' => $id, 'convert_status' => $next], $next ? translate('Marked as redeemed for checkout discount.') : translate('Restored to available points.'));
    }

    /* =====================================================================
     * SUPPORT TICKETS, CONVERSATIONS & QUERIES
     * ===================================================================== */

    public function supportOverview()
    {
        $tickets = Ticket::with(['user', 'ticketreplies.user'])->latest()->limit(60)->get()->map(fn ($t) => [
            'id' => $t->id,
            'code' => $t->code,
            'user_id' => $t->user_id,
            'user_name' => $t->user?->name ?? 'Customer',
            'user_email' => $t->user?->email,
            'subject' => $t->subject,
            'details' => $t->details,
            'status' => $t->status ?: 'pending',
            'replies_count' => $t->ticketreplies->count(),
            'replies' => $t->ticketreplies->map(fn ($r) => [
                'id' => $r->id,
                'user_name' => $r->user?->name ?? 'Support',
                'user_type' => $r->user?->user_type ?? 'admin',
                'reply' => $r->reply,
                'created_at' => optional($r->created_at)->format('Y-m-d H:i'),
            ])->values(),
            'created_at' => optional($t->created_at)->format('Y-m-d H:i'),
        ])->values();

        $conversations = Conversation::with(['sender', 'receiver', 'messages.user'])->latest()->limit(50)->get()->map(fn ($c) => [
            'id' => $c->id,
            'title' => $c->title,
            'sender' => $c->sender?->name ?? 'Customer',
            'sender_email' => $c->sender?->email,
            'receiver' => $c->receiver?->name ?? 'Store',
            'receiver_email' => $c->receiver?->email,
            'messages_count' => $c->messages->count(),
            'last_message' => $c->messages->last()?->message,
            'messages' => $c->messages->map(fn ($m) => [
                'id' => $m->id,
                'user_id' => $m->user_id,
                'user_name' => $m->user?->name ?? 'User',
                'user_type' => $m->user?->user_type ?? 'customer',
                'message' => $m->message,
                'created_at' => optional($m->created_at)->format('Y-m-d H:i'),
            ])->values(),
            'created_at' => optional($c->created_at)->format('Y-m-d H:i'),
        ])->values();

        $queries = ProductQuery::with(['user', 'product.product_translations'])->latest()->limit(60)->get()->map(fn ($q) => [
            'id' => $q->id,
            'product_id' => $q->product_id,
            'product_name' => $q->product?->getTranslation('name') ?? 'Product',
            'product_slug' => $q->product?->slug,
            'customer_name' => $q->user?->name ?? 'Customer',
            'customer_email' => $q->user?->email,
            'question' => $q->question,
            'reply' => $q->reply,
            'created_at' => optional($q->created_at)->format('Y-m-d H:i'),
        ])->values();

        $contacts = Schema::hasTable('contacts')
            ? DB::table('contacts')
                ->orderByDesc('id')
                ->limit(80)
                ->get()
                ->map(fn ($ct) => [
                    'id' => (int) $ct->id,
                    'name' => $ct->name ?? 'Visitor',
                    'email' => $ct->email ?? '',
                    'phone' => $ct->phone ?? '',
                    'subject' => $ct->subject ?? 'General Inquiry',
                    'content' => $ct->content ?? '',
                    'reply' => $ct->reply ?? null,
                    'created_at' => isset($ct->created_at) ? date('Y-m-d H:i', strtotime((string) $ct->created_at)) : '',
                ])
                ->values()
            : collect();

        return $this->successResponse([
            'tickets' => $tickets,
            'conversations' => $conversations,
            'queries' => $queries,
            'contacts' => $contacts,
        ]);
    }

    public function replyTicket(int $id, Request $request)
    {
        $validated = $request->validate([
            'reply' => ['required', 'string', 'max:3000'],
            'status' => ['nullable', 'in:pending,open,solved'],
        ]);
        $ticket = Ticket::findOrFail($id);
        $reply = TicketReply::create([
            'ticket_id' => $ticket->id,
            'user_id' => $request->user()->id,
            'reply' => $validated['reply'],
        ]);
        if (!empty($validated['status'])) {
            $ticket->status = $validated['status'];
            $ticket->save();
        }
        return $this->successResponse($reply, translate('Reply posted to ticket.'), 201);
    }

    public function deleteTicket(int $id)
    {
        $ticket = Ticket::findOrFail($id);
        $ticket->ticketreplies()->delete();
        $ticket->delete();
        return $this->successResponse(null, translate('Ticket deleted.'));
    }

    public function replyConversation(int $id, Request $request)
    {
        $validated = $request->validate(['message' => ['required', 'string', 'max:3000']]);
        $conv = Conversation::findOrFail($id);
        $msg = \App\Models\Message::create([
            'conversation_id' => $conv->id,
            'user_id' => $request->user()->id,
            'message' => $validated['message'],
        ]);
        $conv->sender_viewed = 0;
        $conv->receiver_viewed = 1;
        $conv->save();
        return $this->successResponse($msg, translate('Message sent to conversation.'), 201);
    }

    public function deleteConversation(int $id)
    {
        $conv = Conversation::findOrFail($id);
        $conv->messages()->delete();
        $conv->delete();
        return $this->successResponse(null, translate('Conversation deleted.'));
    }

    public function replyQuery(int $id, Request $request)
    {
        $validated = $request->validate(['reply' => ['required', 'string', 'max:2000']]);
        $query = ProductQuery::findOrFail($id);
        $query->reply = $validated['reply'];
        $query->save();
        return $this->successResponse($query, translate('Product query answered.'));
    }

    public function deleteQuery(int $id)
    {
        ProductQuery::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Product query deleted.'));
    }

    public function replyContact(int $id, Request $request)
    {
        $validated = $request->validate(['reply' => ['required', 'string', 'max:3000']]);
        if (!Schema::hasTable('contacts')) {
            return $this->errorResponse('Contacts table unavailable.', 404);
        }
        DB::table('contacts')->where('id', $id)->update([
            'reply' => $validated['reply'],
            'updated_at' => now(),
        ]);
        return $this->successResponse(null, translate('Contact inquiry reply saved.'));
    }

    public function deleteContact(int $id)
    {
        if (Schema::hasTable('contacts')) {
            DB::table('contacts')->where('id', $id)->delete();
        }
        return $this->successResponse(null, translate('Contact inquiry deleted.'));
    }

    /* =====================================================================
     * GLOBAL UPLOADS & LANGUAGES
     * ===================================================================== */

    public function uploads(Request $request)
    {
        $query = Upload::query()->latest();
        if ($request->filled('search')) {
            $query->where('file_original_name', 'like', '%' . $request->search . '%');
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        $mapUpload = fn ($u) => [
            'id' => $u->id,
            'name' => $u->file_original_name,
            'file_original_name' => $u->file_original_name,
            'extension' => $u->extension,
            'type' => $u->type,
            'size' => (int) $u->file_size,
            'file_size' => (int) $u->file_size,
            'url' => uploaded_asset($u->id),
            'created_at' => optional($u->created_at)->format('Y-m-d'),
        ];

        if ($request->boolean('all')) {
            return $this->successResponse($query->get()->map($mapUpload)->values(), 'Uploads retrieved successfully');
        }

        $uploads = $query->paginate(min(100, max(12, (int) $request->input('per_page', 36))));
        $items = $uploads->getCollection()->map($mapUpload)->values();

        return $this->paginatedResponse($uploads, $items);
    }

    public function deleteUpload(int $id)
    {
        Upload::findOrFail($id)->delete();
        return $this->successResponse(null, translate('File deleted from library.'));
    }

    public function languages()
    {
        return $this->successResponse(Language::orderByDesc('status')->orderBy('name')->get());
    }

    public function toggleLanguage(int $id)
    {
        $lang = Language::findOrFail($id);
        if ($lang->status && (in_array($lang->code, \App\Services\Localization::CORE, true)
            || $lang->code === \App\Services\Localization::defaultLanguage())) {
            return $this->errorResponse(translate('Default or core system languages cannot be disabled.'), 422);
        }
        $lang->status = $lang->status ? 0 : 1;
        $lang->save();
        \App\Services\Localization::clearCache();
        return $this->successResponse($lang, translate('Language status updated.'));
    }

    public function storeLanguage(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => ['required', 'string', 'max:12'],
            'rtl' => ['nullable', 'boolean'],
        ]);
        $code = \App\Services\Localization::normalize($validated['code']);
        if (Language::where('code', $code)->exists()) {
            return $this->errorResponse(translate('A language with this code already exists.'), 422);
        }
        $lang = Language::create([
            'name' => $validated['name'],
            'code' => $code,
            'app_lang_code' => strtolower($validated['code']),
            'rtl' => !empty($validated['rtl']) ? 1 : 0,
            'status' => 1,
        ]);
        \App\Services\Localization::clearCache();
        return $this->successResponse($lang, translate('Language added.'), 201);
    }

    /* =====================================================================
     * STAFF & ROLES CRUD
     * ===================================================================== */

    protected function isSuperAdminRoleName(?string $name): bool
    {
        return strtolower(trim((string) $name)) === 'super admin';
    }

    protected function superAdminRole(): ?Role
    {
        return Role::whereRaw('LOWER(name) = ?', ['super admin'])->first();
    }

    protected function isPrivilegedAdmin(?User $user): bool
    {
        if (!$user || !empty($user->banned)) {
            return false;
        }

        return $user->user_type === 'admin'
            || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin'));
    }

    protected function actorHoldsAllPermissions(?User $actor, iterable $permissionNames): bool
    {
        if (!$actor || !empty($actor->banned)) {
            return false;
        }
        if ($this->isPrivilegedAdmin($actor)) {
            return true;
        }

        foreach ($permissionNames as $permName) {
            if (!$actor->can((string) $permName)) {
                return false;
            }
        }

        return true;
    }

    protected function actorDominatesRole(?User $actor, Role $role): bool
    {
        if (!$actor || !empty($actor->banned)) {
            return false;
        }
        if ($this->isPrivilegedAdmin($actor)) {
            return true;
        }
        if ($this->isSuperAdminRoleName($role->name)) {
            return false;
        }

        $role->loadMissing('permissions');

        return $this->actorHoldsAllPermissions($actor, $role->permissions->pluck('name')->all());
    }

    protected function actorDominatesStaff(?User $actor, User $target): bool
    {
        if (!$actor || !empty($actor->banned)) {
            return false;
        }
        if ($this->isPrivilegedAdmin($actor)) {
            return true;
        }
        if ($target->user_type === 'admin' || (method_exists($target, 'hasRole') && $target->hasRole('Super Admin'))) {
            return false;
        }

        $targetPerms = method_exists($target, 'getAllPermissions')
            ? $target->getAllPermissions()->pluck('name')->all()
            : [];

        return $this->actorHoldsAllPermissions($actor, $targetPerms);
    }

    public function rolesList()
    {
        $roles = Role::with('permissions')->get()->map(fn ($r) => [
            'id' => $r->id,
            'name' => $r->name,
            'permissions' => $r->permissions->map(fn ($p) => ['id' => $p->id, 'name' => $p->name])->values(),
        ])->values();

        return $this->successResponse($roles);
    }

    public function storeRole(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120', 'unique:roles,name'],
            'permissions' => ['nullable', 'array'],
        ]);
        $name = trim($validated['name']);
        if ($this->isSuperAdminRoleName($name)) {
            return $this->errorResponse(translate('Super Admin role is reserved and cannot be created again.'), 422);
        }

        $perms = array_values(array_unique(array_map('strval', $validated['permissions'] ?? [])));
        if (!empty($perms) && !$this->actorHoldsAllPermissions($request->user(), $perms)) {
            return $this->errorResponse(translate('You cannot grant permissions that you do not hold.'), 403);
        }

        $role = DB::transaction(function () use ($name, $perms) {
            $role = Role::create(['name' => $name, 'guard_name' => 'web']);
            if (!empty($perms)) {
                foreach ($perms as $permName) {
                    Permission::firstOrCreate(['name' => $permName, 'guard_name' => 'web']);
                }
                $role->syncPermissions($perms);
            }

            return $role;
        });

        return $this->successResponse($role->load('permissions'), translate('Role created.'), 201);
    }

    public function updateRole(Request $request, int $id)
    {
        $role = Role::with('permissions')->findOrFail($id);
        if ($this->isSuperAdminRoleName($role->name)) {
            return $this->errorResponse(translate('Super Admin role always has all permissions and cannot be modified.'), 422);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120', 'unique:roles,name,' . $role->id],
            'permissions' => ['nullable', 'array'],
        ]);
        $newName = trim($validated['name']);
        if ($this->isSuperAdminRoleName($newName)) {
            return $this->errorResponse(translate('Super Admin role name is reserved.'), 422);
        }

        $actor = $request->user();
        if (!$this->actorDominatesRole($actor, $role)) {
            return $this->errorResponse(translate('You cannot modify a role whose permissions exceed your own.'), 403);
        }

        $hasPermissionsInput = array_key_exists('permissions', $validated);
        $perms = $hasPermissionsInput
            ? array_values(array_unique(array_map('strval', $validated['permissions'] ?? [])))
            : [];

        if ($hasPermissionsInput && !$this->actorHoldsAllPermissions($actor, $perms)) {
            return $this->errorResponse(translate('You cannot grant permissions that you do not hold.'), 403);
        }

        DB::transaction(function () use ($role, $newName, $hasPermissionsInput, $perms) {
            $role->name = $newName;
            $role->save();

            if ($hasPermissionsInput) {
                foreach ($perms as $permName) {
                    Permission::firstOrCreate(['name' => $permName, 'guard_name' => 'web']);
                }
                $role->syncPermissions($perms);
            }
        });

        return $this->successResponse($role->fresh('permissions'), translate('Role updated.'));
    }

    public function deleteRole(Request $request, int $id)
    {
        $role = Role::with('permissions')->findOrFail($id);
        if ($this->isSuperAdminRoleName($role->name)) {
            return $this->errorResponse(translate('Super Admin role cannot be deleted.'), 422);
        }
        if (!$this->actorDominatesRole($request->user(), $role)) {
            return $this->errorResponse(translate('You cannot delete a role whose permissions exceed your own.'), 403);
        }
        $role->delete();
        return $this->successResponse(null, translate('Role deleted.'));
    }

    public function storeStaff(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:6'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
        ]);

        $role = Role::with('permissions')->find($validated['role_id']);
        if (!$role || $this->isSuperAdminRoleName($role->name)) {
            return $this->errorResponse(translate('Super Admin role cannot be assigned to staff.'), 422);
        }

        if (!$this->actorDominatesRole($request->user(), $role)) {
            return $this->errorResponse(translate('You cannot assign a role containing permissions that you do not hold.'), 403);
        }

        $user = DB::transaction(function () use ($validated, $role) {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'] ?? null,
                'password' => Hash::make($validated['password']),
                'user_type' => 'staff',
                'email_verified_at' => now(),
            ]);

            $user->assignRole($role->name);

            if (Schema::hasTable('staff')) {
                DB::table('staff')->insert([
                    'user_id' => $user->id,
                    'role_id' => $role->id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $user;
        });

        return $this->successResponse($user->load('roles'), translate('Staff member added.'), 201);
    }

    public function updateStaff(Request $request, int $id)
    {
        $user = User::whereIn('user_type', ['admin', 'staff'])->findOrFail($id);
        $actor = $request->user();

        if ($user->user_type === 'admin' && $actor?->user_type !== 'admin') {
            return $this->errorResponse(translate('Only administrators can modify an administrator account.'), 403);
        }
        if (!$this->isPrivilegedAdmin($actor)) {
            if ($actor && (int) $user->id === (int) $actor->id) {
                return $this->errorResponse(translate('You cannot modify your own staff account or role.'), 403);
            }
            if (!$this->actorDominatesStaff($actor, $user)) {
                return $this->errorResponse(translate('You cannot modify a staff account whose permissions exceed your own.'), 403);
            }
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'email' => ['required', 'email', 'unique:users,email,' . $user->id],
            'phone' => ['nullable', 'string', 'max:40'],
            'password' => ['nullable', 'string', 'min:6'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
        ]);

        $role = Role::with('permissions')->find($validated['role_id']);
        if (!$role) {
            return $this->errorResponse(translate('Selected role was not found.'), 422);
        }

        if ($user->user_type === 'admin') {
            // Primary admin always stays Super Admin, whatever role was sent.
            $role = $this->superAdminRole() ?: $role;
        } elseif ($this->isSuperAdminRoleName($role->name)) {
            return $this->errorResponse(translate('Super Admin role cannot be assigned to staff.'), 422);
        } elseif (!$this->actorDominatesRole($actor, $role)) {
            return $this->errorResponse(translate('You cannot assign a role containing permissions that you do not hold.'), 403);
        }

        DB::transaction(function () use ($user, $validated, $role) {
            $user->name = $validated['name'];
            $user->email = $validated['email'];
            $user->phone = $validated['phone'] ?? null;
            if (!empty($validated['password'])) {
                $user->password = Hash::make($validated['password']);
            }
            $user->save();

            $user->syncRoles([$role->name]);

            if (Schema::hasTable('staff')) {
                DB::table('staff')->updateOrInsert(
                    ['user_id' => $user->id],
                    ['role_id' => $role->id, 'updated_at' => now()]
                );
            }
        });

        return $this->successResponse($user->fresh('roles'), translate('Staff member updated.'));
    }

    public function deleteStaff(Request $request, int $id)
    {
        $user = User::whereIn('user_type', ['admin', 'staff'])->findOrFail($id);
        if ($user->id === $request->user()?->id || $user->user_type === 'admin') {
            return $this->errorResponse(translate('Primary admin account cannot be deleted.'), 422);
        }
        if (!$this->actorDominatesStaff($request->user(), $user)) {
            return $this->errorResponse(translate('You cannot delete a staff account whose permissions exceed your own.'), 403);
        }

        DB::transaction(function () use ($user) {
            if (Schema::hasTable('staff')) {
                DB::table('staff')->where('user_id', $user->id)->delete();
            }
            $user->syncRoles([]);
            $user->delete();
        });

        return $this->successResponse(null, translate('Staff member deleted.'));
    }

    /* =====================================================================
     * ADDONS & EXTENDED MODULES HUB (ALL ACTIVE & INACTIVE ADDONS)
     * ===================================================================== */

    public function addonsOverview()
    {
        $addons = Addon::orderBy('id')->get();
        $refunds = Schema::hasTable('refund_requests')
            ? DB::table('refund_requests')
                ->leftJoin('users', 'users.id', '=', 'refund_requests.user_id')
                ->leftJoin('orders', 'orders.id', '=', 'refund_requests.order_id')
                ->orderByDesc('refund_requests.id')
                ->limit(40)
                ->select('refund_requests.*', 'users.name as customer_name', 'orders.code as order_code')
                ->get()
            : collect();

        $affiliates = Schema::hasTable('affiliate_users')
            ? DB::table('affiliate_users')
                ->leftJoin('users', 'users.id', '=', 'affiliate_users.user_id')
                ->orderByDesc('affiliate_users.id')
                ->select('affiliate_users.*', 'users.name as user_name', 'users.email as user_email')
                ->get()
            : collect();

        $clubPoints = Schema::hasTable('club_points')
            ? DB::table('club_points')
                ->leftJoin('users', 'users.id', '=', 'club_points.user_id')
                ->orderByDesc('club_points.id')
                ->limit(40)
                ->select('club_points.*', 'users.name as user_name')
                ->get()
            : collect();

        $wholesaleCount = Product::where('wholesale_product', 1)->count();
        $auctionCount = Schema::hasTable('products') && Schema::hasColumn('products', 'auction_product')
            ? Product::where('auction_product', 1)->count()
            : 0;
        $preorderCount = Schema::hasTable('preorder_products') ? DB::table('preorder_products')->count() : 0;

        return $this->successResponse([
            'addons' => $addons,
            'refunds' => $refunds,
            'affiliates' => $affiliates,
            'club_points' => $clubPoints,
            'stats' => [
                'wholesale_products' => $wholesaleCount,
                'auction_products' => $auctionCount,
                'preorder_products' => $preorderCount,
                'refund_requests' => $refunds->count(),
                'affiliate_users' => $affiliates->count(),
            ],
        ]);
    }

    public function toggleAddon(int $id, Request $request)
    {
        abort_unless($request->user()?->user_type === 'admin', 403, 'Only super administrators can toggle platform addons.');

        $addon = Addon::findOrFail($id);
        $addon->activated = $addon->activated ? 0 : 1;
        $addon->save();
        $this->clearCommerceSettingsCache();
        return $this->successResponse($addon, translate('Addon activation status updated.'));
    }

    public function updateRefundStatus(int $id, Request $request)
    {
        if (!Schema::hasTable('refund_requests')) {
            return $this->errorResponse(translate('Refund table unavailable.'), 400);
        }
        $validated = $request->validate([
            'action' => ['required', 'in:approve,reject'],
            'reject_reason' => ['nullable', 'string', 'max:500'],
            'restock_items' => ['nullable', 'boolean'],
            'return_quantity' => ['nullable', 'integer', 'min:1'],
            'refund_method' => ['nullable', 'in:wallet,manual,gateway'],
        ]);

        $refund = DB::table('refund_requests')->where('id', $id)->first();
        if (!$refund) {
            return $this->errorResponse(translate('Refund request not found.'), 404);
        }

        if ($validated['action'] === 'approve') {
            if ((int) ($refund->refund_status ?? 0) === 1) {
                return $this->successResponse(['restocked' => false], translate('Refund was already approved.'));
            }

            $restockItems = array_key_exists('restock_items', $validated)
                ? (bool) $validated['restock_items']
                : (bool) ($refund->restock_items ?? true);
            $refundMethod = $validated['refund_method'] ?? ($refund->refund_method ?? 'wallet');
            $stockService = app(\App\Services\StockService::class);
            $restocked = false;

            DB::transaction(function () use ($id, $refund, $validated, $restockItems, $refundMethod, $stockService, $request, &$restocked) {
                $detail = \App\Models\OrderDetail::find($refund->order_detail_id);
                $qtyToReturn = (int) ($validated['return_quantity'] ?? ($refund->return_quantity ?? 0));
                if ($qtyToReturn <= 0 && $detail) {
                    $qtyToReturn = max(0, (int) $detail->quantity - (int) ($detail->returned_qty ?? 0));
                }

                if ($restockItems && $detail && $qtyToReturn > 0) {
                    $restocked = $stockService->restockForReturn(
                        $detail,
                        $qtyToReturn,
                        $id,
                        $request->user(),
                        'Refund #' . $id . ' approved'
                    );
                }

                // Credit customer wallet when refund method is wallet
                $amount = round((float) ($refund->refund_amount ?? 0), 2);
                if ($refundMethod === 'wallet' && $amount > 0 && !empty($refund->user_id)) {
                    $customer = User::whereKey($refund->user_id)->lockForUpdate()->first();
                    if ($customer) {
                        $customer->balance = round((float) ($customer->balance ?? 0) + $amount, 2);
                        $customer->save();
                        if (Schema::hasTable('wallets')) {
                            DB::table('wallets')->insert([
                                'user_id' => $customer->id,
                                'added_by' => 'admin',
                                'amount' => $amount,
                                'payment_method' => 'refund',
                                'payment_details' => json_encode(['refund_request_id' => $id, 'order_id' => $refund->order_id]),
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                        }
                    }
                }

                $update = [
                    'admin_approval' => 1,
                    'refund_status' => 1,
                    'admin_seen' => 1,
                    'updated_at' => now(),
                ];
                if (Schema::hasColumn('refund_requests', 'restock_items')) {
                    $update['restock_items'] = $restockItems ? 1 : 0;
                }
                if (Schema::hasColumn('refund_requests', 'restocked_at') && $restocked) {
                    $update['restocked_at'] = now();
                }
                if (Schema::hasColumn('refund_requests', 'refund_method')) {
                    $update['refund_method'] = $refundMethod;
                }
                DB::table('refund_requests')->where('id', $id)->update($update);
            });

            return $this->successResponse(['restocked' => $restocked], translate('Refund approved.'));
        }

        DB::table('refund_requests')->where('id', $id)->update([
            'admin_approval' => 2,
            'refund_status' => 2,
            'reject_reason' => $validated['reject_reason'] ?? '',
            'admin_seen' => 1,
            'updated_at' => now(),
        ]);

        return $this->successResponse(null, translate('Refund request rejected.'));
    }

    public function updateAffiliateUser(int $id, Request $request)
    {
        if (!Schema::hasTable('affiliate_users')) {
            return $this->errorResponse(translate('Affiliate table unavailable.'), 400);
        }
        $status = $request->boolean('status', true) ? 1 : 0;
        DB::table('affiliate_users')->where('id', $id)->update(['status' => $status, 'updated_at' => now()]);
        return $this->successResponse(null, translate('Affiliate status updated.'));
    }

    public function bulkMarketingAction(Request $request)
    {
        $validated = $request->validate([
            'entity' => ['required', 'in:flash_deals,coupons,affiliates,club_points,blogs,blog_categories'],
            'action' => ['required', 'in:activate,deactivate,delete'],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $entity = $validated['entity'];
        $action = $validated['action'];

        $entityPermissions = match ($entity) {
            'flash_deals' => $action === 'delete'
                ? ['manage_flash_deals', 'delete_flash_deal']
                : ['manage_flash_deals', 'edit_flash_deal', 'publish_flash_deal'],
            'coupons' => $action === 'delete'
                ? ['manage_coupons', 'delete_coupon']
                : ['manage_coupons', 'edit_coupon'],
            'affiliates' => ['manage_affiliate', 'accept_affiliate_withdraw_requests'],
            'club_points' => ['manage_club_points', 'set_club_points'],
            'blogs' => $action === 'delete'
                ? ['manage_blogs', 'delete_blog']
                : ['manage_blogs', 'edit_blog', 'publish_blog'],
            'blog_categories' => $action === 'delete'
                ? ['manage_blogs', 'delete_blog_category']
                : ['manage_blogs', 'edit_blog_category'],
        };

        if ($denied = $this->denyIfCannot($request, $entityPermissions)) {
            return $denied;
        }

        $affected = 0;

        if ($entity === 'flash_deals') {
            if ($action === 'delete') {
                FlashDealProduct::whereIn('flash_deal_id', $ids)->delete();
                $affected = FlashDeal::whereIn('id', $ids)->delete();
            } else {
                $affected = FlashDeal::whereIn('id', $ids)->update(['status' => $action === 'activate' ? 1 : 0]);
            }
            \App\Services\HomepageService::clearCache();
        } elseif ($entity === 'coupons') {
            if ($action === 'delete') {
                $affected = Coupon::whereIn('id', $ids)->delete();
            } else {
                $affected = Coupon::whereIn('id', $ids)->update(['status' => $action === 'activate' ? 1 : 0]);
            }
            \App\Services\HomepageService::clearCache();
        } elseif ($entity === 'affiliates' && Schema::hasTable('affiliate_users')) {
            if ($action === 'delete') {
                $affected = DB::table('affiliate_users')->whereIn('id', $ids)->delete();
            } else {
                $affected = DB::table('affiliate_users')->whereIn('id', $ids)->update([
                    'status' => $action === 'activate' ? 1 : 0,
                    'updated_at' => now(),
                ]);
            }
        } elseif ($entity === 'club_points' && Schema::hasTable('club_points')) {
            if ($action === 'delete') {
                $affected = DB::table('club_points')->whereIn('id', $ids)->delete();
            } else {
                // activate = Mark Redeemed (1), deactivate = Mark Available (0)
                $affected = DB::table('club_points')->whereIn('id', $ids)->update([
                    'convert_status' => $action === 'activate' ? 1 : 0,
                    'updated_at' => now(),
                ]);
            }
        } elseif ($entity === 'blogs') {
            if ($action === 'delete') {
                $affected = Blog::whereIn('id', $ids)->delete();
            } else {
                $affected = Blog::whereIn('id', $ids)->update(['status' => $action === 'activate' ? 1 : 0]);
            }
        } elseif ($entity === 'blog_categories') {
            if ($action === 'delete') {
                $affected = BlogCategory::whereIn('id', $ids)->delete();
            }
        }

        return $this->successResponse(
            ['affected' => $affected],
            translate('Bulk action applied successfully.')
        );
    }
}
