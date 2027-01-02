<?php

namespace App\Services\AI\Tools;

use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AiCompatibilityToolService
{
    public const STATUS_COMPATIBLE = 'compatible';
    public const STATUS_COMPLEMENTARY = 'complementary';
    public const STATUS_UNKNOWN = 'unknown';

    /**
     * Resolve general shopping preference context (category, brand, budget, attributes).
     */
    public function resolveShoppingContext(array $input, ?User $user = null): array
    {
        $category = !empty($input['category']) ? trim((string) $input['category']) : null;
        $brand = !empty($input['brand']) ? trim((string) $input['brand']) : null;
        $minPrice = isset($input['min_price']) && is_numeric($input['min_price']) ? (float) $input['min_price'] : null;
        $maxPrice = isset($input['max_price']) && is_numeric($input['max_price']) ? (float) $input['max_price'] : null;

        return [
            'has_context' => (bool) ($category || $brand || $minPrice !== null || $maxPrice !== null),
            'category' => $category,
            'brand' => $brand,
            'min_price' => $minPrice,
            'max_price' => $maxPrice,
        ];
    }

    /**
     * Evaluate product compatibility with related bundle slots, category peers, and structured attributes.
     */
    public function evaluateProductCompatibility(Product $product, array $context = []): array
    {
        $relatedBundles = [];
        if (Schema::hasTable('group_product_slot_items') && Schema::hasTable('group_product_slots') && Schema::hasTable('group_products')) {
            $bundles = DB::table('group_product_slot_items as gpsi')
                ->join('group_product_slots as gps', 'gps.id', '=', 'gpsi.group_product_slot_id')
                ->join('group_products as gp', 'gp.id', '=', 'gps.group_product_id')
                ->where('gpsi.product_id', $product->id)
                ->where('gp.published', 1)
                ->select('gp.id', 'gp.name', 'gp.slug', 'gps.name as slot_name')
                ->limit(6)
                ->get();

            foreach ($bundles as $b) {
                $relatedBundles[] = [
                    'bundle_id' => (int) $b->id,
                    'bundle_name' => (string) $b->name,
                    'bundle_slug' => (string) $b->slug,
                    'slot_name' => (string) $b->slot_name,
                ];
            }
        }

        $choiceOptions = json_decode((string) ($product->choice_options ?? '[]'), true);
        $attributesCount = is_array($choiceOptions) ? count($choiceOptions) : 0;

        if (!empty($relatedBundles)) {
            return [
                'status' => self::STATUS_COMPATIBLE,
                'label_en' => 'Bundle Compatible',
                'label_ar' => 'متوافق ضمن الباقات',
                'reason' => 'Included in ' . count($relatedBundles) . ' verified store bundle(s).',
                'bundles' => $relatedBundles,
                'attributes_count' => $attributesCount,
            ];
        }

        if ($product->category_id || $attributesCount > 0) {
            return [
                'status' => self::STATUS_COMPLEMENTARY,
                'label_en' => 'Catalog Specs Available',
                'label_ar' => 'المواصفات متوفرة',
                'reason' => 'Verify category, size, color, and variant specifications on the product page before ordering.',
                'bundles' => [],
                'attributes_count' => $attributesCount,
            ];
        }

        return [
            'status' => self::STATUS_UNKNOWN,
            'label_en' => 'Check Specs',
            'label_ar' => 'تحقق من المواصفات',
            'reason' => 'Review product details or contact the seller to confirm specific compatibility requirements.',
            'bundles' => [],
            'attributes_count' => 0,
        ];
    }

    /**
     * Find complementary published products in the same category or frequently bought together.
     *
     * @return array<int, array<string, mixed>>
     */
    public function findComplementaryProducts(Product $product, int $limit = 4): array
    {
        $query = Product::query()
            ->with(['brand', 'main_category'])
            ->where('id', '!=', $product->id)
            ->where('published', 1)
            ->where('approved', 1)
            ->where('current_stock', '>', 0);

        if ($product->category_id) {
            $query->where('category_id', $product->category_id);
        } elseif ($product->brand_id) {
            $query->where('brand_id', $product->brand_id);
        }

        return $query
            ->orderByDesc('num_of_sale')
            ->limit($limit)
            ->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'slug' => $p->slug,
                'brand' => $p->brand?->name,
                'category' => $p->main_category?->name,
                'price' => round((float) $p->unit_price, 2),
                'in_stock' => (int) ($p->current_stock ?? 0) > 0,
            ])
            ->values()
            ->all();
    }
}
