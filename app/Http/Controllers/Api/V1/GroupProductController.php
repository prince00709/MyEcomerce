<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Cart;
use App\Models\Category;
use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\GroupProductSlotItem;
use App\Services\GroupProductService;
use App\Services\StockService;
use App\Services\TaxCalculator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;

class GroupProductController extends Controller
{
    use ApiResponseTrait;

    public function __construct(
        private readonly GroupProductService $service,
        private readonly StockService $stockService,
    ) {
    }

    public function index(Request $request)
    {
        $query = GroupProduct::with([
            'category.category_translations',
            'slots.slotItems.product.stocks.wholesalePrices',
            'slots.slotItems.product.taxes',
        ])->where('published', 1)->where('active', 1);

        if ($request->filled('keyword') || $request->filled('search')) {
            $kw = trim((string) ($request->input('keyword') ?? $request->input('search')));
            $query->where(fn ($q) => $q->where('name', 'like', "%{$kw}%")->orWhere('description', 'like', "%{$kw}%"));
        }

        if ($request->filled('category')) {
            $catVal = $request->input('category');
            $cat = Category::where('slug', $catVal)->orWhere('id', $catVal)->first();
            if ($cat) {
                $query->where('category_id', $cat->id);
            }
        }

        if ($request->boolean('featured')) {
            $query->where('featured', 1);
        }

        $sort = (string) $request->input('sort', 'newest');
        if ($sort === 'price_asc') {
            $query->orderByRaw('COALESCE(bundle_price, 999999999) ASC')->orderByDesc('id');
        } elseif ($sort === 'price_desc') {
            $query->orderByRaw('COALESCE(bundle_price, 0) DESC')->orderByDesc('id');
        } else {
            $query->orderByDesc('featured')->orderByDesc('id');
        }

        $perPage = min(36, max(4, (int) $request->integer('per_page', 12)));
        $paged = $query->paginate($perPage);

        $items = $paged->getCollection()->map(fn (GroupProduct $gp) => $this->formatCard($gp, $request->user()))->values();

        return $this->paginatedResponse($paged, $items, 'Bundles retrieved successfully');
    }

    public function show(string $slug, Request $request)
    {
        $gp = GroupProduct::with([
            'category.category_translations',
            'slots.slotItems.product.product_translations',
            'slots.slotItems.product.stocks.wholesalePrices',
            'slots.slotItems.product.taxes',
        ])->where('slug', $slug)->where('published', 1)->where('active', 1)->firstOrFail();

        $preview = $this->service->defaultPreview($gp, $request->user());

        $slots = $gp->slots->map(function (GroupProductSlot $slot) {
            return [
                'id' => (int) $slot->id,
                'name' => (string) $slot->name,
                'min_qty' => (int) ($slot->min_qty ?? 1),
                'max_qty' => (int) ($slot->max_qty ?? 1),
                'is_required' => (bool) ($slot->is_required ?? true),
                'allow_duplicates' => (bool) ($slot->allow_duplicates ?? false),
                'discount_type' => (string) ($slot->discount_type ?? 'none'),
                'discount_value' => (float) ($slot->discount_value ?? 0),
                'is_free' => (bool) $slot->is_free,
                'items' => $slot->slotItems->filter(fn (GroupProductSlotItem $si) => $si->product !== null)->map(function (GroupProductSlotItem $si) {
                    $p = $si->product;
                    $stocks = $p->stocks->map(function ($s) use ($p) {
                        $tracked = $this->stockService->isTrackingActive($p);
                        $avail = $tracked ? $this->stockService->availableQty($s) : 999;
                        return [
                            'id' => (int) $s->id,
                            'variant' => (string) ($s->variant ?? ''),
                            'label' => $s->variant !== '' ? (string) $s->variant : 'Default',
                            'sku' => $s->sku,
                            'price' => (float) $s->price,
                            'price_formatted' => single_price((float) $s->price),
                            'available_qty' => $tracked ? $avail : null,
                            'in_stock' => !$tracked || $avail > 0,
                            'image' => $s->image ? uploaded_asset($s->image) : null,
                        ];
                    })->values();

                    return [
                        'slot_item_id' => (int) $si->id,
                        'product_id' => (int) $p->id,
                        'name' => (string) $p->getTranslation('name'),
                        'slug' => (string) $p->slug,
                        'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : static_asset('assets/img/placeholder.jpg'),
                        'pinned_stock_id' => $si->product_stock_id ? (int) $si->product_stock_id : null,
                        'override_price' => $si->override_price !== null ? (float) $si->override_price : null,
                        'unit_price' => (float) ($si->override_price ?? $p->stocks->first()?->price ?? $p->unit_price),
                        'unit_price_formatted' => single_price((float) ($si->override_price ?? $p->stocks->first()?->price ?? $p->unit_price)),
                        'in_stock' => $stocks->contains('in_stock', true),
                        'stocks' => $stocks,
                    ];
                })->values(),
            ];
        })->values();

        return $this->successResponse([
            'bundle' => array_merge($this->formatCard($gp, $request->user()), [
                'description' => $gp->description ?? '',
                'meta_title' => $gp->meta_title ?: $gp->name,
                'meta_description' => $gp->meta_description ?: strip_tags((string) $gp->description),
                'refundable' => (bool) $gp->refundable,
                'has_discount' => (bool) $gp->has_discount,
                'discount_amount' => (float) ($gp->discount_amount ?? 0),
                'discount_type' => $gp->discount_type ?: 'percentage',
            ]),
            'slots' => $slots,
            'default_preview' => $preview,
        ]);
    }

