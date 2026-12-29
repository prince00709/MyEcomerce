<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BrandResource;
use App\Http\Resources\Api\V1\CategoryResource;
use App\Http\Resources\Api\V1\ProductCardResource;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Blog;
use App\Models\Contact;
use App\Models\FlashDeal;
use App\Models\Page;
use App\Models\Shop;
use App\Models\Subscriber;
use App\Services\CmsHtmlSanitizer;
use App\Services\HomepageService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;

class HomepageController extends Controller
{
    use ApiResponseTrait;

    public function index(HomepageService $homepageService)
    {
        $isAr = App::getLocale() === 'sa' || str_starts_with(App::getLocale(), 'ar');

        $sections = $homepageService->getSections()->map(function ($section) use ($homepageService, $isAr) {
            $rawData = $homepageService->resolveSectionData($section);
            $serialized = $this->serializeSectionData($section->key, $rawData, $isAr);

            return [
                'id' => $section->id,
                'key' => $section->key,
                'sort_order' => (int) $section->sort_order,
                'title' => $section->localizedTitle(),
                'subtitle' => $section->localizedSubtitle(),
                'badge' => $isAr ? ($section->badge_ar ?: $section->badge_en) : ($section->badge_en ?: $section->badge_ar),
                'config' => \App\Services\ContentTranslations::fillJson($section->config ?? []),
                'data' => $serialized,
            ];
        })->values();

        $homePage = Page::where('type', 'home_page')->first();
        $rawHomeSettings = get_setting('website_homepage_settings');
        $homeSettings = is_string($rawHomeSettings) ? (json_decode($rawHomeSettings, true) ?: []) : (is_array($rawHomeSettings) ? $rawHomeSettings : []);
        $seoTitle = $isAr
            ? ($homeSettings['home_meta_title_ar'] ?? $homePage?->meta_title ?? $homePage?->getTranslation('title') ?? null)
            : ($homePage?->meta_title ?: ($homeSettings['home_meta_title_en'] ?? $homePage?->getTranslation('title') ?? null));
        $seoDesc = $isAr
            ? ($homeSettings['home_meta_description_ar'] ?? $homePage?->meta_description ?? null)
            : ($homePage?->meta_description ?: ($homeSettings['home_meta_description_en'] ?? null));

        $activeCoupons = \App\Services\ModuleManager::isEnabled('coupons')
            ? \App\Models\Coupon::where('status', 1)
                ->where(function ($q) {
                    $q->whereNull('end_date')->orWhere('end_date', '>=', time());
                })
                ->orderByDesc('id')
                ->limit(6)
                ->get()
                ->map(function ($c) {
                    $details = is_string($c->details) ? (json_decode($c->details, true) ?: []) : [];
                    return [
                        'id' => (int) $c->id,
                        'code' => (string) $c->code,
                        'discount' => (float) $c->discount,
                        'discount_type' => (string) ($c->discount_type ?: 'percent'),
                        'min_buy' => (float) ($details['min_buy'] ?? 0),
                        'max_discount' => (float) ($details['max_discount'] ?? 0),
                        'end_date' => $c->end_date ? date('Y-m-d', (int) $c->end_date) : null,
                    ];
                })->values()
            : collect();

        return $this->successResponse([
            'sections' => $sections,
            'active_coupons' => $activeCoupons,
            'seo' => [
                'title' => $seoTitle ?: null,
                'description' => $seoDesc ?: null,
                'keywords' => $homePage?->keywords ?: null,
                'image' => $homePage?->meta_image ? resolve_media_setting_url($homePage->meta_image) : null,
            ],
        ], 'Homepage retrieved successfully');
    }

