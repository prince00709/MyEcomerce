<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CategoryTranslation;
use App\Models\Color;
use App\Models\FlashDeal;
use App\Models\FlashDealProduct;
use App\Models\FrequentlyBoughtProduct;
use App\Models\Note;
use App\Models\Product;
use App\Models\ProductStock;
use App\Models\ProductTax;
use App\Models\ProductTranslation;
use App\Models\ProductVehicleFitment;
use App\Models\Tax;
use App\Models\VehicleEngine;
use App\Models\VehicleMake;
use App\Models\VehicleModel;
use App\Models\VehicleYear;
use App\Models\Warranty;
use App\Models\WholesalePrice;
use App\Services\Localization;
use App\Services\ProductCoreService;
use App\Utility\CategoryUtility;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class AdminCatalogController extends Controller
{
    use ApiResponseTrait;
    use ChecksAdminPermissions;

    // --- Products ---
    public function products(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products', 'manage_wholesale_products'])) {
            return $denied;
        }

        $relations = ['product_translations', 'thumbnail', 'user', 'main_category.category_translations', 'brand.brand_translations', 'stocks'];
        if (Schema::hasTable('wholesale_prices')) {
            $relations[] = 'stocks.wholesalePrices';
        }
        $query = Product::with($relations);

        $archivedMode = (string) $request->input('archived', '');
        if (Schema::hasColumn('products', 'archived_at')) {
            if ($archivedMode === 'only' || $archivedMode === '1') {
                $query->whereNotNull('archived_at');
            } elseif ($archivedMode !== 'with' && $archivedMode !== 'all') {
                $query->whereNull('archived_at');
            }
        }

        if ($request->filled('search')) {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim((string) $request->search));
            $query->where(function ($q) use ($escaped) {
                $q->where('name', 'like', "%{$escaped}%")
                    ->orWhere('oem_number', 'like', "%{$escaped}%")
                    ->orWhere('part_number', 'like', "%{$escaped}%")
                    ->orWhereHas('product_translations', fn ($tq) => $tq->where('name', 'like', "%{$escaped}%"))
                    ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', "%{$escaped}%"));
            });
        }
        if ($request->filled('added_by')) {
            $query->where('added_by', $request->added_by);
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', (int) $request->user_id);
        }
        if ($request->filled('category_id')) {
            $catId = (int) $request->category_id;
            $query->where(function ($q) use ($catId) {
                $q->where('category_id', $catId)
                    ->orWhereHas('categories', fn ($cq) => $cq->where('categories.id', $catId));
            });
        }
        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->brand_id);
        }
        if ($request->filled('digital')) {
            $query->where('digital', (int) $request->digital);
        }
        if ($request->filled('published')) {
            $query->where('published', (int) $request->published);
        }
        if ($request->filled('approved')) {
            $query->where('approved', (int) $request->approved);
        }
        if ($request->filled('wholesale')) {
            $query->where('wholesale_product', (int) $request->wholesale);
        }
        if ($request->filled('stock_status')) {
            $hasTrackingCol = Schema::hasColumn('products', 'stock_tracking');
            if ($request->stock_status === 'out') {
                if ($hasTrackingCol) {
                    $query->where('stock_tracking', 1);
                }
                $query->where('current_stock', '<=', 0);
            } elseif ($request->stock_status === 'low') {
                if ($hasTrackingCol) {
                    $query->where('stock_tracking', 1);
                }
                $query->whereRaw('current_stock <= COALESCE(NULLIF(low_stock_quantity, 0), 5)');
            }
        }

        $sortBy = (string) $request->input('sort_by', '');
        $allowedSorts = [
            'rating,desc' => ['rating', 'desc'],
            'rating,asc' => ['rating', 'asc'],
            'num_of_sale,desc' => ['num_of_sale', 'desc'],
            'num_of_sale,asc' => ['num_of_sale', 'asc'],
            'unit_price,desc' => ['unit_price', 'desc'],
            'unit_price,asc' => ['unit_price', 'asc'],
        ];
        if (isset($allowedSorts[$sortBy])) {
            [$col, $dir] = $allowedSorts[$sortBy];
            $query->orderBy($col, $dir);
        } else {
            $query->latest();
        }

        $perPage = min(60, max(10, (int) $request->integer('per_page', 24)));
        $products = $query->paginate($perPage);
        $items = $products->getCollection()->map(fn ($p) => [
            'id' => $p->id,
            'name' => $p->getTranslation('name'),
            'slug' => $p->slug,
            'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
            'added_by' => $p->added_by,
            'user_id' => (int) $p->user_id,
            'seller_name' => $p->user?->name ?? 'Admin',
            'category_id' => $p->category_id,
            'category' => $p->main_category?->getTranslation('name'),
            'brand_id' => $p->brand_id,
            'brand' => $p->brand?->getTranslation('name'),
            'oem_number' => $p->oem_number,
            'part_type' => $p->part_type ?: 'OEM',
            'sku' => $p->stocks->first()?->sku ?: $p->part_number,
            'unit_price' => (float) $p->unit_price,
            'discount' => (float) $p->discount,
            'discount_type' => $p->discount_type ?: 'amount',
            'unit_price_formatted' => single_price((float) $p->unit_price),
            'rating' => round((float) ($p->rating ?? 0), 1),
            'current_stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
            'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 1),
            'stock_tracking' => (bool) ($p->stock_tracking ?? true),
            'digital' => (bool) ($p->digital ?? false),
            'archived_at' => $p->archived_at ? optional($p->archived_at)->toIso8601String() : null,
            'published' => (bool) $p->published,
            'approved' => (bool) $p->approved,
            'featured' => (bool) $p->featured,
            'todays_deal' => (bool) $p->todays_deal,
            'wholesale_product' => (bool) ($p->wholesale_product ?? false),
            'wholesale_tiers_count' => (int) $p->stocks->flatMap(fn ($s) => $s->relationLoaded('wholesalePrices') ? $s->wholesalePrices : collect())->count(),
            'min_wholesale_price' => ($minTier = $p->stocks->flatMap(fn ($s) => $s->relationLoaded('wholesalePrices') ? $s->wholesalePrices : collect())->min('price')) !== null ? (float) $minTier : null,
            'min_qty' => (int) ($p->min_qty ?? 1),
            'unit' => $p->unit ?: 'Pc',
            'num_of_sale' => (int) $p->num_of_sale,
        ])->values();

        $summaryBase = Product::query();
        if (Schema::hasColumn('products', 'archived_at')) {
            $summaryBase->whereNull('archived_at');
        }
        if ($request->filled('added_by')) {
            $summaryBase->where('added_by', $request->added_by);
        }
        if ($request->filled('wholesale')) {
            $summaryBase->where('wholesale_product', (int) $request->wholesale);
        }
        $summary = [
            'total' => (clone $summaryBase)->count(),
            'published' => (clone $summaryBase)->where('published', 1)->count(),
            'draft' => (clone $summaryBase)->where('published', 0)->count(),
            'pending' => (clone $summaryBase)->where('approved', 0)->count(),
            'low_stock' => (clone $summaryBase)
                ->when(Schema::hasColumn('products', 'stock_tracking'), fn ($q) => $q->where('stock_tracking', 1))
                ->whereRaw('current_stock <= COALESCE(NULLIF(low_stock_quantity, 0), 5)')
                ->count(),
            'archived' => Schema::hasColumn('products', 'archived_at') ? Product::whereNotNull('archived_at')->count() : 0,
        ];

        $response = $this->paginatedResponse($products, $items);
        $payload = $response->getData(true);
        $payload['meta']['summary'] = $summary;
        return response()->json($payload, $response->getStatusCode());
    }

    public function productMeta(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products', 'manage_wholesale_products'])) {
            return $denied;
        }
        $buildCategoryTree = function ($parentId = 0) use (&$buildCategoryTree) {
            return Category::with('category_translations')
                ->where('parent_id', $parentId)
                ->where('digital', 0)
                ->orderBy('order_level', 'asc')
                ->orderBy('id', 'asc')
                ->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->getTranslation('name'),
                    'parent_id' => (int) $c->parent_id,
                    'refundable' => (bool) ($c->refundable ?? true),
                    'children' => $buildCategoryTree($c->id),
                ])
                ->values();
        };

        $brands = Brand::with('brand_translations')
            ->orderBy('name')
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'name' => $b->getTranslation('name'),
            ])
            ->values();

        $taxes = Schema::hasTable('taxes')
            ? Tax::where('tax_status', 1)->orderBy('id')->get()->map(fn ($t) => [
                'id' => $t->id,
                'name' => $t->name,
                'tax' => (float) ($t->tax ?? 0),
                'tax_type' => $t->tax_type ?? 'percent',
            ])->values()
            : collect();

        $flashDeals = Schema::hasTable('flash_deals')
            ? FlashDeal::where('status', 1)->orderByDesc('id')->get()->map(fn ($f) => [
                'id' => $f->id,
                'title' => $f->getTranslation('title'),
                'start_date' => $f->start_date,
                'end_date' => $f->end_date,
            ])->values()
            : collect();

        $colors = Schema::hasTable('colors')
            ? Color::orderBy('name')->get()->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'code' => $c->code,
            ])->values()
            : collect();

        $attributes = Schema::hasTable('attributes')
            ? Attribute::with(['attribute_translations', 'attribute_values'])
                ->orderBy('id')
                ->get()
                ->map(fn ($a) => [
                    'id' => $a->id,
                    'name' => $a->getTranslation('name'),
                    'values' => $a->attribute_values->map(fn ($v) => [
                        'id' => $v->id,
                        'value' => $v->value,
                    ])->values(),
                ])
                ->values()
            : collect();

        $warranties = Schema::hasTable('warranties')
            ? Warranty::with('warranty_translations')->orderBy('id')->get()->map(fn ($w) => [
                'id' => $w->id,
                'text' => $w->getTranslation('text'),
            ])->values()
            : collect();

        $notes = ['refund' => [], 'warranty' => []];
        if (Schema::hasTable('notes')) {
            $allNotes = Note::with('note_translations')->orderByDesc('id')->get();
            $notes['refund'] = $allNotes->where('note_type', 'refund')->map(fn ($n) => [
                'id' => $n->id,
                'description' => $n->getTranslation('description'),
            ])->values();
            $notes['warranty'] = $allNotes->where('note_type', 'warranty')->map(fn ($n) => [
                'id' => $n->id,
                'description' => $n->getTranslation('description'),
            ])->values();
        }

        $vehicleMakes = Schema::hasTable('vehicle_makes')
            ? VehicleMake::where('status', 1)->orderBy('sort')->orderBy('name')->get()->map(fn ($m) => [
                'id' => $m->id,
                'name' => $m->name,
            ])->values()
            : collect();

        return $this->successResponse([
            'categories' => $buildCategoryTree(0),
            'brands' => $brands,
            'taxes' => $taxes,
            'flash_deals' => $flashDeals,
            'colors' => $colors,
            'attributes' => $attributes,
            'warranties' => $warranties,
            'notes' => $notes,
            'vehicle_makes' => $vehicleMakes,
            'settings' => [
                'cash_payment' => (string) get_setting('cash_payment', '1') === '1',
                'shipping_type' => (string) get_setting('shipping_type', 'product_wise_shipping'),
                'refund_type' => (string) get_setting('refund_type', 'global_refund'),
                'pos_system_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('pos_system') : false,
                'club_point_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('club_point') : false,
                'refund_request_active' => function_exists('addon_is_activated') ? (bool) addon_is_activated('refund_request') : false,
            ],
        ]);
    }

    public function storeProduct(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products', 'manage_wholesale_products'])) {
            return $denied;
        }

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

            // Flash Deal
            'flash_deal_id' => ['nullable', 'integer', 'exists:flash_deals,id'],
            'flash_discount' => ['nullable', 'numeric', 'min:0'],
            'flash_discount_type' => ['nullable', 'in:amount,percent'],

            // Taxes
            'tax_exempt' => ['nullable', 'boolean'],
            'taxes' => ['nullable', 'array'],
            'taxes.*.tax_id' => ['required_with:taxes', 'integer'],
            'taxes.*.tax' => ['nullable', 'numeric', 'min:0'],
            'taxes.*.tax_type' => ['nullable', 'in:amount,percent'],

            // Media
            'photos' => ['nullable', 'string'],
            'thumbnail_img' => ['nullable', 'string'],
            'short_video' => ['nullable', 'string'],
            'short_video_thumbnail' => ['nullable', 'string'],
            'video_link' => ['nullable', 'array'],
            'video_link.*' => ['nullable', 'string', 'max:500'],
            'pdf' => ['nullable', 'string'],

            // Price & Stock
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
            'variants.*.variant' => ['required_with:variants', 'string', 'max:255'],
            'variants.*.price' => ['required_with:variants', 'numeric', 'min:0'],
            'variants.*.sku' => ['nullable', 'string', 'max:120'],
            'variants.*.qty' => ['required_with:variants', 'integer', 'min:0'],
            'variants.*.image' => ['nullable', 'string'],
            'variants.*.wholesale_prices' => ['nullable', 'array'],
            'low_stock_quantity' => ['nullable', 'integer', 'min:0'],
            'stock_visibility_state' => ['nullable', 'in:quantity,text,hide'],

            // SEO
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string'],
            'meta_img' => ['nullable', 'string'],

            // Shipping
            'cash_on_delivery' => ['nullable', 'boolean'],
            'shipping_type' => ['nullable', 'in:free,flat_rate'],
            'shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'is_quantity_multiplied' => ['nullable', 'boolean'],
            'est_shipping_days' => ['nullable', 'integer', 'min:1'],

            // Spare Parts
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

            // Warranty
            'has_warranty' => ['nullable', 'boolean'],
            'warranty_id' => ['nullable', 'integer'],
            'warranty_note_id' => ['nullable', 'integer'],

            // Frequently Bought
            'frequently_bought_selection_type' => ['nullable', 'in:product,category'],
            'fq_bought_product_ids' => ['nullable', 'array'],
            'fq_bought_product_ids.*' => ['integer'],
            'fq_bought_product_category_id' => ['nullable', 'integer'],
        ]);

        if (($validated['discount_type'] ?? 'amount') === 'percent' && (float) ($validated['discount'] ?? 0) > 100) {
            return $this->errorResponse(translate('Percentage discount cannot exceed 100%.'), 422);
        }
        $startTs = !empty($validated['discount_start_date']) ? strtotime($validated['discount_start_date']) : null;
        $endTs = !empty($validated['discount_end_date']) ? strtotime($validated['discount_end_date']) : null;
        if ($startTs && $endTs && $endTs < $startTs) {
            return $this->errorResponse(translate('Discount end date must be on or after the start date.'), 422);
        }

        $coreService = app(ProductCoreService::class);
        $product = DB::transaction(function () use ($validated, $request, $coreService, $startTs, $endTs) {
            $columns = Schema::getColumnListing('products');
            $hasCol = fn (string $col) => in_array($col, $columns, true);

            $product = new Product();
            $product->name = $validated['name'];
            $product->added_by = 'admin';
            $product->user_id = $request->user()->id;
            $product->category_id = $validated['category_id'];
            $product->brand_id = $validated['brand_id'] ?? null;
            $product->unit = $validated['unit'] ?? 'pc';
            if ($hasCol('weight')) {
                $product->weight = (float) ($validated['weight'] ?? 0);
            }
            $product->min_qty = $validated['min_qty'] ?? 1;

            $tagsVal = $validated['tags'] ?? '';
            if (is_array($tagsVal)) {
                $tagsVal = implode(',', array_filter(array_map('trim', $tagsVal)));
            }
            $product->tags = (string) $tagsVal;

            if ($hasCol('barcode')) {
                $product->barcode = $validated['barcode'] ?? null;
            }
            $product->description = $validated['description'] ?? '';
            if ($hasCol('refundable')) {
                $product->refundable = !empty($validated['refundable']) ? 1 : 0;
            }
            if ($hasCol('refund_note_id')) {
                $product->refund_note_id = $validated['refund_note_id'] ?? null;
            }

            // Media
            $photos = $validated['photos'] ?? null;
            $thumb = $validated['thumbnail_img'] ?? null;
            if (!$thumb && $photos) {
                $thumb = explode(',', $photos)[0] ?? null;
            }
            $product->photos = $photos ?: ($thumb ? (string) $thumb : null);
            $product->thumbnail_img = $thumb ? explode(',', (string) $thumb)[0] : null;
            if ($hasCol('short_video')) {
                $product->short_video = $validated['short_video'] ?? null;
            }
            if ($hasCol('short_video_thumbnail')) {
                $product->short_video_thumbnail = $validated['short_video_thumbnail'] ?? null;
            }
            if ($hasCol('video_link')) {
                $links = array_values(array_filter(array_map('trim', $validated['video_link'] ?? [])));
                $product->video_link = count($links) > 0 ? $links : null;
            }
            if ($hasCol('pdf')) {
                $product->pdf = $validated['pdf'] ?? null;
            }

            // Price, Stock & Variants
            $colorsActive = !empty($validated['colors_active']);
            $colors = $colorsActive ? array_values($validated['colors'] ?? []) : [];
            $choiceAttrs = array_values($validated['choice_attributes'] ?? []);
            $choiceOpts = array_values($validated['choice_options'] ?? []);
            $variants = array_values($validated['variants'] ?? []);

            $product->colors = json_encode($colors);
            $product->attributes = json_encode(array_map('strval', $choiceAttrs));
            $product->choice_options = json_encode($choiceOpts);
            $product->variant_product = count($variants) > 0 ? 1 : 0;
            $product->unit_price = $validated['unit_price'];
            if ($hasCol('purchase_price') && array_key_exists('purchase_price', $validated)) {
                $product->purchase_price = $validated['purchase_price'] !== null ? (float) $validated['purchase_price'] : null;
            }
            $product->discount = $validated['discount'] ?? 0;
            $product->discount_type = $validated['discount_type'] ?? 'amount';
            $product->discount_start_date = $startTs ?: null;
            $product->discount_end_date = $endTs ?: null;
            if ($hasCol('digital') && array_key_exists('digital', $validated)) {
                $product->digital = !empty($validated['digital']) ? 1 : 0;
            }
            if ($hasCol('file_name') && array_key_exists('file_name', $validated)) {
                $product->file_name = $validated['file_name'];
            }
            if ($hasCol('file_path') && array_key_exists('file_path', $validated)) {
                $product->file_path = $validated['file_path'];
            }
            if ($hasCol('stock_tracking') && array_key_exists('stock_tracking', $validated)) {
                $product->stock_tracking = $validated['stock_tracking'] ? 1 : 0;
            }
            if ($hasCol('tax_exempt')) {
                $product->tax_exempt = !empty($validated['tax_exempt']) ? 1 : 0;
            }
            if ($hasCol('earn_point')) {
                $product->earn_point = (float) ($validated['earn_point'] ?? 0);
            }
            $totalStock = count($variants) > 0
                ? array_sum(array_map(fn ($v) => (int) ($v['qty'] ?? 0), $variants))
                : (int) ($validated['current_stock'] ?? 0);
            $product->current_stock = $totalStock;
            if ($hasCol('external_link')) {
                $product->external_link = $validated['external_link'] ?? null;
            }
            if ($hasCol('external_link_btn')) {
                $product->external_link_btn = $validated['external_link_btn'] ?? null;
            }
            if ($hasCol('low_stock_quantity')) {
                $product->low_stock_quantity = (int) ($validated['low_stock_quantity'] ?? 1);
            }
            if ($hasCol('stock_visibility_state')) {
                $product->stock_visibility_state = $validated['stock_visibility_state'] ?? 'quantity';
            }

            // SEO
            $product->meta_title = !empty($validated['meta_title']) ? $validated['meta_title'] : $validated['name'];
            $product->meta_description = !empty($validated['meta_description'])
                ? $validated['meta_description']
                : strip_tags($validated['description'] ?? '');
            $product->meta_img = !empty($validated['meta_img']) ? $validated['meta_img'] : $product->thumbnail_img;

            // Shipping
            if ($hasCol('cash_on_delivery')) {
                $product->cash_on_delivery = array_key_exists('cash_on_delivery', $validated) ? ($validated['cash_on_delivery'] ? 1 : 0) : 1;
            }
            $shippingType = $validated['shipping_type'] ?? 'free';
            if ($hasCol('shipping_type')) {
                $product->shipping_type = $shippingType;
            }
            if ($hasCol('shipping_cost')) {
                $product->shipping_cost = $shippingType === 'flat_rate' ? (float) ($validated['shipping_cost'] ?? 0) : 0;
            }
            if ($hasCol('is_quantity_multiplied')) {
                $product->is_quantity_multiplied = !empty($validated['is_quantity_multiplied']) ? 1 : 0;
            }
            if ($hasCol('est_shipping_days')) {
                $product->est_shipping_days = $validated['est_shipping_days'] ?? null;
            }

            // Spare Parts
            if ($hasCol('oem_number')) {
                $product->oem_number = $validated['oem_number'] ?? null;
            }
            if ($hasCol('part_number')) {
                $product->part_number = $validated['part_number'] ?? null;
            }
            if ($hasCol('part_condition')) {
                $product->part_condition = $validated['part_condition'] ?? 'new';
            }
            if ($hasCol('part_type')) {
                $product->part_type = $validated['part_type'] ?? 'oem';
            }
            if ($hasCol('warranty_text')) {
                $product->warranty_text = $validated['warranty_text'] ?? null;
            }

            // Warranty
            if ($hasCol('has_warranty')) {
                $product->has_warranty = !empty($validated['has_warranty']) ? 1 : 0;
            }
            if ($hasCol('warranty_id')) {
                $product->warranty_id = !empty($validated['has_warranty']) ? ($validated['warranty_id'] ?? null) : null;
            }
            if ($hasCol('warranty_note_id')) {
                $product->warranty_note_id = !empty($validated['has_warranty']) ? ($validated['warranty_note_id'] ?? null) : null;
            }

            // Frequently Bought
            if ($hasCol('frequently_bought_selection_type')) {
                $product->frequently_bought_selection_type = $validated['frequently_bought_selection_type'] ?? 'product';
            }

            $product->slug = $coreService->uniqueSlug(Product::class, $validated['name'], null, 'product');
            $product->published = array_key_exists('published', $validated) ? ($validated['published'] ? 1 : 0) : 1;
            $product->approved = 1;
            $product->featured = !empty($validated['featured']) ? 1 : 0;
            $product->todays_deal = !empty($validated['todays_deal']) ? 1 : 0;
            if ($hasCol('wholesale_product')) {
                $product->wholesale_product = $request->boolean('wholesale_product') ? 1 : 0;
            }
            $product->save();

            // Categories
            $catIds = array_values(array_unique(array_merge([$validated['category_id']], $validated['category_ids'] ?? [])));
            $product->categories()->sync($catIds);

            // Stocks / Variants & Wholesale Tiers (safe upsert preserving stock IDs and open-ended max_qty)
            $coreService->syncVariantsAndWholesale(
                $product,
                $validated,
                true,
                $request->boolean('wholesale_product') && is_array($request->input('wholesale_prices')),
                $request->boolean('wholesale_product') ? (array) $request->input('wholesale_prices', []) : null,
                'SG-'
            );

            // Taxes
            if (!empty($validated['taxes'])) {
                foreach ($validated['taxes'] as $t) {
                    ProductTax::create([
                        'product_id' => $product->id,
                        'tax_id' => (int) $t['tax_id'],
                        'tax' => (float) ($t['tax'] ?? 0),
                        'tax_type' => $t['tax_type'] ?? 'amount',
                    ]);
                }
            }

            // Flash Deal
            if (!empty($validated['flash_deal_id'])) {
                FlashDealProduct::updateOrCreate(
                    ['flash_deal_id' => $validated['flash_deal_id'], 'product_id' => $product->id],
                    []
                );
                $flashDeal = FlashDeal::find($validated['flash_deal_id']);
                if ($flashDeal) {
                    if (isset($validated['flash_discount'])) {
                        $product->discount = (float) $validated['flash_discount'];
                    }
                    if (!empty($validated['flash_discount_type'])) {
                        $product->discount_type = $validated['flash_discount_type'];
                    }
                    $product->discount_start_date = $flashDeal->start_date;
                    $product->discount_end_date = $flashDeal->end_date;
                    $product->save();
                }
            }

            // Vehicle Fitments
            if (Schema::hasTable('product_vehicle_fitments') && !empty($validated['fitments'])) {
                foreach ($validated['fitments'] as $fit) {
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

            // Frequently Bought Products
            if (Schema::hasTable('frequently_bought_products')) {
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
            if ($defaultLang !== 'en') {
                ProductTranslation::firstOrCreate(
                    ['product_id' => $product->id, 'lang' => 'en'],
                    ['name' => $product->name, 'unit' => $product->unit, 'description' => $product->description]
                );
            }

            return $product->fresh(['stocks.wholesalePrices']);
        });

        return $this->successResponse($product, translate('Product created successfully.'), 201);
    }

    public function updateProductFlag(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }
        $product = Product::findOrFail($id);
        foreach (['published', 'approved', 'featured', 'todays_deal'] as $field) {
            if ($request->has($field)) {
                $product->{$field} = $request->boolean($field) ? 1 : 0;
            }
        }
        $product->save();
        return $this->successResponse($product, translate('Product status updated.'));
    }

    public function deleteProduct(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['delete_products'])) {
            return $denied;
        }
        $product = Product::findOrFail($id);
        $result = app(ProductCoreService::class)->deleteOrArchive($product);
        return $this->successResponse($result, $result['message']);
    }

    public function duplicateProduct(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }
        $product = Product::findOrFail($id);
        $copy = app(ProductCoreService::class)->duplicate($product, false);

        return $this->successResponse($copy, translate('Product duplicated successfully.'), 201);
    }

    public function bulkProductAction(Request $request)
    {
        $validated = $request->validate([
            'action' => ['required', 'in:delete,publish,unpublish,feature,unfeature,todays_deal,approve'],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'exists:products,id'],
        ]);

        $requiredPerm = $validated['action'] === 'delete' ? 'delete_products' : 'edit_products';
        if ($denied = $this->denyIfCannot($request, [$requiredPerm])) {
            return $denied;
        }

        $ids = array_values(array_unique($validated['ids']));
        $action = $validated['action'];
        $summary = ['deleted' => 0, 'archived' => 0];

        if ($action === 'delete') {
            $core = app(ProductCoreService::class);
            $products = Product::whereIn('id', $ids)->get();
            foreach ($products as $p) {
                $res = $core->deleteOrArchive($p);
                $summary[$res['action'] === 'archived' ? 'archived' : 'deleted']++;
            }
            return $this->successResponse(
                array_merge(['count' => count($ids)], $summary),
                $summary['archived'] > 0
                    ? translate("Processed: {$summary['deleted']} deleted, {$summary['archived']} archived due to order history.")
                    : translate('Products deleted.')
            );
        }

        DB::transaction(function () use ($ids, $action) {
            $updates = match ($action) {
                'publish' => ['published' => 1],
                'unpublish' => ['published' => 0],
                'feature' => ['featured' => 1],
                'unfeature' => ['featured' => 0],
                'todays_deal' => ['todays_deal' => 1],
                'approve' => ['approved' => 1],
            };

            Product::whereIn('id', $ids)->update($updates);
        });

        return $this->successResponse(['count' => count($ids)], translate('Bulk action applied successfully.'));
    }

    // --- Categories ---
    public function categories(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_categories', 'view_products', 'edit_products'])) {
            return $denied;
        }
        $query = Category::with(['category_translations', 'parentCategory', 'attributes'])
            ->withCount('products')
            ->orderByDesc('order_level')
            ->orderBy('id');

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q->where('name', 'like', "%{$s}%")->orWhere('slug', 'like', "%{$s}%"));
        }
        if ($request->filled('featured')) {
            $query->where('featured', (int) $request->featured);
        }
        if ($request->filled('scope')) {
            if ($request->scope === 'root') {
                $query->where('parent_id', 0);
            } elseif ($request->scope === 'sub') {
                $query->where('parent_id', '>', 0);
            }
        }

        $perPage = min(200, max(10, (int) $request->integer('per_page', 20)));
        $cats = $query->paginate($perPage);
        $items = $cats->getCollection()->map(fn ($c) => [
            'id' => $c->id,
            'name' => $c->getTranslation('name'),
            'slug' => $c->slug,
            'parent_id' => (int) $c->parent_id,
            'parent_name' => $c->parentCategory?->getTranslation('name'),
            'level' => (int) $c->level,
            'order_level' => (int) $c->order_level,
            'digital' => (bool) $c->digital,
            'commision_rate' => (float) ($c->commision_rate ?? 0),
            'featured' => (bool) $c->featured,
            'products_count' => (int) ($c->products_count ?? 0),
            'banner_id' => $c->banner ? (int) $c->banner : null,
            'banner' => $c->banner ? uploaded_asset($c->banner) : null,
            'icon_id' => $c->icon ? (int) $c->icon : null,
            'icon' => $c->icon ? uploaded_asset($c->icon) : null,
            'cover_image_id' => $c->cover_image ? (int) $c->cover_image : null,
            'cover_image' => $c->cover_image ? uploaded_asset($c->cover_image) : null,
            'meta_title' => $c->meta_title ?? '',
            'meta_description' => $c->meta_description ?? '',
            'filtering_attributes' => $c->attributes->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
        ])->values();

        return $this->paginatedResponse($cats, $items);
    }

    public function storeCategory(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_categories'])) {
            return $denied;
        }
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'parent_id' => ['nullable', 'integer'],
            'order_level' => ['nullable', 'integer'],
            'digital' => ['nullable', 'boolean'],
            'commision_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'featured' => ['nullable', 'boolean'],
            'banner' => ['nullable', 'integer'],
            'icon' => ['nullable', 'integer'],
            'cover_image' => ['nullable', 'integer'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
            'slug' => ['nullable', 'string', 'max:200'],
            'filtering_attributes' => ['nullable', 'array'],
            'filtering_attributes.*' => ['integer'],
        ]);

        $cat = new Category();
        $cat->name = $validated['name'];
        $cat->slug = app(ProductCoreService::class)->uniqueSlug(
            Category::class,
            !empty($validated['slug']) ? $validated['slug'] : $validated['name'],
            null,
            'category'
        );
        $cat->parent_id = (int) ($validated['parent_id'] ?? 0);
        $cat->level = $cat->parent_id ? ((Category::find($cat->parent_id)?->level ?? 0) + 1) : 0;
        $cat->order_level = (int) ($validated['order_level'] ?? 0);
        $cat->digital = !empty($validated['digital']) ? 1 : 0;
        $cat->commision_rate = (float) ($validated['commision_rate'] ?? 0);
        $cat->featured = !empty($validated['featured']) ? 1 : 0;
        $cat->banner = $validated['banner'] ?? null;
        $cat->icon = $validated['icon'] ?? null;
        $cat->cover_image = $validated['cover_image'] ?? null;
        $cat->meta_title = $validated['meta_title'] ?? null;
        $cat->meta_description = $validated['meta_description'] ?? null;
        $cat->save();

        if (!empty($validated['filtering_attributes'])) {
            $cat->attributes()->sync($validated['filtering_attributes']);
        }

        CategoryTranslation::firstOrCreate(
            ['lang' => Localization::defaultLanguage(), 'category_id' => $cat->id],
            ['name' => $cat->name]
        );
        Cache::forget('featured_categories');

        return $this->successResponse($cat, translate('Category created.'), 201);
    }

    public function updateCategory(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_categories'])) {
            return $denied;
        }
        $cat = Category::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:191'],
            'parent_id' => ['nullable', 'integer'],
            'order_level' => ['nullable', 'integer'],
            'digital' => ['nullable', 'boolean'],
            'commision_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'featured' => ['nullable', 'boolean'],
            'banner' => ['nullable', 'integer'],
            'icon' => ['nullable', 'integer'],
            'cover_image' => ['nullable', 'integer'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
            'slug' => ['nullable', 'string', 'max:200'],
            'filtering_attributes' => ['nullable', 'array'],
            'filtering_attributes.*' => ['integer'],
        ]);

        if (isset($validated['name'])) {
            $cat->name = $validated['name'];
        }
        if ($request->has('parent_id')) {
            $parentId = (int) ($validated['parent_id'] ?? 0);
            if ($parentId === $cat->id) {
                return $this->errorResponse(translate('A category cannot be its own parent.'), 422);
            }
            if ($parentId > 0) {
                $descendantIds = CategoryUtility::children_ids($cat->id);
                if (in_array($parentId, $descendantIds, true)) {
                    return $this->errorResponse(translate('A category cannot be moved under one of its own subcategories.'), 422);
                }
                if (!Category::whereKey($parentId)->exists()) {
                    return $this->errorResponse(translate('Selected parent category does not exist.'), 422);
                }
            }
            $cat->parent_id = $parentId;
            $cat->level = $parentId ? ((Category::find($parentId)?->level ?? 0) + 1) : 0;
        }
        if ($request->has('order_level')) {
            $cat->order_level = (int) ($validated['order_level'] ?? 0);
        }
        if ($request->has('digital')) {
            $cat->digital = $request->boolean('digital') ? 1 : 0;
        }
        if ($request->has('commision_rate')) {
            $cat->commision_rate = (float) ($validated['commision_rate'] ?? 0);
        }
        if ($request->has('featured')) {
            $cat->featured = $request->boolean('featured') ? 1 : 0;
        }
        if ($request->has('banner')) {
            $cat->banner = $validated['banner'] ?: null;
        }
        if ($request->has('icon')) {
            $cat->icon = $validated['icon'] ?: null;
        }
        if ($request->has('cover_image')) {
            $cat->cover_image = $validated['cover_image'] ?: null;
        }
        if ($request->has('meta_title')) {
            $cat->meta_title = $validated['meta_title'];
        }
        if ($request->has('meta_description')) {
            $cat->meta_description = $validated['meta_description'];
        }
        if (!empty($validated['slug'])) {
            $cat->slug = app(ProductCoreService::class)->uniqueSlug(Category::class, $validated['slug'], $cat->id, 'category');
        }

        $cat->save();
        CategoryUtility::update_child_level($cat->id);

        if ($request->has('filtering_attributes')) {
            $cat->attributes()->sync($validated['filtering_attributes'] ?? []);
        }

        if (isset($validated['name'])) {
            $tr = CategoryTranslation::firstOrNew([
                'lang' => Localization::defaultLanguage(),
                'category_id' => $cat->id,
            ]);
            $tr->name = $cat->name;
            $tr->save();
        }

        Cache::forget('featured_categories');
        return $this->successResponse($cat, translate('Category updated.'));
    }

    public function deleteCategory(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_categories'])) {
            return $denied;
        }

        $cat = Category::findOrFail($id);
        $treeIds = array_values(array_unique(array_merge([$cat->id], CategoryUtility::children_ids($cat->id))));
        $affectedProductsCount = Product::whereIn('category_id', $treeIds)->count();
        $reassignId = $request->filled('reassign_category_id') ? (int) $request->input('reassign_category_id') : null;

        if ($affectedProductsCount > 0) {
            if (!$reassignId) {
                return $this->errorResponse(
                    translate("Cannot delete category because {$affectedProductsCount} product(s) are assigned to it. Provide a reassign_category_id or move products first."),
                    422,
                    ['products_count' => $affectedProductsCount]
                );
            }
            if (in_array($reassignId, $treeIds, true) || !Category::whereKey($reassignId)->exists()) {
                return $this->errorResponse(translate('Invalid replacement category.'), 422);
            }
        }

        DB::transaction(function () use ($cat, $treeIds, $reassignId) {
            if ($reassignId) {
                $affectedProductIds = Product::whereIn('category_id', $treeIds)->pluck('id')->all();
                Product::whereIn('category_id', $treeIds)->update(['category_id' => $reassignId]);
                if (Schema::hasTable('product_categories') && !empty($affectedProductIds)) {
                    foreach ($affectedProductIds as $pid) {
                        DB::table('product_categories')->updateOrInsert([
                            'product_id' => $pid,
                            'category_id' => $reassignId,
                        ]);
                    }
                }
            }

            if (Schema::hasTable('product_categories')) {
                DB::table('product_categories')->whereIn('category_id', $treeIds)->delete();
            }
            $cat->attributes()->detach();
            $cat->category_translations()->delete();
            CategoryUtility::delete_category($cat->id);
        });

        Cache::forget('featured_categories');
        return $this->successResponse(null, translate('Category deleted.'));
    }

    // --- Brands ---
    public function brands(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_brands', 'view_products', 'edit_products'])) {
            return $denied;
        }
        $query = Brand::with('brand_translations')->withCount('products')->orderByDesc('top')->orderBy('name');
        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q->where('name', 'like', "%{$s}%")->orWhere('slug', 'like', "%{$s}%"));
        }
        if ($request->filled('top')) {
            $query->where('top', (int) $request->top);
        }
        $perPage = min(200, max(10, (int) $request->integer('per_page', 24)));
        $brands = $query->paginate($perPage);
        $items = $brands->getCollection()->map(fn ($b) => [
            'id' => $b->id,
            'name' => $b->getTranslation('name'),
            'slug' => $b->slug,
            'logo_id' => $b->logo ? (int) $b->logo : null,
            'logo' => $b->logo ? uploaded_asset($b->logo) : null,
            'top' => (bool) $b->top,
            'meta_title' => $b->meta_title ?? '',
            'meta_description' => $b->meta_description ?? '',
            'products_count' => (int) ($b->products_count ?? 0),
        ])->values();

        return $this->paginatedResponse($brands, $items);
    }

    public function storeBrand(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_brands'])) {
            return $denied;
        }
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'logo' => ['nullable', 'integer'],
            'top' => ['nullable', 'boolean'],
            'slug' => ['nullable', 'string', 'max:180'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
        ]);

        $brand = new Brand();
        $brand->name = $validated['name'];
        $brand->slug = app(ProductCoreService::class)->uniqueSlug(
            Brand::class,
            !empty($validated['slug']) ? $validated['slug'] : $validated['name'],
            null,
            'brand'
        );
        $brand->logo = $validated['logo'] ?? null;
        $brand->top = !empty($validated['top']) ? 1 : 0;
        $brand->meta_title = $validated['meta_title'] ?? null;
        $brand->meta_description = $validated['meta_description'] ?? null;
        $brand->save();

        return $this->successResponse($brand, translate('Brand created.'), 201);
    }

    public function updateBrand(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_brands'])) {
            return $denied;
        }
        $brand = Brand::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:140'],
            'logo' => ['nullable', 'integer'],
            'top' => ['nullable', 'boolean'],
            'slug' => ['nullable', 'string', 'max:180'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
        ]);

        if (isset($validated['name'])) {
            $brand->name = $validated['name'];
        }
        if ($request->has('logo')) {
            $brand->logo = $validated['logo'] ?: null;
        }
        if ($request->has('top')) {
            $brand->top = $request->boolean('top') ? 1 : 0;
        }
        if (!empty($validated['slug'])) {
            $brand->slug = app(ProductCoreService::class)->uniqueSlug(Brand::class, $validated['slug'], $brand->id, 'brand');
        }
        if ($request->has('meta_title')) {
            $brand->meta_title = $validated['meta_title'];
        }
        if ($request->has('meta_description')) {
            $brand->meta_description = $validated['meta_description'];
        }
        $brand->save();

        return $this->successResponse($brand, translate('Brand updated.'));
    }

    public function deleteBrand(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_brands'])) {
            return $denied;
        }
        Brand::findOrFail($id)->delete();
        return $this->successResponse(null, translate('Brand deleted.'));
    }

    // --- Vehicles (ecomerceNext Compatibility) ---
    public function vehicleMakes()
    {
        $makes = VehicleMake::with(['models.years', 'models.engines'])
            ->withCount('models')
            ->orderBy('sort')
            ->orderBy('name')
            ->get()
            ->map(function ($m) {
                $logoUrl = null;
                $logoId = null;
                if (!empty($m->logo)) {
                    if (is_numeric($m->logo)) {
                        $logoId = (int) $m->logo;
                        $resolved = uploaded_asset($logoId);
                        $logoUrl = $resolved ?: null;
                    } elseif (str_starts_with((string) $m->logo, 'http://') || str_starts_with((string) $m->logo, 'https://')) {
                        $logoUrl = (string) $m->logo;
                    } else {
                        $logoUrl = static_asset(ltrim((string) $m->logo, '/'));
                    }
                }
                return [
                    'id' => $m->id,
                    'name' => $m->name,
                    'slug' => $m->slug,
                    'logo_id' => $logoId,
                    'logo' => $logoUrl,
                    'status' => (bool) $m->status,
                    'sort' => (int) $m->sort,
                    'models_count' => (int) $m->models_count,
                    'models' => $m->models->map(fn ($mod) => [
                        'id' => $mod->id,
                        'name' => $mod->name,
                        'years' => $mod->years->map(fn ($y) => ['id' => $y->id, 'year_start' => $y->year_start, 'year_end' => $y->year_end, 'label' => $y->label()]),
                        'engines' => $mod->engines->map(fn ($e) => ['id' => $e->id, 'name' => $e->name, 'capacity' => $e->capacity, 'fuel_type' => $e->fuel_type]),
                    ]),
                ];
            });

        return $this->successResponse($makes);
    }

    public function storeVehicleMake(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'sort' => ['nullable', 'integer'],
            'logo' => ['nullable', 'integer'],
            'status' => ['nullable', 'boolean'],
        ]);

        $slug = Str::slug($validated['name']);
        if (VehicleMake::where('slug', $slug)->exists()) {
            $slug .= '-' . rand(10, 99);
        }

        $make = VehicleMake::create([
            'name' => $validated['name'],
            'slug' => $slug,
            'logo' => $validated['logo'] ?? null,
            'status' => $request->has('status') ? ($request->boolean('status') ? 1 : 0) : 1,
            'sort' => (int) ($validated['sort'] ?? 0),
        ]);

        return $this->successResponse($make, translate('Vehicle make added.'), 201);
    }

    public function updateVehicleMake(int $id, Request $request)
    {
        $make = VehicleMake::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'sort' => ['nullable', 'integer'],
            'logo' => ['nullable', 'integer'],
            'status' => ['nullable', 'boolean'],
        ]);

        if (isset($validated['name'])) {
            $make->name = $validated['name'];
        }
        if ($request->has('sort')) {
            $make->sort = (int) ($validated['sort'] ?? 0);
        }
        if ($request->has('logo')) {
            $make->logo = $validated['logo'] ?: null;
        }
        if ($request->has('status')) {
            $make->status = $request->boolean('status') ? 1 : 0;
        }
        $make->save();

        return $this->successResponse($make, translate('Vehicle make updated.'));
    }

    public function deleteVehicleMake(int $id)
    {
        $make = VehicleMake::with('models')->findOrFail($id);
        foreach ($make->models as $model) {
            $model->years()->delete();
            $model->engines()->delete();
            $model->delete();
        }
        $make->delete();
        return $this->successResponse(null, translate('Vehicle make deleted.'));
    }

    public function storeVehicleModel(int $makeId, Request $request)
    {
        $make = VehicleMake::findOrFail($makeId);
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'year_start' => ['nullable', 'integer', 'min:1950', 'max:2100'],
            'year_end' => ['nullable', 'integer', 'min:1950', 'max:2100'],
            'engine_name' => ['nullable', 'string', 'max:120'],
            'capacity' => ['nullable', 'string', 'max:40'],
            'fuel_type' => ['nullable', 'string', 'max:40'],
        ]);

        $model = VehicleModel::create([
            'vehicle_make_id' => $make->id,
            'name' => $validated['name'],
            'slug' => Str::slug($validated['name']) . '-' . rand(10, 99),
            'status' => 1,
        ]);

        if (!empty($validated['year_start'])) {
            VehicleYear::create([
                'vehicle_model_id' => $model->id,
                'year_start' => (int) $validated['year_start'],
                'year_end' => (int) ($validated['year_end'] ?? $validated['year_start']),
            ]);
        }

        if (!empty($validated['engine_name'])) {
            VehicleEngine::create([
                'vehicle_model_id' => $model->id,
                'name' => $validated['engine_name'],
                'capacity' => $validated['capacity'] ?? null,
                'fuel_type' => $validated['fuel_type'] ?? null,
            ]);
        }

        return $this->successResponse($model->load(['years', 'engines']), translate('Vehicle model added.'), 201);
    }
}
