<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BrandResource;
use App\Http\Resources\Api\V1\CategoryResource;
use App\Http\Resources\Api\V1\ProductCardResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\ProductQuery;
use App\Models\Review;
use App\Models\Wishlist;
use App\Utility\CategoryUtility;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Session;

class CatalogController extends Controller
{
    use ApiResponseTrait;

    public function categories(Request $request)
    {
        $counts = DB::table('product_categories')
            ->join('products', 'products.id', '=', 'product_categories.product_id')
            ->where('products.published', 1)
            ->where('products.approved', 1)
            ->select('product_categories.category_id', DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
            ->groupBy('product_categories.category_id')
            ->pluck('total', 'category_id');

        $categories = Category::with([
            'category_translations',
            'catIcon',
            'bannerImage',
            'childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
            'childrenCategories.category_translations',
            'childrenCategories.catIcon',
            'childrenCategories.childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
            'childrenCategories.childrenCategories.category_translations',
            'childrenCategories.childrenCategories.catIcon',
            'childrenCategories.childrenCategories.childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
            'childrenCategories.childrenCategories.childrenCategories.category_translations',
            'childrenCategories.childrenCategories.childrenCategories.catIcon',
        ])
            ->where('level', 0)
            ->orderByDesc('order_level')
            ->orderBy('id')
            ->get();

        $attachCounts = function ($nodes) use (&$attachCounts, $counts) {
            foreach ($nodes as $node) {
                $node->products_count_custom = (int) ($counts[$node->id] ?? 0);
                if ($node->relationLoaded('childrenCategories')) {
                    $attachCounts($node->childrenCategories);
                }
            }
        };
        $attachCounts($categories);

        return $this->successResponse(
            CategoryResource::collection($categories)->resolve(),
            'Categories retrieved successfully'
        );
    }

    public function categoryDetail(string $slug)
    {
        $category = Category::with(['category_translations', 'catIcon', 'bannerImage'])
            ->where('slug', $slug)
            ->first();

        if (!$category) {
            return $this->errorResponse(translate('Category not found.'), 404);
        }

        $category->products_count_custom = (int) DB::table('product_categories')
            ->join('products', 'products.id', '=', 'product_categories.product_id')
            ->where('products.published', 1)
            ->where('products.approved', 1)
            ->where('product_categories.category_id', $category->id)
            ->distinct()
            ->count('products.id');

        return $this->successResponse(
            (new CategoryResource($category))->resolve(),
            'Category retrieved successfully'
        );
    }

    public function brands()
    {
        $counts = Product::where('published', 1)
            ->where('approved', 1)
            ->whereNotNull('brand_id')
            ->select('brand_id', DB::raw('COUNT(*) as total'))
            ->groupBy('brand_id')
            ->pluck('total', 'brand_id');

        $brands = Brand::with('brand_translations')
            ->orderByDesc('top')
            ->orderBy('name')
            ->get()
            ->map(function ($b) use ($counts) {
                $b->products_count_custom = (int) ($counts[$b->id] ?? 0);
                return (new BrandResource($b))->resolve();
            });

        return $this->successResponse($brands, 'Brands retrieved successfully');
    }

    public function search(Request $request)
    {
        $categoryProductCounts = DB::table('product_categories')
            ->join('products', 'products.id', '=', 'product_categories.product_id')
            ->where('products.published', 1)
            ->where('products.approved', 1)
            ->select('product_categories.category_id', DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
            ->groupBy('product_categories.category_id')
            ->pluck('total', 'category_id');

        $query = filter_products(
            Product::with([
                'product_translations',
                'thumbnail',
                'brand.brand_translations',
                'taxes',
                'stocks.wholesalePrices',
            ])
        );

        $activeCategory = null;
        $categoryBreadcrumb = [];
        $subcategories = [];
        $relatedCategories = [];

        if ($request->filled('category')) {
            $activeCategory = Category::with([
                'category_translations',
                'catIcon',
                'bannerImage',
                'childrenCategories' => fn ($q) => $q->orderByDesc('order_level')->orderBy('id'),
                'childrenCategories.category_translations',
                'childrenCategories.catIcon',
                'childrenCategories.bannerImage',
            ])
                ->where('slug', $request->category)
                ->orWhere('id', $request->category)
                ->first();

            if ($activeCategory) {
                $activeCategory->products_count_custom = (int) ($categoryProductCounts[$activeCategory->id] ?? 0);

                $categoryIds = CategoryUtility::children_ids($activeCategory->id);
                $categoryIds[] = $activeCategory->id;
                $query->where(function ($catQuery) use ($categoryIds) {
                    $catQuery->whereIn('category_id', $categoryIds)
                        ->orWhereIn('id', function ($sub) use ($categoryIds) {
                            $sub->select('product_id')
                                ->from('product_categories')
                                ->whereIn('category_id', $categoryIds);
                        });
                });

                // Build ancestor breadcrumb chain (root -> ... -> activeCategory)
                $chain = [];
                $cursor = $activeCategory;
                $guard = 0;
                while ($cursor && $guard < 6) {
                    array_unshift($chain, [
                        'id' => $cursor->id,
                        'name' => $cursor->getTranslation('name'),
                        'slug' => $cursor->slug,
                        'level' => (int) $cursor->level,
                        'icon' => $cursor->icon ? uploaded_asset($cursor->icon) : ($cursor->banner ? uploaded_asset($cursor->banner) : null),
                    ]);
                    if ((int) $cursor->parent_id > 0) {
                        $cursor = Category::with('category_translations')->find($cursor->parent_id);
                    } else {
                        $cursor = null;
                    }
                    $guard++;
                }
                $categoryBreadcrumb = $chain;

                // Direct child subcategories
                $subcategories = $activeCategory->childrenCategories->map(function ($c) use ($categoryProductCounts) {
                    return [
                        'id' => $c->id,
                        'name' => $c->getTranslation('name'),
                        'slug' => $c->slug,
                        'icon' => $c->icon ? uploaded_asset($c->icon) : ($c->banner ? uploaded_asset($c->banner) : null),
                        'banner' => $c->banner ? uploaded_asset($c->banner) : null,
                        'products_count' => (int) ($categoryProductCounts[$c->id] ?? 0),
                    ];
                })->values()->all();

                // Sibling / Related Categories under same parent
                $siblings = Category::with(['category_translations', 'catIcon', 'bannerImage'])
                    ->where('parent_id', (int) $activeCategory->parent_id)
                    ->where('id', '!=', $activeCategory->id)
                    ->orderByDesc('order_level')
                    ->orderBy('id')
                    ->limit(12)
                    ->get();

                $relatedCategories = $siblings->map(function ($c) use ($categoryProductCounts) {
                    return [
                        'id' => $c->id,
                        'name' => $c->getTranslation('name'),
                        'slug' => $c->slug,
                        'icon' => $c->icon ? uploaded_asset($c->icon) : ($c->banner ? uploaded_asset($c->banner) : null),
                        'banner' => $c->banner ? uploaded_asset($c->banner) : null,
                        'products_count' => (int) ($categoryProductCounts[$c->id] ?? 0),
                    ];
                })->values()->all();
            }
        }

        $activeBrand = null;
        if ($request->filled('brand')) {
            $activeBrand = Brand::with('brand_translations')
                ->where('slug', $request->brand)
                ->orWhere('id', $request->brand)
                ->first();
            if ($activeBrand) {
                $query->where('brand_id', $activeBrand->id);
            }
        }

        $kwRaw = $request->filled('keyword') ? (string) $request->keyword : ($request->filled('q') ? (string) $request->q : '');
        if ($kwRaw !== '') {
            $kw = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($kwRaw));
            $query->where(function ($q) use ($kw) {
                $q->where('name', 'like', "%{$kw}%")
                    ->orWhere('tags', 'like', "%{$kw}%")
                    ->orWhere('oem_number', 'like', "%{$kw}%")
                    ->orWhere('part_number', 'like', "%{$kw}%")
                    ->orWhereHas('product_translations', fn ($tq) => $tq->where('name', 'like', "%{$kw}%"))
                    ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', "%{$kw}%"));
            });
        }

        if ($request->boolean('wholesale')) {
            $query->where('wholesale_product', 1);
        }

        // Vehicle fitment filtering (Make / Model / Year / Engine)
        $makeId = $request->integer('make') ?: $request->integer('vehicle_make_id');
        $modelId = $request->integer('model') ?: $request->integer('vehicle_model_id');
        $year = $request->integer('year') ?: $request->integer('vehicle_year');
        $engineId = $request->integer('engine') ?: $request->integer('vehicle_engine_id');

        if ($makeId) {
            $query->whereHas('vehicle_fitments', function ($fq) use ($makeId, $modelId, $year, $engineId) {
                $fq->where('vehicle_make_id', $makeId);
                if ($modelId) {
                    $fq->where('vehicle_model_id', $modelId);
                }
                if ($engineId) {
                    $fq->where(function ($eq) use ($engineId) {
                        $eq->whereNull('vehicle_engine_id')->orWhere('vehicle_engine_id', $engineId);
                    });
                }
                if ($year) {
                    $fq->where(function ($yq) use ($year) {
                        $yq->whereNull('vehicle_year_id')
                            ->orWhereHas('year', function ($yr) use ($year) {
                                $yr->where('year_start', '<=', $year)
                                    ->where(function ($ye) use ($year) {
                                        $ye->where('year_end', '>=', $year)->orWhereNull('year_end');
                                    });
                            });
                    });
                }
            });
        }

        // Compute dynamic facet metrics (price bounds, brand counts, part type counts) BEFORE narrow facets
        $facetBase = (clone $query)->reorder();
        $priceAgg = (clone $facetBase)
            ->selectRaw('MIN(unit_price) as min_price, MAX(unit_price) as max_price')
            ->first();
        $priceBounds = [
            'min' => $priceAgg && $priceAgg->min_price !== null ? (int) floor((float) $priceAgg->min_price) : 0,
            'max' => $priceAgg && $priceAgg->max_price !== null ? (int) ceil((float) $priceAgg->max_price) : 2000,
        ];

        $scopedBrandCounts = (clone $facetBase)
            ->whereNotNull('brand_id')
            ->select('brand_id', DB::raw('COUNT(*) as total'))
            ->groupBy('brand_id')
            ->pluck('total', 'brand_id');

        $scopedPartTypeCounts = (clone $facetBase)
            ->whereNotNull('part_type')
            ->where('part_type', '!=', '')
            ->select(DB::raw('LOWER(part_type) as pt'), DB::raw('COUNT(*) as total'))
            ->groupBy(DB::raw('LOWER(part_type)'))
            ->pluck('total', 'pt');

        if ($request->filled('min_price')) {
            $query->where('unit_price', '>=', (float) $request->min_price);
        }
        if ($request->filled('max_price')) {
            $query->where('unit_price', '<=', (float) $request->max_price);
        }
        if ($request->boolean('in_stock')) {
            $query->whereHas('stocks', fn ($sq) => $sq->where('qty', '>', 0));
        }
        if ($request->boolean('discount_only')) {
            $query->where('discount', '>', 0);
        }
        if ($request->boolean('todays_deal')) {
            $query->where('todays_deal', 1);
        }
        if ($request->boolean('inhouse')) {
            $query->where('added_by', 'admin');
        }
        if ($request->filled('rating')) {
            $query->where('rating', '>=', (float) $request->rating);
        }
        if ($request->filled('part_type')) {
            $pt = strtolower(trim((string) $request->part_type));
            $query->whereRaw('LOWER(part_type) = ?', [$pt]);
        }
        if ($request->filled('color')) {
            $query->where('colors', 'like', '%"' . $request->color . '"%');
        }
        if ($request->filled('attribute_values')) {
            $vals = is_array($request->attribute_values) ? $request->attribute_values : explode(',', (string) $request->attribute_values);
            foreach (array_filter($vals) as $val) {
                $query->where('choice_options', 'like', '%"' . trim($val) . '"%');
            }
        }

        $sortBy = $request->input('sort_by', 'newest');
        match ($sortBy) {
            'oldest' => $query->orderBy('id', 'asc'),
            'price-asc' => $query->orderBy('unit_price', 'asc'),
            'price-desc' => $query->orderBy('unit_price', 'desc'),
            'best-selling' => $query->orderByDesc('num_of_sale'),
            'top-rated', 'rating' => $query->orderByDesc('rating'),
            'discount' => $query->orderByDesc('discount'),
            default => $query->orderByDesc('id'),
        };

        $perPage = min(48, max(8, (int) $request->input('per_page', 16)));
        $paginator = $query->paginate($perPage);

        $filterBrands = Brand::with('brand_translations')
            ->orderByDesc('top')
            ->orderBy('name')
            ->limit(40)
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'name' => $b->getTranslation('name'),
                'slug' => $b->slug,
                'logo' => $b->logo ? uploaded_asset($b->logo) : null,
                'products_count' => (int) ($scopedBrandCounts[$b->id] ?? 0),
            ])
            ->sortByDesc('products_count')
            ->values();

