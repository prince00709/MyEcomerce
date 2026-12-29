<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\Category;
use App\Models\GroupProduct;
use App\Models\GroupProductSlot;
use App\Models\GroupProductSlotItem;
use App\Models\OrderDetail;
use App\Models\Product;
use App\Services\GroupProductService;
use App\Services\HomepageService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminGroupProductController extends Controller
{
    use ApiResponseTrait;
    use ChecksAdminPermissions;

    public function __construct(private readonly GroupProductService $service)
    {
    }

    public function index(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products'])) {
            return $denied;
        }

        $query = GroupProduct::with([
            'category.category_translations',
            'slots.slotItems.product.stocks',
            'slots.slotItems.product.taxes',
        ])->latest();

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where(fn ($q) => $q->where('name', 'like', "%{$s}%")->orWhere('slug', 'like', "%{$s}%"));
        }
        if ($request->filled('published') && in_array((string) $request->published, ['0', '1'], true)) {
            $query->where('published', (int) $request->published);
        }

        $perPage = min(50, max(5, (int) $request->integer('per_page', 15)));
        $paged = $query->paginate($perPage);

        $items = $paged->getCollection()->map(function (GroupProduct $gp) {
            $preview = $this->service->defaultPreview($gp, null);
            return [
                'id' => (int) $gp->id,
                'name' => (string) $gp->name,
                'slug' => (string) $gp->slug,
                'description' => $gp->description,
                'category_id' => $gp->category_id ? (int) $gp->category_id : null,
                'category_name' => $gp->category?->getTranslation('name'),
                'thumbnail_img' => $gp->thumbnail_img,
                'thumbnail' => $gp->thumbnail_img ? (is_numeric($gp->thumbnail_img) ? uploaded_asset($gp->thumbnail_img) : (string) $gp->thumbnail_img) : null,
                'deal_type' => (string) $gp->deal_type,
                'pricing_mode' => (string) ($gp->pricing_mode ?? 'sum_slots'),
                'bundle_price' => $gp->bundle_price !== null ? (float) $gp->bundle_price : null,
                'has_discount' => (bool) $gp->has_discount,
                'discount_amount' => $gp->discount_amount !== null ? (float) $gp->discount_amount : 0,
                'discount_type' => $gp->discount_type ?: 'percentage',
                'published' => (bool) $gp->published,
                'featured' => (bool) ($gp->featured ?? false),
                'active' => (bool) $gp->active,
                'slots_count' => $gp->slots->count(),
                'preview_bundle_total' => $preview['bundle_total'],
                'preview_bundle_total_formatted' => $preview['bundle_total_formatted'],
                'preview_standalone_total' => $preview['standalone_total'],
                'preview_standalone_total_formatted' => $preview['standalone_total_formatted'],
                'preview_real_savings' => $preview['real_savings'],
                'preview_real_savings_formatted' => $preview['real_savings_formatted'],
                'preview_savings_pct' => $preview['savings_pct'],
                'costs_more_warning' => (bool) $preview['costs_more_warning'],
                'in_stock' => (bool) $preview['in_stock'],
            ];
        })->values();

        $summary = [
            'total' => GroupProduct::count(),
            'published' => GroupProduct::where('published', 1)->where('active', 1)->count(),
            'featured' => GroupProduct::where('featured', 1)->count(),
            'warnings' => $items->where('costs_more_warning', true)->count(),
        ];

        return $this->paginatedResponse($paged, $items, 'Group products loaded', ['summary' => $summary]);
    }

    public function meta(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products'])) {
            return $denied;
        }

        $categories = Category::with('category_translations')
            ->where('digital', 0)
            ->orderByDesc('order_level')
            ->orderBy('id')
            ->get()
            ->map(fn ($c) => [
                'id' => (int) $c->id,
                'name' => (string) $c->getTranslation('name'),
                'parent_id' => (int) $c->parent_id,
            ])->values();

        $products = Product::with(['product_translations', 'stocks'])
            ->where('published', 1)
            ->where('approved', 1)
            ->when(\Illuminate\Support\Facades\Schema::hasColumn('products', 'archived_at'), fn ($q) => $q->whereNull('archived_at'))
            ->orderBy('name')
            ->limit(250)
            ->get()
            ->map(fn (Product $p) => [
                'id' => (int) $p->id,
                'name' => (string) $p->getTranslation('name'),
                'added_by' => (string) $p->added_by,
                'user_id' => (int) $p->user_id,
                'unit_price' => (float) $p->unit_price,
                'unit_price_formatted' => single_price((float) $p->unit_price),
                'thumbnail' => $p->thumbnail_img ? uploaded_asset($p->thumbnail_img) : null,
                'current_stock' => (int) ($p->stocks->sum('qty') ?: $p->current_stock),
                'stocks' => $p->stocks->map(fn ($s) => [
                    'id' => (int) $s->id,
                    'variant' => (string) ($s->variant ?: 'Default'),
                    'sku' => $s->sku,
                    'price' => (float) $s->price,
                    'qty' => (int) $s->qty,
                ])->values(),
            ])->values();

        return $this->successResponse([
            'categories' => $categories,
            'products' => $products,
        ]);
    }

    public function show(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['view_products', 'edit_products'])) {
            return $denied;
        }

        $gp = GroupProduct::with([
            'category.category_translations',
            'slots.slotItems.product.stocks',
            'slots.slotItems.product.taxes',
        ])->findOrFail($id);

        return $this->successResponse($this->formatDetail($gp));
    }

    public function store(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }

        $validated = $this->validateRequest($request);
        $this->service->validateDefinition($validated);

        $gp = DB::transaction(function () use ($validated) {
            $slug = !empty($validated['slug'])
                ? Str::slug($validated['slug'])
                : Str::slug($validated['name']);
            if (GroupProduct::where('slug', $slug)->exists()) {
                $slug .= '-' . Str::lower(Str::random(5));
            }

            $gp = GroupProduct::create([
                'name' => $validated['name'],
                'slug' => $slug,
                'description' => $validated['description'] ?? null,
                'category_id' => $validated['category_id'] ?? null,
                'thumbnail_img' => $validated['thumbnail_img'] ?? null,
                'deal_type' => $validated['deal_type'] ?? 'custom',
                'pricing_mode' => $validated['pricing_mode'] ?? 'sum_slots',
                'buy_quantity' => (int) ($validated['buy_quantity'] ?? 1),
                'free_quantity' => (int) ($validated['free_quantity'] ?? 0),
                'has_discount' => !empty($validated['has_discount']),
                'discount_amount' => isset($validated['discount_amount']) ? (float) $validated['discount_amount'] : null,
                'discount_type' => $validated['discount_type'] ?? 'percentage',
                'discount_start_date' => !empty($validated['discount_start_date']) ? strtotime($validated['discount_start_date']) : null,
                'discount_end_date' => !empty($validated['discount_end_date']) ? strtotime($validated['discount_end_date']) : null,
                'bundle_price' => isset($validated['bundle_price']) ? (float) $validated['bundle_price'] : null,
                'refundable' => !empty($validated['refundable']),
                'published' => array_key_exists('published', $validated) ? (bool) $validated['published'] : true,
                'featured' => !empty($validated['featured']),
                'active' => array_key_exists('active', $validated) ? (bool) $validated['active'] : true,
                'meta_title' => $validated['meta_title'] ?? null,
                'meta_description' => $validated['meta_description'] ?? null,
            ]);

            $this->syncSlots($gp, $validated['slots']);

            return $gp;
        });

        HomepageService::clearCache();

        return $this->successResponse(
            $this->formatDetail($gp->fresh(['slots.slotItems.product.stocks', 'slots.slotItems.product.taxes', 'category'])),
            translate('Group product created successfully.'),
            201
        );
    }

    public function update(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }

        $gp = GroupProduct::findOrFail($id);
        $validated = $this->validateRequest($request, $gp->id);
        $this->service->validateDefinition($validated);

        DB::transaction(function () use ($gp, $validated) {
            $slug = !empty($validated['slug']) ? Str::slug($validated['slug']) : $gp->slug;
            if ($slug !== $gp->slug && GroupProduct::where('slug', $slug)->where('id', '!=', $gp->id)->exists()) {
                $slug .= '-' . Str::lower(Str::random(4));
            }

            $gp->update([
                'name' => $validated['name'],
                'slug' => $slug,
                'description' => $validated['description'] ?? null,
                'category_id' => $validated['category_id'] ?? null,
                'thumbnail_img' => array_key_exists('thumbnail_img', $validated) ? $validated['thumbnail_img'] : $gp->thumbnail_img,
                'deal_type' => $validated['deal_type'] ?? $gp->deal_type,
                'pricing_mode' => $validated['pricing_mode'] ?? 'sum_slots',
                'buy_quantity' => (int) ($validated['buy_quantity'] ?? 1),
                'free_quantity' => (int) ($validated['free_quantity'] ?? 0),
                'has_discount' => !empty($validated['has_discount']),
                'discount_amount' => isset($validated['discount_amount']) ? (float) $validated['discount_amount'] : null,
                'discount_type' => $validated['discount_type'] ?? 'percentage',
                'discount_start_date' => array_key_exists('discount_start_date', $validated)
                    ? (!empty($validated['discount_start_date']) ? strtotime($validated['discount_start_date']) : null)
                    : $gp->discount_start_date,
                'discount_end_date' => array_key_exists('discount_end_date', $validated)
                    ? (!empty($validated['discount_end_date']) ? strtotime($validated['discount_end_date']) : null)
                    : $gp->discount_end_date,
                'bundle_price' => isset($validated['bundle_price']) ? (float) $validated['bundle_price'] : null,
                'refundable' => !empty($validated['refundable']),
                'published' => array_key_exists('published', $validated) ? (bool) $validated['published'] : $gp->published,
                'featured' => array_key_exists('featured', $validated) ? (bool) $validated['featured'] : $gp->featured,
                'active' => array_key_exists('active', $validated) ? (bool) $validated['active'] : $gp->active,
                'meta_title' => $validated['meta_title'] ?? null,
                'meta_description' => $validated['meta_description'] ?? null,
            ]);

            $this->syncSlots($gp, $validated['slots']);
        });

        HomepageService::clearCache();

        return $this->successResponse(
            $this->formatDetail($gp->fresh(['slots.slotItems.product.stocks', 'slots.slotItems.product.taxes', 'category'])),
            translate('Group product updated successfully.')
        );
    }

    public function toggle(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['edit_products'])) {
            return $denied;
        }
        $validated = $request->validate([
            'field' => ['required', 'in:published,featured,active'],
            'value' => ['nullable', 'boolean'],
        ]);
        $gp = GroupProduct::findOrFail($id);
        $field = $validated['field'];
        $gp->{$field} = array_key_exists('value', $validated) && $validated['value'] !== null
            ? (bool) $validated['value']
            : !$gp->{$field};
        $gp->save();
        HomepageService::clearCache();

        return $this->successResponse([
            'id' => (int) $gp->id,
            'published' => (bool) $gp->published,
            'featured' => (bool) $gp->featured,
            'active' => (bool) $gp->active,
            $field => (bool) $gp->{$field},
        ], translate('Updated successfully.'));
    }

    public function destroy(int $id, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['delete_products'])) {
            return $denied;
        }

        $gp = GroupProduct::findOrFail($id);
        $usedInOrders = OrderDetail::where('combo_id', $gp->id)->exists();

        if ($usedInOrders) {
            $gp->published = false;
            $gp->active = false;
            $gp->save();
            HomepageService::clearCache();
            return $this->successResponse(['archived' => true], translate('This bundle appears in existing orders, so it was deactivated instead of deleted.'));
        }

        DB::transaction(function () use ($gp) {
            $slotIds = $gp->slots()->pluck('id');
            GroupProductSlotItem::whereIn('group_product_slot_id', $slotIds)->delete();
            $gp->slots()->delete();
            $gp->delete();
        });

        HomepageService::clearCache();
        return $this->successResponse(['deleted' => true], translate('Group product deleted.'));
    }

    private function validateRequest(Request $request, ?int $ignoreId = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'slug' => ['nullable', 'string', 'max:191'],
            'description' => ['nullable', 'string'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'thumbnail_img' => ['nullable', 'string', 'max:191'],
            'deal_type' => ['nullable', 'in:buy_3_get_1_free,buy_5_get_2_free,signature_polo_bundle,custom'],
            'pricing_mode' => ['required', 'in:fixed,sum_slots'],
            'buy_quantity' => ['nullable', 'integer', 'min:1'],
            'free_quantity' => ['nullable', 'integer', 'min:0'],
            'has_discount' => ['nullable', 'boolean'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percentage,fixed'],
            'discount_start_date' => ['nullable', 'string'],
            'discount_end_date' => ['nullable', 'string'],
            'bundle_price' => ['nullable', 'numeric', 'min:0'],
            'refundable' => ['nullable', 'boolean'],
            'published' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'active' => ['nullable', 'boolean'],
            'meta_title' => ['nullable', 'string', 'max:191'],
            'meta_description' => ['nullable', 'string', 'max:500'],
            'slots' => ['required', 'array', 'min:1'],
            'slots.*.name' => ['required', 'string', 'max:191'],
            'slots.*.min_qty' => ['required', 'integer', 'min:0'],
            'slots.*.max_qty' => ['required', 'integer', 'min:1'],
            'slots.*.is_required' => ['nullable', 'boolean'],
            'slots.*.allow_duplicates' => ['nullable', 'boolean'],
            'slots.*.discount_type' => ['nullable', 'in:none,flat,percent'],
            'slots.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'slots.*.is_free' => ['nullable', 'boolean'],
            'slots.*.items' => ['required', 'array', 'min:1'],
            'slots.*.items.*.product_id' => ['required', 'integer', 'exists:products,id'],
            'slots.*.items.*.product_stock_id' => ['nullable', 'integer'],
            'slots.*.items.*.override_price' => ['nullable', 'numeric', 'min:0'],
        ]);
    }

    private function syncSlots(GroupProduct $gp, array $slots): void
    {
        $oldSlotIds = $gp->slots()->pluck('id');
        if ($oldSlotIds->isNotEmpty()) {
            GroupProductSlotItem::whereIn('group_product_slot_id', $oldSlotIds)->delete();
            GroupProductSlot::whereIn('id', $oldSlotIds)->delete();
        }

        foreach (array_values($slots) as $sIdx => $slotData) {
            $slot = GroupProductSlot::create([
                'group_product_id' => $gp->id,
                'name' => $slotData['name'],
                'min_qty' => (int) ($slotData['min_qty'] ?? 1),
                'max_qty' => (int) ($slotData['max_qty'] ?? 1),
                'is_required' => array_key_exists('is_required', $slotData) ? (bool) $slotData['is_required'] : true,
                'allow_duplicates' => !empty($slotData['allow_duplicates']),
                'discount_type' => $slotData['discount_type'] ?? 'none',
                'discount_value' => (float) ($slotData['discount_value'] ?? 0),
                'is_free' => !empty($slotData['is_free']),
                'sort_order' => $sIdx,
            ]);

            foreach (array_values($slotData['items'] ?? []) as $iIdx => $itemData) {
                GroupProductSlotItem::create([
                    'group_product_slot_id' => $slot->id,
                    'product_id' => (int) $itemData['product_id'],
                    'product_stock_id' => !empty($itemData['product_stock_id']) ? (int) $itemData['product_stock_id'] : null,
                    'override_price' => isset($itemData['override_price']) && $itemData['override_price'] !== ''
                        ? (float) $itemData['override_price']
                        : null,
                    'sort_order' => $iIdx,
                ]);
            }
        }
    }

    private function formatDetail(GroupProduct $gp): array
    {
        $preview = $this->service->defaultPreview($gp, null);
        return [
            'id' => (int) $gp->id,
            'name' => (string) $gp->name,
            'slug' => (string) $gp->slug,
            'description' => $gp->description ?? '',
            'category_id' => $gp->category_id ? (int) $gp->category_id : null,
            'category_name' => $gp->category?->getTranslation('name'),
            'thumbnail_img' => $gp->thumbnail_img ?? '',
            'thumbnail' => $gp->thumbnail_img ? (is_numeric($gp->thumbnail_img) ? uploaded_asset($gp->thumbnail_img) : (string) $gp->thumbnail_img) : null,
            'deal_type' => (string) $gp->deal_type,
            'pricing_mode' => (string) ($gp->pricing_mode ?? 'sum_slots'),
            'buy_quantity' => (int) $gp->buy_quantity,
            'free_quantity' => (int) $gp->free_quantity,
            'has_discount' => (bool) $gp->has_discount,
            'discount_amount' => $gp->discount_amount !== null ? (float) $gp->discount_amount : 0,
            'discount_type' => $gp->discount_type ?: 'percentage',
            'discount_start_date' => $gp->discount_start_date ? date('Y-m-d\TH:i', (int) $gp->discount_start_date) : '',
            'discount_end_date' => $gp->discount_end_date ? date('Y-m-d\TH:i', (int) $gp->discount_end_date) : '',
            'bundle_price' => $gp->bundle_price !== null ? (float) $gp->bundle_price : null,
            'refundable' => (bool) $gp->refundable,
            'published' => (bool) $gp->published,
            'featured' => (bool) ($gp->featured ?? false),
            'active' => (bool) $gp->active,
            'meta_title' => $gp->meta_title ?? '',
            'meta_description' => $gp->meta_description ?? '',
            'preview' => $preview,
            'costs_more_warning' => (bool) $preview['costs_more_warning'],
            'slots' => $gp->slots->map(fn (GroupProductSlot $s) => [
                'id' => (int) $s->id,
                'name' => (string) $s->name,
                'min_qty' => (int) ($s->min_qty ?? 1),
                'max_qty' => (int) ($s->max_qty ?? 1),
                'is_required' => (bool) ($s->is_required ?? true),
                'allow_duplicates' => (bool) ($s->allow_duplicates ?? false),
                'discount_type' => (string) ($s->discount_type ?? 'none'),
                'discount_value' => (float) ($s->discount_value ?? 0),
                'is_free' => (bool) $s->is_free,
                'items' => $s->slotItems->map(fn (GroupProductSlotItem $si) => [
                    'id' => (int) $si->id,
                    'product_id' => (int) $si->product_id,
                    'product_name' => $si->product?->getTranslation('name') ?? ('#' . $si->product_id),
                    'product_stock_id' => $si->product_stock_id ? (int) $si->product_stock_id : null,
                    'override_price' => $si->override_price !== null ? (float) $si->override_price : null,
                ])->values(),
            ])->values(),
        ];
    }
}