    public function price(string $slug, Request $request)
    {
        $gp = GroupProduct::where('slug', $slug)->where('published', 1)->where('active', 1)->firstOrFail();
        $validated = $request->validate([
            'selections' => ['required', 'array', 'min:1'],
            'selections.*.slot_id' => ['required', 'integer'],
            'selections.*.product_id' => ['required', 'integer'],
            'selections.*.product_stock_id' => ['nullable', 'integer'],
            'selections.*.variation' => ['nullable', 'string'],
            'selections.*.qty' => ['nullable', 'integer', 'min:1'],
        ]);

        $eval = $this->service->evaluateSelection($gp, $validated['selections'], $request->user(), false);

        return $this->successResponse($eval);
    }

    public function addToCart(Request $request)
    {
        $validated = $request->validate([
            'bundle_id' => ['required', 'integer', 'exists:group_products,id'],
            'selections' => ['required', 'array', 'min:1'],
            'selections.*.slot_id' => ['required', 'integer'],
            'selections.*.product_id' => ['required', 'integer'],
            'selections.*.product_stock_id' => ['nullable', 'integer'],
            'selections.*.variation' => ['nullable', 'string'],
            'selections.*.qty' => ['nullable', 'integer', 'min:1'],
        ]);

        $gp = GroupProduct::where('id', $validated['bundle_id'])
            ->where('published', 1)
            ->where('active', 1)
            ->firstOrFail();

        $eval = $this->service->evaluateSelection($gp, $validated['selections'], $request->user(), true);

        $user = $request->user();
        $userId = $user?->id;
        $tempUserId = null;
        if (!$userId) {
            $tempUserId = Session::get('temp_user_id');
            if (!$tempUserId) {
                $tempUserId = 'guest_' . Str::random(24);
                Session::put('temp_user_id', $tempUserId);
            }
        }

        $comboHash = substr(md5($gp->id . '|' . microtime(true) . '|' . Str::random(8)), 0, 32);

        DB::transaction(function () use ($gp, $eval, $userId, $tempUserId, $comboHash) {
            foreach ($eval['lines'] as $line) {
                $product = \App\Models\Product::with('taxes')->findOrFail($line['product_id']);
                $taxInfo = TaxCalculator::unitTax($product, (float) $line['unit_price']);

                Cart::create([
                    'owner_id' => (int) $line['owner_id'],
                    'user_id' => $userId,
                    'temp_user_id' => $tempUserId,
                    'product_id' => (int) $line['product_id'],
                    'group_product_id' => $gp->id,
                    'group_product_slot_id' => (int) $line['slot_id'],
                    'group_product_slot_combination_hash' => $comboHash,
                    'variation' => (string) ($line['variation'] ?? ''),
                    'price' => (float) $line['unit_price'],
                    'tax' => (float) ($taxInfo['tax_payable'] ?? 0),
                    'shipping_cost' => (float) ($product->shipping_cost ?? 0),
                    'shipping_type' => 'home_delivery',
                    'discount' => 0,
                    'quantity' => (int) $line['qty'],
                    'status' => 1,
                ]);
            }
        });

        $cartPayload = app(CartController::class)->buildCartPayload($request);
        return $this->successResponse([
            'bundle_hash' => $comboHash,
            'cart' => $cartPayload,
        ], translate('Bundle added to cart.'), 201);
    }

    public function removeFromCart(string $hash, Request $request)
    {
        $user = $request->user();
        $query = Cart::where('group_product_slot_combination_hash', $hash);
        if ($user) {
            $query->where('user_id', $user->id);
        } else {
            $tempId = Session::get('temp_user_id');
            if (!$tempId) {
                return $this->successResponse(app(CartController::class)->buildCartPayload($request));
            }
            $query->where('temp_user_id', $tempId);
        }
        $query->delete();

        return $this->successResponse(
            app(CartController::class)->buildCartPayload($request),
            translate('Bundle removed from cart.')
        );
    }

    public function formatCard(GroupProduct $gp, $user = null): array
    {
        $preview = $this->service->defaultPreview($gp, $user);
        $thumb = $gp->thumbnail_img
            ? (is_numeric($gp->thumbnail_img) ? uploaded_asset($gp->thumbnail_img) : (string) $gp->thumbnail_img)
            : ($gp->slots->first()?->slotItems->first()?->product?->thumbnail_img
                ? uploaded_asset($gp->slots->first()->slotItems->first()->product->thumbnail_img)
                : static_asset('assets/img/placeholder.jpg'));

        return [
            'id' => (int) $gp->id,
            'name' => (string) $gp->name,
            'slug' => (string) $gp->slug,
            'thumbnail' => $thumb,
            'category' => $gp->category ? [
                'id' => (int) $gp->category->id,
                'name' => (string) $gp->category->getTranslation('name'),
                'slug' => (string) $gp->category->slug,
            ] : null,
            'pricing_mode' => (string) ($gp->pricing_mode ?? 'sum_slots'),
            'deal_type' => (string) $gp->deal_type,
            'featured' => (bool) ($gp->featured ?? false),
            'slots_count' => $gp->slots->count(),
            'price' => $preview['bundle_total'],
            'price_formatted' => $preview['bundle_total_formatted'],
            'standalone_total' => $preview['standalone_total'],
            'standalone_total_formatted' => $preview['standalone_total_formatted'],
            'real_savings' => $preview['real_savings'],
            'real_savings_formatted' => $preview['real_savings_formatted'],
            'savings_pct' => $preview['savings_pct'],
            'has_savings' => $preview['real_savings'] > 0,
            'in_stock' => (bool) $preview['in_stock'],
        ];
    }
}