    protected function serializeSectionData(string $key, array $data, bool $isAr): array
    {
        switch ($key) {
            case 'hero':
                $slides = collect($data['slides'] ?? [])->map(function ($slide) use ($isAr) {
                    if (App::getLocale() === 'bd') {
                        $slide = \App\Services\ContentTranslations::fillJson((array) $slide);
                        foreach (['badge', 'title', 'desc', 'cta1_label', 'cta2_label'] as $field) {
                            $slide[$field . '_en'] = !empty($slide[$field . '_bd']) ? $slide[$field . '_bd'] : ($slide[$field . '_en'] ?? '');
                        }
                    }
                    return [
                        'badge' => $isAr ? ($slide['badge_ar'] ?? $slide['badge_en'] ?? '') : ($slide['badge_en'] ?? $slide['badge_ar'] ?? ''),
                        'title' => $isAr ? ($slide['title_ar'] ?? $slide['title_en'] ?? '') : ($slide['title_en'] ?? $slide['title_ar'] ?? ''),
                        'desc' => $isAr ? ($slide['desc_ar'] ?? $slide['desc_en'] ?? '') : ($slide['desc_en'] ?? $slide['desc_ar'] ?? ''),
                        'cta1_label' => $isAr ? ($slide['cta1_label_ar'] ?? $slide['cta1_label_en'] ?? '') : ($slide['cta1_label_en'] ?? $slide['cta1_label_ar'] ?? ''),
                        'cta1_url' => $slide['cta1_url'] ?? '/search',
                        'cta2_label' => $isAr ? ($slide['cta2_label_ar'] ?? $slide['cta2_label_en'] ?? '') : ($slide['cta2_label_en'] ?? $slide['cta2_label_ar'] ?? ''),
                        'cta2_url' => $slide['cta2_url'] ?? '/categories',
                        'image' => !empty($slide['image']) ? uploaded_asset($slide['image']) : null,
                    ];
                })->values();

                return [
                    'slides' => $slides,
                    'stats' => $data['stats'] ?? ['parts_count' => 0, 'makes_count' => 0, 'brands_count' => 0],
                ];

            case 'categories':
                $counts = $data['categoryCounts'] ?? collect();
                $categories = collect($data['categories'] ?? [])->map(function ($cat) use ($counts) {
                    $cat->products_count_custom = (int) ($counts[$cat->id] ?? 0);
                    return (new CategoryResource($cat))->resolve();
                })->values();
                return ['categories' => $categories];

            case 'vehicle_manufacturers':
                $fitmentCounts = $data['fitmentCounts'] ?? collect();
                $makes = collect($data['makes'] ?? [])->map(fn ($m) => [
                    'id' => $m->id,
                    'name' => $m->name,
                    'slug' => $m->slug,
                    'logo' => $m->logo
                        ? (is_numeric($m->logo)
                            ? uploaded_asset($m->logo)
                            : (str_starts_with((string) $m->logo, 'http') ? $m->logo : my_asset($m->logo)))
                        : null,
                    'parts_count' => (int) ($fitmentCounts[$m->id] ?? 0),
                ])->values();
                return ['makes' => $makes];

            case 'vehicle_finder':
                $makes = collect($data['vehicle_makes'] ?? [])->map(fn ($m) => [
                    'id' => $m->id,
                    'name' => $m->name,
                    'slug' => $m->slug,
                    'logo' => $m->logo
                        ? (is_numeric($m->logo)
                            ? uploaded_asset($m->logo)
                            : (str_starts_with((string) $m->logo, 'http') ? $m->logo : my_asset($m->logo)))
                        : null,
                ])->values();
                return ['vehicle_makes' => $makes];

            case 'featured_products':
            case 'best_selling':
            case 'new_arrivals':
                return [
                    'products' => ProductCardResource::collection($data['products'] ?? collect())->resolve(),
                ];

            case 'wholesale_deals':
                $flashDeal = $data['flashDeal'] ?? null;
                $bannerUrl = $flashDeal && $flashDeal->banner
                    ? (is_numeric($flashDeal->banner) ? uploaded_asset($flashDeal->banner) : (string) $flashDeal->banner)
                    : null;
                return [
                    'flash_deal' => $flashDeal ? [
                        'id' => (int) $flashDeal->id,
                        'title' => $flashDeal->getTranslation('title'),
                        'slug' => $flashDeal->slug,
                        'start_date' => (int) $flashDeal->start_date,
                        'end_date' => (int) $flashDeal->end_date,
                        'background_color' => (string) ($flashDeal->background_color ?: '#111827'),
                        'text_color' => (string) ($flashDeal->text_color ?: 'white'),
                        'banner' => $bannerUrl,
                    ] : null,
                    'products' => ProductCardResource::collection($data['products'] ?? collect())->resolve(),
                ];

            case 'category_product_showcase':
                $showcases = collect($data['showcases'] ?? [])->map(function ($item) {
                    $banner = trim((string) ($item['banner_image'] ?? ''));
                    if ($banner !== '' && is_numeric($banner)) {
                        $banner = (string) uploaded_asset($banner);
                    }
                    return [
                        'category' => (new CategoryResource($item['category']))->resolve(),
                        'design_style' => (string) ($item['design_style'] ?? 'editorial_split'),
                        'accent_color' => (string) ($item['accent_color'] ?? '#4F46E5'),
                        'banner_image' => $banner ?: null,
                        'tagline' => (string) ($item['tagline'] ?? ''),
                        'product_limit' => (int) ($item['product_limit'] ?? 8),
                        'products' => ProductCardResource::collection($item['products'] ?? collect())->resolve(),
                    ];
                })->values();
                return ['showcases' => $showcases];

            case 'wholesale_products':
                $wsBanner = trim((string) ($data['banner_image'] ?? ''));
                if ($wsBanner !== '' && is_numeric($wsBanner)) {
                    $wsBanner = (string) uploaded_asset($wsBanner);
                }
                return [
                    'banner_image' => $wsBanner ?: null,
                    'products' => ProductCardResource::collection($data['products'] ?? collect())->resolve(),
                ];

            case 'group_products':
                $gpBanner = trim((string) ($data['banner_image'] ?? ''));
                if ($gpBanner !== '' && is_numeric($gpBanner)) {
                    $gpBanner = (string) uploaded_asset($gpBanner);
                }
                $gpController = app(GroupProductController::class);
                $user = request()->user();
                $bundles = collect($data['bundles'] ?? [])->map(fn ($gp) => $gpController->formatCard($gp, $user))->values()->all();
                return [
                    'banner_image' => $gpBanner ?: null,
                    'bundles' => $bundles,
                ];

            case 'parts_manufacturers':
                $counts = $data['brandCounts'] ?? collect();
                $brands = collect($data['brands'] ?? [])->map(function ($b) use ($counts) {
                    $b->products_count_custom = (int) ($counts[$b->id] ?? 0);
                    return (new BrandResource($b))->resolve();
                })->values();
                return ['brands' => $brands];

            case 'why_ecomercenext':
                $pillars = collect($data['pillars'] ?? [])->map(function ($p) use ($isAr) {
                    if (App::getLocale() === 'bd') {
                        $p = \App\Services\ContentTranslations::fillJson((array) $p);
                        foreach (['title', 'desc'] as $field) {
                            $p[$field . '_en'] = !empty($p[$field . '_bd']) ? $p[$field . '_bd'] : ($p[$field . '_en'] ?? '');
                        }
                    }
                    return [
                        'icon' => $p['icon'] ?? 'shield-check',
                        'title' => $isAr ? ($p['title_ar'] ?? $p['title_en'] ?? '') : ($p['title_en'] ?? $p['title_ar'] ?? ''),
                        'desc' => $isAr ? ($p['desc_ar'] ?? $p['desc_en'] ?? '') : ($p['desc_en'] ?? $p['desc_ar'] ?? ''),
                    ];
                })->values();
                return ['pillars' => $pillars];

            case 'testimonials':
                $items = collect($data['testimonials'] ?? [])->map(fn ($t) => [
                    'id' => $t->id,
                    'author_name' => $t->getLocalized('author_name'),
                    'company' => $t->getLocalized('company'),
                    'role' => $t->getLocalized('role'),
                    'quote' => $t->getLocalized('quote'),
                    'rating' => (int) $t->rating,
                    'avatar' => $t->avatar ? uploaded_asset($t->avatar) : null,
                ])->values();
                return ['testimonials' => $items];

            case 'partners':
                $items = collect($data['partners'] ?? [])->map(fn ($p) => [
                    'id' => $p->id,
                    'name' => $p->localizedName(),
                    'logo' => $p->logo
                        ? (is_numeric($p->logo)
                            ? uploaded_asset($p->logo)
                            : (str_starts_with((string) $p->logo, '/') || str_starts_with((string) $p->logo, 'http')
                                ? $p->logo
                                : my_asset($p->logo)))
                        : null,
                    'url' => $p->url,
                ])->values();
                return ['partners' => $items];

            default:
                return $data;
        }
    }