        $filterCategories = Category::with(['category_translations', 'catIcon', 'bannerImage'])
            ->where('level', 0)
            ->orderByDesc('order_level')
            ->orderBy('id')
            ->limit(24)
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->getTranslation('name'),
                'slug' => $c->slug,
                'icon' => $c->icon ? uploaded_asset($c->icon) : ($c->banner ? uploaded_asset($c->banner) : null),
                'products_count' => (int) ($categoryProductCounts[$c->id] ?? 0),
            ]);

        $partTypeFacets = collect([
            'Official' => 'Official Brand',
            'Premium' => 'Premium',
            'Best Value' => 'Best Value',
        ])->map(fn ($label, $value) => [
            'value' => $value,
            'label' => $label,
            'count' => (int) ($scopedPartTypeCounts[strtolower($value)] ?? 0),
        ])->values();

        return $this->paginatedResponse(
            $paginator,
            ProductCardResource::collection($paginator->getCollection()),
            'Products retrieved successfully',
            [
                'active_category' => $activeCategory ? (new CategoryResource($activeCategory))->resolve() : null,
                'active_brand' => $activeBrand ? (new BrandResource($activeBrand))->resolve() : null,
                'category_breadcrumb' => $categoryBreadcrumb,
                'subcategories' => $subcategories,
                'related_categories' => $relatedCategories,
                'filters' => [
                    'categories' => $filterCategories,
                    'brands' => $filterBrands,
                    'price_bounds' => $priceBounds,
                    'part_types' => $partTypeFacets,
                ],
            ]
        );
    }

    public function suggestions(Request $request)
    {
        $kw = trim((string) $request->query('keyword', ''));
        if (mb_strlen($kw) < 2) {
            return $this->successResponse([
                'products' => [],
                'categories' => [],
                'brands' => [],
                'total_products' => 0,
            ]);
        }

        $productQuery = filter_products(
            Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'main_category.category_translations', 'stocks'])
                ->where(function ($q) use ($kw) {
                    $q->where('name', 'like', "%{$kw}%")
                        ->orWhere('oem_number', 'like', "%{$kw}%")
                        ->orWhere('part_number', 'like', "%{$kw}%")
                        ->orWhere('tags', 'like', "%{$kw}%")
                        ->orWhereHas('product_translations', fn ($tq) => $tq->where('name', 'like', "%{$kw}%"))
                        ->orWhereHas('stocks', fn ($sq) => $sq->where('sku', 'like', "%{$kw}%"));
                })
        );

        $totalProducts = (clone $productQuery)->count();
        $products = $productQuery
            ->orderByRaw('CASE WHEN oem_number LIKE ? OR part_number LIKE ? THEN 0 ELSE 1 END', ["{$kw}%", "{$kw}%"])
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get();

        $catCounts = DB::table('product_categories')
            ->join('products', 'products.id', '=', 'product_categories.product_id')
            ->where('products.published', 1)
            ->where('products.approved', 1)
            ->select('product_categories.category_id', DB::raw('COUNT(DISTINCT product_categories.product_id) as total'))
            ->groupBy('product_categories.category_id')
            ->pluck('total', 'category_id');

        $categories = Category::with(['category_translations', 'catIcon', 'bannerImage', 'parentCategory.category_translations'])
            ->where(function ($q) use ($kw) {
                $q->where('name', 'like', "%{$kw}%")
                    ->orWhere('slug', 'like', "%{$kw}%")
                    ->orWhereHas('category_translations', fn ($tq) => $tq->where('name', 'like', "%{$kw}%"));
            })
            ->orderByDesc('level')
            ->orderByDesc('order_level')
            ->limit(6)
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->getTranslation('name'),
                'slug' => $c->slug,
                'icon' => $c->icon ? uploaded_asset($c->icon) : ($c->banner ? uploaded_asset($c->banner) : null),
                'parent_name' => $c->parentCategory ? $c->parentCategory->getTranslation('name') : null,
                'products_count' => (int) ($catCounts[$c->id] ?? 0),
            ]);

        $brandCounts = Product::where('published', 1)
            ->where('approved', 1)
            ->whereNotNull('brand_id')
            ->select('brand_id', DB::raw('COUNT(*) as total'))
            ->groupBy('brand_id')
            ->pluck('total', 'brand_id');

        $brands = Brand::with('brand_translations')
            ->where(function ($q) use ($kw) {
                $q->where('name', 'like', "%{$kw}%")
                    ->orWhereHas('brand_translations', fn ($tq) => $tq->where('name', 'like', "%{$kw}%"));
            })
            ->orderByDesc('top')
            ->limit(4)
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'name' => $b->getTranslation('name'),
                'slug' => $b->slug,
                'logo' => $b->logo ? uploaded_asset($b->logo) : null,
                'products_count' => (int) ($brandCounts[$b->id] ?? 0),
            ]);

        return $this->successResponse([
            'products' => ProductCardResource::collection($products)->resolve(),
            'categories' => $categories,
            'brands' => $brands,
            'total_products' => $totalProducts,
        ]);
    }

    public function productDetail(string $slug, Request $request)
    {
        $product = filter_products(
            Product::with([
                'product_translations',
                'thumbnail',
                'brand.brand_translations',
                'main_category.category_translations',
                'user.shop',
                'taxes',
                'stocks.wholesalePrices',
                'vehicle_fitments.make',
                'vehicle_fitments.model',
                'vehicle_fitments.year',
                'vehicle_fitments.engine',
                'warranty',
            ])
        )
            ->where('slug', $slug)
            ->firstOrFail();

        $photos = collect(explode(',', (string) $product->photos))
            ->filter()
            ->map(fn ($id) => uploaded_asset($id))
            ->values();

        $thumb = $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : static_asset('assets/img/placeholder.jpg');
        if ($photos->isEmpty()) {
            $photos = collect([$thumb]);
        }

        $rawChoiceOptions = collect(json_decode((string) $product->choice_options, true) ?: []);
        $attrIds = $rawChoiceOptions->pluck('attribute_id')->filter()->unique()->values()->all();
        $attrsById = !empty($attrIds)
            ? Attribute::with('attribute_translations')->whereIn('id', $attrIds)->get()->keyBy('id')
            : collect();

        $choiceOptions = $rawChoiceOptions->map(function ($opt) use ($attrsById) {
            $attrId = $opt['attribute_id'] ?? null;
            $attr = $attrId ? $attrsById->get($attrId) : null;
            return [
                'attribute_id' => $attrId,
                'name' => $attr ? $attr->getTranslation('name') : 'Option',
                'values' => $opt['values'] ?? [],
            ];
        })->values();

        $colorCodes = json_decode((string) $product->colors, true) ?: [];
        $colors = !empty($colorCodes)
            ? Color::whereIn('code', $colorCodes)->get()->map(fn ($c) => ['name' => $c->name, 'code' => $c->code])->values()
            : collect();

        $exposeWholesale = (bool) ($product->wholesale_product ?? false)
            && \App\Services\ModuleManager::isEnabled('wholesale');

        $stocks = $product->stocks->map(function ($s) use ($product, $request, $exposeWholesale) {
            $stockPricing = \App\Services\PricingService::resolve($product, $s, 1, $request->user());
            return [
                'id' => $s->id,
                'variant' => $s->variant,
                'sku' => $s->sku,
                'price' => $stockPricing['unit_price'],
                'price_formatted' => single_price($stockPricing['unit_price']),
                'old_price' => $stockPricing['retail_base_price'],
                'old_price_formatted' => single_price($stockPricing['retail_base_price']),
                'has_discount' => $stockPricing['has_discount'],
                'discount_pct' => $stockPricing['discount_pct'],
                'discount_source' => $stockPricing['discount_source'],
                'qty' => (int) $s->qty,
                'image' => $s->image ? uploaded_asset($s->image) : null,
                'wholesale_prices' => $exposeWholesale
                    ? $s->wholesalePrices->sortBy('min_qty')->map(fn ($w) => [
                        'min_qty' => (int) $w->min_qty,
                        'max_qty' => ($w->max_qty !== null && (int) $w->max_qty > 0) ? (int) $w->max_qty : null,
                        'price' => (float) $w->price,
                        'price_formatted' => single_price((float) $w->price),
                    ])->values()
                    : collect(),
            ];
        })->values();

        $fitments = $product->vehicle_fitments->map(fn ($f) => [
            'id' => $f->id,
            'make' => $f->make?->name,
            'model' => $f->model?->name,
            'year' => $f->year?->label(),
            'engine' => $f->engine?->label(),
            'label' => $f->displayLabel(),
        ])->values();

        $selectedVehicle = Session::get('selected_vehicle', []);
        $vehicleMatch = null;
        if (!empty($selectedVehicle['make'])) {
            $vehicleMatch = $product->isCompatibleWithVehicle(
                (int) $selectedVehicle['make'],
                !empty($selectedVehicle['model']) ? (int) $selectedVehicle['model'] : null,
                !empty($selectedVehicle['year']) ? (int) $selectedVehicle['year'] : null,
                !empty($selectedVehicle['engine']) ? (int) $selectedVehicle['engine'] : null
            );
        }

        $reviews = Review::with('user')
            ->where('product_id', $product->id)
            ->where('status', 1)
            ->latest()
            ->limit(20)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'rating' => (int) $r->rating,
                'comment' => $r->comment,
                'user_name' => $r->user?->name ?? ($r->custom_reviewer_name ?: 'Verified Buyer'),
                'created_at' => optional($r->created_at)->toIso8601String(),
            ]);

        $queries = ProductQuery::with('user')
            ->where('product_id', $product->id)
            ->latest()
            ->limit(15)
            ->get()
            ->map(fn ($q) => [
                'id' => $q->id,
                'question' => $q->question,
                'reply' => $q->reply,
                'user_name' => $q->user?->name ?? 'Customer',
                'created_at' => optional($q->created_at)->toIso8601String(),
            ]);

        $related = filter_products(
            Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'taxes', 'stocks.wholesalePrices'])
                ->where('category_id', $product->category_id)
                ->where('id', '!=', $product->id)
        )->limit(8)->get();

        $inWishlist = $request->user()
            ? Wishlist::where('user_id', $request->user()->id)->where('product_id', $product->id)->exists()
            : false;

        $card = (new ProductCardResource($product))->resolve();

        return $this->successResponse([
            'product' => array_merge($card, [
                'description' => $product->getTranslation('description'),
                'photos' => $photos,
                'video_provider' => $product->video_provider,
                'video_link' => $product->video_link,
                'unit' => $product->getTranslation('unit') ?: 'pc',
                'weight' => (float) ($product->weight ?? 0),
                'est_shipping_days' => (int) ($product->est_shipping_days ?? 2),
                'shipping_cost' => (float) ($product->shipping_cost ?? 0),
                'shipping_cost_formatted' => single_price((float) ($product->shipping_cost ?? 0)),
                'cash_on_delivery' => (bool) $product->cash_on_delivery,
                'warranty' => $product->warranty ? [
                    'text' => $product->warranty->getTranslation('text'),
                    'logo' => $product->warranty->logo ? uploaded_asset($product->warranty->logo) : null,
                ] : null,
                'category' => $product->main_category ? [
                    'id' => $product->main_category->id,
                    'name' => $product->main_category->getTranslation('name'),
                    'slug' => $product->main_category->slug,
                ] : null,
                'seller' => $product->added_by === 'seller' && $product->user?->shop ? [
                    'id' => $product->user->shop->id,
                    'user_id' => $product->user_id,
                    'name' => $product->user->shop->name,
                    'slug' => $product->user->shop->slug,
                    'logo' => $product->user->shop->logo ? uploaded_asset($product->user->shop->logo) : null,
                    'rating' => round((float) ($product->user->shop->rating ?? 0), 1),
                    'verification_status' => (bool) $product->user->shop->verification_status,
                ] : [
                    'id' => 0,
                    'user_id' => $product->user_id,
                    'name' => get_setting('website_name', 'ecomerceNext'),
                    'slug' => null,
                    'logo' => static_asset('assets/img/ecomercenext-logo.png'),
                    'rating' => 5.0,
                    'verification_status' => true,
                ],
                'choice_options' => $choiceOptions,
                'colors' => $colors,
                'stocks' => $stocks,
                'fitments' => $fitments,
                'vehicle_match' => $vehicleMatch,
                'in_wishlist' => $inWishlist,
                'meta_title' => $product->meta_title ?: $product->getTranslation('name'),
                'meta_description' => $product->meta_description ?: strip_tags((string) $product->getTranslation('description')),
                'meta_keywords' => (string) ($product->meta_keywords ?? ''),
                'meta_image' => $card['thumbnail'] ?? null,
            ]),
            'reviews' => $reviews,
            'queries' => $queries,
            'related_products' => ProductCardResource::collection($related)->resolve(),
        ], 'Product details retrieved successfully');
    }

    public function variantPrice(string $slug, Request $request)
    {
        $product = filter_products(Product::with(['stocks.wholesalePrices', 'taxes']))
            ->where('slug', $slug)
            ->firstOrFail();
        $qty = max(1, (int) $request->input('quantity', 1));
        $variant = (string) $request->input('variant', '');

        $stock = $variant !== ''
            ? $product->stocks->where('variant', $variant)->first()
            : $product->stocks->first();

        if (!$stock) {
            return $this->errorResponse(translate('Selected variation is unavailable.'), 404);
        }

        $pricing = \App\Services\PricingService::resolve($product, $stock, $qty, $request->user());
        $unitPrice = $pricing['unit_price'];

        return $this->successResponse([
            'variant' => $stock->variant,
            'sku' => $stock->sku,
            'qty' => (int) $stock->qty,
            'in_stock' => (int) $stock->qty > 0 || !($product->stock_tracking ?? true),
            'unit_price' => $unitPrice,
            'unit_price_formatted' => single_price($unitPrice),
            'old_price' => $pricing['retail_base_price'],
            'old_price_formatted' => single_price($pricing['retail_base_price']),
            'base_unit_price' => $pricing['base_unit_price'],
            'has_discount' => $pricing['has_discount'],
            'discount_pct' => $pricing['discount_pct'],
            'discount_source' => $pricing['discount_source'],
            'is_wholesale_tier' => $pricing['is_wholesale_tier'],
            'matched_tier' => $pricing['matched_tier'],
            'b2b_discount_percent' => $pricing['b2b_discount_percent'],
            'total_price' => round($unitPrice * $qty, 2),
            'total_price_formatted' => single_price($unitPrice * $qty),
        ]);
    }

    public function compareList()
    {
        $ids = array_values(array_map('intval', (array) Session::get('compare', [])));
        $products = !empty($ids)
            ? Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'main_category.category_translations', 'stocks.wholesalePrices', 'vehicle_fitments.make'])
                ->whereIn('id', $ids)->get()
            : collect();

        return $this->successResponse([
            'ids' => $ids,
            'products' => $products->map(function ($p) {
                $card = (new ProductCardResource($p))->resolve();
                return array_merge($card, [
                    'category' => $p->main_category?->getTranslation('name'),
                    'weight' => (float) ($p->weight ?? 0),
                    'fitments_count' => $p->vehicle_fitments->count(),
                    'makes' => $p->vehicle_fitments->pluck('make.name')->filter()->unique()->values(),
                ]);
            })->values(),
        ]);
    }

    public function toggleCompare(Request $request)
    {
        $validated = $request->validate(['product_id' => ['required', 'integer', 'exists:products,id']]);
        $ids = array_values(array_map('intval', (array) Session::get('compare', [])));
        $pid = (int) $validated['product_id'];

        if (in_array($pid, $ids, true)) {
            $ids = array_values(array_diff($ids, [$pid]));
            $added = false;
        } else {
            if (count($ids) >= 4) {
                array_shift($ids);
            }
            $ids[] = $pid;
            $added = true;
        }

        Session::put('compare', $ids);

        return $this->successResponse([
            'added' => $added,
            'ids' => $ids,
            'count' => count($ids),
        ], $added ? translate('Added to comparison list.') : translate('Removed from comparison list.'));
    }

    public function resetCompare()
    {
        Session::forget('compare');
        return $this->successResponse(['ids' => [], 'count' => 0], translate('Comparison list cleared.'));
    }

    public function submitQuery(string $slug, Request $request)
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $product = Product::where('slug', $slug)->firstOrFail();
        $query = ProductQuery::create([
            'customer_id' => $request->user()->id,
            'seller_id' => $product->user_id,
            'product_id' => $product->id,
            'question' => $validated['question'],
        ]);

        return $this->successResponse([
            'id' => $query->id,
            'question' => $query->question,
            'reply' => null,
            'user_name' => $request->user()->name,
            'created_at' => optional($query->created_at)->toIso8601String(),
        ], translate('Your question has been submitted.'), 201);
    }
}
