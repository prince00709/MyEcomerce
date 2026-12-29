<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Models\Product;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminStockController extends Controller
{
    use ApiResponseTrait;

    public function __construct(private StockService $stock)
    {
    }

    /** Admin users always pass. Other staff need the named permission. */
    private function allow(Request $request, string $permission): ?\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Authentication required.', 401);
        }
        if ($user->user_type === 'admin' || (method_exists($user, 'hasRole') && $user->hasRole('Super Admin')) || $user->can($permission)) {
            return null;
        }

        return $this->errorResponse('You do not have permission for this action.', 403);
    }

    /** Product stock list with filters, summary counts and paging. */
    public function index(Request $request)
    {
        if ($denied = $this->allow($request, 'view_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'in:all,out,low,ok,untracked'],
            'wholesale' => ['nullable', 'in:all,wholesale,retail'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $query = Product::query()->select([
            'id', 'name', 'part_number', 'current_stock', 'low_stock_quantity', 'stock_tracking', 'published', 'wholesale_product',
        ])->with(['stocks' => fn ($q) => $q->select(['id', 'product_id', 'variant', 'sku', 'qty'])->with(['wholesalePrices:id,product_stock_id,min_qty,max_qty,price'])]);

        $wholesale = $validated['wholesale'] ?? 'all';
        if ($wholesale === 'wholesale') {
            $query->where('wholesale_product', 1);
        } elseif ($wholesale === 'retail') {
            $query->where('wholesale_product', 0);
        }

        if (!empty($validated['search'])) {
            $term = '%' . $validated['search'] . '%';
            $query->where(function ($q) use ($term) {
                $q->where('name', 'like', $term)->orWhere('part_number', 'like', $term);
            });
        }

        $status = $validated['status'] ?? 'all';
        if ($status === 'out') {
            $query->where('stock_tracking', true)->where('current_stock', '<=', 0);
        } elseif ($status === 'low') {
            $query->where('stock_tracking', true)->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'low_stock_quantity');
        } elseif ($status === 'ok') {
            $query->where('stock_tracking', true)->whereColumn('current_stock', '>', 'low_stock_quantity');
        } elseif ($status === 'untracked') {
            $query->where('stock_tracking', false);
        }

        $paged = $query->orderBy('current_stock')->orderBy('id', 'desc')
            ->paginate((int) ($validated['per_page'] ?? 20));

        $items = collect($paged->items())->map(fn (Product $p) => [
            'id' => $p->id,
            'name' => $p->name,
            'part_number' => $p->part_number,
            'current_stock' => (int) $p->current_stock,
            'low_stock_quantity' => (int) ($p->low_stock_quantity ?? 1),
            'stock_tracking' => (bool) $p->stock_tracking,
            'published' => (bool) $p->published,
            'wholesale_product' => (bool) $p->wholesale_product,
            'variants' => $p->stocks->map(fn ($s) => [
                'id' => $s->id,
                'variant' => $s->variant ?: 'Default',
                'sku' => $s->sku,
                'qty' => (int) $s->qty,
                'tiers' => $s->wholesalePrices->map(fn ($t) => [
                    'min_qty' => (int) $t->min_qty,
                    'max_qty' => ($t->max_qty !== null && (int) $t->max_qty > 0) ? (int) $t->max_qty : null,
                    'price' => (float) $t->price,
                ])->values(),
            ])->values(),
        ]);

        $summary = [
            'total' => Product::count(),
            'tracked' => Product::where('stock_tracking', true)->count(),
            'out' => Product::where('stock_tracking', true)->where('current_stock', '<=', 0)->count(),
            'low' => Product::where('stock_tracking', true)->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'low_stock_quantity')->count(),
            'untracked' => Product::where('stock_tracking', false)->count(),
        ];

        return $this->paginatedResponse($paged, $items, 'Stock list loaded', ['summary' => $summary]);
    }

    /** Add or remove stock, or set an exact total. */
    public function adjust(Request $request, int $id)
    {
        if ($denied = $this->allow($request, 'adjust_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'mode' => ['required', 'in:adjust,set'],
            'quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
            'direction' => ['required_if:mode,adjust', 'in:in,out'],
            'reason' => ['required', 'string', 'min:3', 'max:255'],
            'reference' => ['nullable', 'string', 'max:120'],
            'variant_id' => ['nullable', 'integer'],
            'expected_qty' => ['nullable', 'integer', 'min:0'],
        ]);

        $product = Product::findOrFail($id);
        if (!$product->stock_tracking) {
            return $this->errorResponse('Stock tracking is off for this product. Turn it on first.', 422);
        }

        $variantCount = $product->stocks()->count();
        if ($variantCount > 1 && empty($validated['variant_id'])) {
            return $this->errorResponse('This product has several variants. Choose one variant.', 422);
        }
        if (!empty($validated['variant_id']) && !$product->stocks()->whereKey($validated['variant_id'])->exists()) {
            return $this->errorResponse('That variant does not belong to this product.', 422);
        }

        $qty = (int) $validated['quantity'];
        if ($validated['mode'] === 'adjust') {
            $change = $validated['direction'] === 'out' ? -$qty : $qty;
            $type = $validated['direction'] === 'out' ? 'adjust_out' : 'adjust_in';
        } else {
            $change = $qty;
            $type = 'set';
        }

        $movement = $this->stock->applyVariant(
            $product,
            !empty($validated['variant_id']) ? (int) $validated['variant_id'] : null,
            $validated['mode'] === 'set' ? 'set' : 'adjust',
            $change,
            $type,
            $validated['reason'],
            $validated['reference'] ?? null,
            $request->user(),
            'admin',
            $validated['mode'] === 'set' && array_key_exists('expected_qty', $validated) ? (int) $validated['expected_qty'] : null,
        );

        return $this->successResponse($movement, 'Stock updated');
    }

    /** Turn stock tracking on or off for one product. */
    public function toggleTracking(Request $request, int $id)
    {
        if ($denied = $this->allow($request, 'adjust_stock')) {
            return $denied;
        }

        $validated = $request->validate(['target' => ['required', 'boolean']]);
        $product = Product::findOrFail($id);
        $this->stock->setTracking($product, (bool) $validated['target'], $request->user());

        return $this->successResponse(['stock_tracking' => (bool) $validated['target']], 'Stock tracking updated');
    }

    /** Audit history for one product, or all products. */
    public function history(Request $request)
    {
        if ($denied = $this->allow($request, 'view_stock')) {
            return $denied;
        }

        $validated = $request->validate([
            'product_id' => ['nullable', 'integer'],
            'variant_id' => ['nullable', 'integer'],
            'type' => ['nullable', 'string', 'max:30'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        if (!Schema::hasTable('stock_movements')) {
            return $this->successResponse([], 'No history yet');
        }

        $query = DB::table('stock_movements as m')
            ->leftJoin('products as p', 'p.id', '=', 'm.product_id')
            ->select('m.*', 'p.name as product_name', 'p.part_number');

        if (!empty($validated['product_id'])) {
            $query->where('m.product_id', $validated['product_id']);
        }
        if (!empty($validated['variant_id'])) {
            $query->where('m.product_stock_id', $validated['variant_id']);
        }
        if (!empty($validated['type'])) {
            $query->where('m.type', $validated['type']);
        }

        $paged = $query->orderByDesc('m.id')->paginate((int) ($validated['per_page'] ?? 20));

        return $this->paginatedResponse($paged, $paged->items(), 'Stock history loaded');
    }
}