    public function subscribe(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:190'],
        ]);

        if (Subscriber::where('email', $validated['email'])->exists()) {
            return $this->successResponse(null, translate('You are already subscribed to our newsletter.'));
        }

        Subscriber::create(['email' => $validated['email']]);
        return $this->successResponse(null, translate('You have subscribed successfully.'), 201);
    }

    public function contact(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'email' => ['required', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:40'],
            'content' => ['required', 'string', 'max:3000'],
        ]);

        Contact::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'content' => $validated['content'],
        ]);

        return $this->successResponse(null, translate('Your message has been sent. Our team will get back to you soon.'), 201);
    }

    public function page(string $slug)
    {
        $page = Page::where('slug', $slug)->firstOrFail();
        $styleConfig = null;
        if (!empty($page->style_config)) {
            $decoded = is_string($page->style_config) ? json_decode($page->style_config, true) : $page->style_config;
            if (is_array($decoded)) {
                $styleConfig = $decoded;
            }
        }

        return $this->successResponse([
            'id' => $page->id,
            'type' => $page->type,
            'slug' => $page->slug,
            'title' => $page->getTranslation('title'),
            'content' => CmsHtmlSanitizer::clean($page->getTranslation('content')),
            'meta_title' => $page->meta_title ?: $page->getTranslation('title'),
            'meta_description' => $page->meta_description,
            'keywords' => $page->keywords,
            'meta_image' => resolve_media_setting_url($page->meta_image),
            'style_config' => $styleConfig,
            'updated_at' => optional($page->updated_at)->toIso8601String(),
        ], 'Page retrieved successfully');
    }

    public function blogs(Request $request)
    {
        $query = Blog::with(['category'])->where('status', 1);
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('title', 'like', "%{$s}%")->orWhere('short_description', 'like', "%{$s}%");
            });
        }
        if ($request->filled('category')) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $request->category));
        }
        $blogs = $query->orderByDesc('is_featured')->orderByDesc('created_at')->paginate(min(24, max(6, (int) $request->input('per_page', 12))));

        $resolveBanner = static function ($raw): ?string {
            $val = trim((string) ($raw ?? ''));
            if ($val === '') return null;
            if (is_numeric($val)) return uploaded_asset($val);
            return $val;
        };

        $items = $blogs->getCollection()->map(function ($b) use ($resolveBanner) {
            $words = str_word_count(strip_tags((string) ($b->description ?: $b->short_description ?: '')));
            return [
                'id' => (int) $b->id,
                'title' => (string) $b->title,
                'slug' => (string) $b->slug,
                'short_description' => (string) ($b->short_description ?? ''),
                'banner' => $resolveBanner($b->banner),
                'tags' => array_values(array_filter(array_map('trim', explode(',', (string) ($b->tags ?? ''))))),
                'is_featured' => (bool) ($b->is_featured ?? false),
                'reading_time_mins' => max(1, (int) ceil($words / 200)),
                'category' => $b->category ? ['id' => (int) $b->category->id, 'name' => (string) $b->category->category_name, 'slug' => (string) $b->category->slug] : null,
                'created_at' => optional($b->created_at)->toIso8601String(),
            ];
        })->values();

        return $this->paginatedResponse($blogs, $items, 'Blogs retrieved successfully');
    }

    public function blogDetail(string $slug)
    {
        $blog = Blog::with(['category'])->where('slug', $slug)->where('status', 1)->firstOrFail();
        $resolveBanner = static function ($raw): ?string {
            $val = trim((string) ($raw ?? ''));
            if ($val === '') return null;
            if (is_numeric($val)) return uploaded_asset($val);
            return $val;
        };
        $words = str_word_count(strip_tags((string) ($blog->description ?: $blog->short_description ?: '')));

        $recent = Blog::with('category')->where('status', 1)->where('id', '!=', $blog->id)->latest()->limit(4)->get()->map(fn ($b) => [
            'id' => (int) $b->id,
            'title' => (string) $b->title,
            'slug' => (string) $b->slug,
            'short_description' => (string) ($b->short_description ?? ''),
            'banner' => $resolveBanner($b->banner),
            'category' => $b->category ? ['id' => (int) $b->category->id, 'name' => (string) $b->category->category_name, 'slug' => (string) $b->category->slug] : null,
            'created_at' => optional($b->created_at)->toIso8601String(),
        ]);

        return $this->successResponse([
            'blog' => [
                'id' => (int) $blog->id,
                'title' => (string) $blog->title,
                'slug' => (string) $blog->slug,
                'short_description' => (string) ($blog->short_description ?? ''),
                'description' => CmsHtmlSanitizer::clean((string) ($blog->description ?? '')),
                'banner' => $resolveBanner($blog->banner),
                'tags' => array_values(array_filter(array_map('trim', explode(',', (string) ($blog->tags ?? ''))))),
                'is_featured' => (bool) ($blog->is_featured ?? false),
                'reading_time_mins' => max(1, (int) ceil($words / 200)),
                'meta_title' => $blog->meta_title ?: $blog->title,
                'meta_description' => $blog->meta_description ?: $blog->short_description,
                'category' => $blog->category ? ['id' => (int) $blog->category->id, 'name' => (string) $blog->category->category_name, 'slug' => (string) $blog->category->slug] : null,
                'created_at' => optional($blog->created_at)->toIso8601String(),
            ],
            'recent' => $recent,
        ], 'Blog retrieved successfully');
    }

    public function flashDeals()
    {
        $deals = FlashDeal::with(['flash_deal_products.product.thumbnail'])
            ->where('status', 1)
            ->where('end_date', '>=', now()->timestamp)
            ->orderByDesc('featured')
            ->orderByDesc('id')
            ->get()
            ->map(function ($d) {
                $bannerVal = trim((string) ($d->banner ?? ''));
                $banner = $bannerVal === '' ? null : (is_numeric($bannerVal) ? uploaded_asset($bannerVal) : $bannerVal);
                $fdProds = $d->flash_deal_products;
                $maxPct = $fdProds->where('discount_type', 'percent')->max('discount');
                $previewImages = $fdProds->map(fn ($fp) => $fp->product?->thumbnail?->file_name ? my_asset($fp->product->thumbnail->file_name) : null)
                    ->filter()->take(4)->values();
                return [
                    'id' => (int) $d->id,
                    'title' => $d->getTranslation('title'),
                    'slug' => (string) $d->slug,
                    'banner' => $banner,
                    'background_color' => (string) ($d->background_color ?: '#111827'),
                    'text_color' => (string) ($d->text_color ?: 'white'),
                    'featured' => (bool) $d->featured,
                    'start_date' => (int) $d->start_date,
                    'end_date' => (int) $d->end_date,
                    'products_count' => $fdProds->count(),
                    'max_discount_pct' => $maxPct ? (float) $maxPct : null,
                    'preview_images' => $previewImages,
                ];
            });

        return $this->successResponse($deals, 'Flash deals retrieved successfully');
    }

    public function flashDealDetail(string $slug)
    {
        $deal = FlashDeal::with([
            'flash_deal_products.product.stocks.wholesalePrices',
            'flash_deal_products.product.brand',
            'flash_deal_products.product.main_category',
            'flash_deal_products.product.thumbnail',
        ])
            ->where('slug', $slug)
            ->where('status', 1)
            ->firstOrFail();

        $bannerVal = trim((string) ($deal->banner ?? ''));
        $banner = $bannerVal === '' ? null : (is_numeric($bannerVal) ? uploaded_asset($bannerVal) : $bannerVal);

        $products = $deal->flash_deal_products
            ->pluck('product')
            ->filter(fn ($p) => $p && $p->published && $p->approved)
            ->values();

        // Fallback to discounted products if no specific flash_deal_products attached yet
        if ($products->isEmpty()) {
            $products = filter_products(
                \App\Models\Product::with(['product_translations', 'thumbnail', 'brand', 'main_category', 'taxes', 'stocks.wholesalePrices'])
            )->where(function ($q) {
                $q->where('discount', '>', 0)->orWhere('todays_deal', 1);
            })->orderByDesc('discount')->limit(24)->get();
        }

        $categories = $products
            ->map(fn ($p) => $p->main_category ? ['id' => (int) $p->main_category->id, 'name' => (string) $p->main_category->getTranslation('name')] : null)
            ->filter()
            ->unique('id')
            ->values();

        $brands = $products
            ->map(fn ($p) => $p->brand ? ['id' => (int) $p->brand->id, 'name' => (string) $p->brand->getTranslation('name')] : null)
            ->filter()
            ->unique('id')
            ->values();

        $serialized = ProductCardResource::collection($products)->resolve();
        $prices = collect($serialized)->pluck('price')->map(fn ($v) => (float) $v)->filter();

        return $this->successResponse([
            'deal' => [
                'id' => (int) $deal->id,
                'title' => $deal->getTranslation('title'),
                'slug' => (string) $deal->slug,
                'banner' => $banner,
                'background_color' => (string) ($deal->background_color ?: '#111827'),
                'text_color' => (string) ($deal->text_color ?: 'white'),
                'featured' => (bool) $deal->featured,
                'start_date' => (int) $deal->start_date,
                'end_date' => (int) $deal->end_date,
            ],
            'facets' => [
                'categories' => $categories,
                'brands' => $brands,
                'min_price' => $prices->isNotEmpty() ? floor($prices->min()) : 0,
                'max_price' => $prices->isNotEmpty() ? ceil($prices->max()) : 0,
            ],
            'products' => $serialized,
        ], 'Flash deal retrieved successfully');
    }

    public function sellers(Request $request)
    {
        $shops = Shop::with('user')
            ->whereHas('user', fn ($q) => $q->where('banned', 0))
            ->where('verification_status', 1)
            ->orderByDesc('rating')
            ->paginate(min(24, max(6, (int) $request->input('per_page', 12))));

        $items = $shops->getCollection()->map(fn ($s) => [
            'id' => $s->id,
            'user_id' => $s->user_id,
            'name' => $s->name,
            'slug' => $s->slug,
            'logo' => $s->logo ? uploaded_asset($s->logo) : null,
            'address' => $s->address,
            'rating' => round((float) ($s->rating ?? 0), 1),
            'num_of_reviews' => (int) ($s->num_of_reviews ?? 0),
            'verification_status' => (bool) $s->verification_status,
        ])->values();

        return $this->paginatedResponse($shops, $items, 'Sellers retrieved successfully');
    }

    public function shopDetail(string $slug, Request $request)
    {
        $shop = Shop::with('user')->where('slug', $slug)->firstOrFail();
        $productsQuery = filter_products(
            \App\Models\Product::with(['product_translations', 'thumbnail', 'brand.brand_translations', 'taxes', 'stocks.wholesalePrices'])
                ->where('user_id', $shop->user_id)
        );

        $sort = $request->input('sort_by', 'newest');
        match ($sort) {
            'price-asc' => $productsQuery->orderBy('unit_price', 'asc'),
            'price-desc' => $productsQuery->orderBy('unit_price', 'desc'),
            'best-selling' => $productsQuery->orderByDesc('num_of_sale'),
            default => $productsQuery->orderByDesc('id'),
        };

        $products = $productsQuery->paginate(min(36, max(8, (int) $request->input('per_page', 16))));

        return $this->successResponse([
            'shop' => [
                'id' => $shop->id,
                'user_id' => $shop->user_id,
                'name' => $shop->name,
                'slug' => $shop->slug,
                'logo' => $shop->logo ? uploaded_asset($shop->logo) : null,
                'sliders' => $shop->sliders ? collect(explode(',', $shop->sliders))->filter()->map(fn ($id) => uploaded_asset($id))->values() : [],
                'address' => $shop->address,
                'phone' => $shop->phone,
                'rating' => round((float) ($shop->rating ?? 0), 1),
                'num_of_reviews' => (int) ($shop->num_of_reviews ?? 0),
                'verification_status' => (bool) $shop->verification_status,
                'meta_title' => $shop->meta_title ?: $shop->name,
                'meta_description' => $shop->meta_description,
            ],
            'products' => ProductCardResource::collection($products->getCollection())->resolve(),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
            ],
        ], 'Shop retrieved successfully');
    }

    public function seoSitemap()
    {
        return $this->successResponse([
            'categories' => \App\Models\Category::where('featured', 1)->pluck('slug')->values(),
            'brands' => \App\Models\Brand::where('top', 1)->pluck('slug')->values(),
            'products' => \App\Models\Product::where('published', 1)->where('approved', 1)->pluck('slug')->values(),
            'blogs' => Blog::where('status', 1)->pluck('slug')->values(),
            'shops' => Shop::where('verification_status', 1)->pluck('slug')->values(),
            'pages' => Page::pluck('slug')->values(),
        ], 'Sitemap slugs retrieved');
    }
}
