<?php

namespace App\Services\AI\Tools;

use App\Models\Product;
use App\Models\User;

class AiCatalogToolService
{
    public function __construct(
        private readonly AiCompatibilityToolService $compatibility,
    ) {}

    /**
     * Search published ecomerceNext catalog products by keywords, OEM numbers, and/or vehicle context.
     *
     * @param array<int, string> $searchTerms
     * @return array<int, array<string, mixed>>
     */
    public function searchGroundedProducts(
        array $searchTerms,
        array $vehicleContext = [],
        ?User $user = null,
        int $limit = 6,
        ?int $focusProductId = null
    ): array {
        $productIds = [];

        if ($focusProductId) {
            $productIds[] = $focusProductId;
        }

        $tokens = [];
        foreach (array_slice($searchTerms, 0, 6) as $term) {
            $clean = trim($term);
            if (mb_strlen($clean) >= 2) {
                $tokens[] = $clean;
            }
            foreach (preg_split('/\s+/u', $clean) ?: [] as $word) {
                $w = trim($word);
                if (mb_strlen($w) >= 3 && !in_array(mb_strtolower($w), ['for', 'the', 'and', 'with', 'car', 'part', 'parts', 'need', 'want', 'my'], true)) {
                    $tokens[] = $w;
                }
            }
        }
        $tokens = array_values(array_unique(array_slice($tokens, 0, 8)));

        if (!empty($tokens)) {
            $baseQuery = Product::query()
                ->where('published', 1)
                ->where('approved', 1)
                ->where(function ($q) use ($tokens) {
                    foreach ($tokens as $tok) {
                        $like = '%' . $tok . '%';
                        $q->orWhere('name', 'like', $like)
                            ->orWhere('tags', 'like', $like)
                            ->orWhere('part_number', 'like', $like)
                            ->orWhere('oem_number', 'like', $like)
                            ->orWhereHas('main_category', fn ($cq) => $cq->where('name', 'like', $like));
                    }
                });

            if (!empty($vehicleContext['make_id'])) {
                $vehMatched = (clone $baseQuery)
                    ->whereHas('vehicle_fitments', function ($vq) use ($vehicleContext) {
                        $vq->where('vehicle_make_id', (int) $vehicleContext['make_id']);
                        if (!empty($vehicleContext['model_id'])) {
                            $vq->where('vehicle_model_id', (int) $vehicleContext['model_id']);
                        }
                    })
                    ->orderByDesc('num_of_sale')
                    ->orderByDesc('current_stock')
                    ->limit($limit)
                    ->pluck('id')
                    ->all();
                $productIds = array_merge($productIds, $vehMatched);
            }

            if (count(array_unique($productIds)) < $limit) {
                $fallback = $baseQuery
                    ->orderByDesc('num_of_sale')
                    ->orderByDesc('current_stock')
                    ->limit($limit)
                    ->pluck('id')
                    ->all();
                $productIds = array_merge($productIds, $fallback);
            }
        }

        if (empty($productIds) && empty($searchTerms) && !empty($vehicleContext['make_id'])) {
            $fitProductIds = Product::where('published', 1)
                ->where('approved', 1)
                ->whereHas('vehicle_fitments', function ($q) use ($vehicleContext) {
                    $q->where('vehicle_make_id', (int) $vehicleContext['make_id']);
                    if (!empty($vehicleContext['model_id'])) {
                        $q->where('vehicle_model_id', (int) $vehicleContext['model_id']);
                    }
                })
                ->limit($limit)
                ->pluck('id')
                ->all();
            $productIds = array_merge($productIds, $fitProductIds);
        }

        $uniqueIds = array_values(array_unique(array_filter(array_map('intval', $productIds))));
        if (empty($uniqueIds)) {
            return [];
        }

        $products = Product::with([
            'brand',
            'main_category',
            'thumbnail',
            'user.shop',
            'warranty',
            'vehicle_fitments.make',
            'vehicle_fitments.model',
            'vehicle_fitments.year',
            'vehicle_fitments.engine',
        ])
            ->whereIn('id', $uniqueIds)
            ->where('published', 1)
            ->where('approved', 1)
            ->get()
            ->sortBy(fn (Product $p) => array_search($p->id, $uniqueIds, true))
            ->take($limit)
            ->values();

        return $products
            ->map(fn (Product $p) => $this->formatGroundedProduct($p, $vehicleContext))
            ->sortBy(fn (array $item) => match ($item['compatibility']['status'] ?? 'unknown') {
                AiCompatibilityToolService::STATUS_VERIFIED_FIT => 0,
                AiCompatibilityToolService::STATUS_POTENTIAL_FIT => 1,
                AiCompatibilityToolService::STATUS_UNKNOWN => 2,
                default => 3,
            })
            ->values()
            ->all();
    }

    public function formatGroundedProduct(Product $product, array $vehicleContext = []): array
    {
        $fitment = $this->compatibility->evaluateProductFitment($product, $vehicleContext);
        $shop = $product->user?->shop;
        $sellerName = ($product->added_by === 'seller' && $shop)
            ? $shop->name
            : (string) get_setting('website_name', 'ecomerceNext');

        $publicPrice = (float) $product->unit_price > 0 ? round((float) $product->unit_price, 2) : null;
        $effectiveStock = (int) ($product->current_stock ?? 0);

        $warrantySummary = null;
        if (!empty($product->warranty_text)) {
            $warrantySummary = (string) $product->warranty_text;
        } elseif ($product->warranty) {
            $warrantySummary = $product->warranty->getTranslation('text');
        }

        return [
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'product_url' => '/product/' . $product->slug,
            'image' => $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : null,
            'sku' => $product->part_number ?: ($product->oem_number ?: ('SG-' . $product->id)),
            'oem_number' => $product->oem_number ?? null,
            'part_number' => $product->part_number ?? null,
            'part_type' => $product->part_type ?? null,
            'condition' => $product->part_condition ?: 'new',
            'quality_grade' => $product->quality_grade ?? null,
            'brand' => $product->brand?->name,
            'manufacturer' => null,
            'category' => $product->main_category?->name,
            'seller_name' => $sellerName,
            'offers_count' => 0,
            'offers' => [],
            'show_price' => true,
            'price_hidden' => false,
            'ask_for_price' => false,
            'price' => $publicPrice,
            'price_formatted' => $publicPrice !== null ? (base_currency_symbol() . ' ' . number_format($publicPrice, 2)) : null,
            'currency' => base_currency_code(),
            'show_stock' => true,
            'in_stock' => $effectiveStock > 0,
            'stock_qty' => $effectiveStock,
            'stock_status' => $effectiveStock > 0 ? 'in_stock' : 'out_of_stock',
            'warranty' => $warrantySummary,
            'specifications' => [],
            'compatibility' => $fitment,
            'alternatives' => [],
            'inquiry' => [
                'allow_website_inquiry' => true,
                'allow_whatsapp_inquiry' => false,
                'whatsapp_available' => false,
                'whatsapp_url' => null,
                'fallback_contact' => get_setting('contact_phone', '+966 11 510 8420'),
            ],
            'actions' => [
                'view_product_url' => '/product/' . $product->slug,
                'rfq_url' => '/rfq?product_id=' . $product->id,
                'compare_id' => $product->id,
            ],
        ];
    }

    public function toPromptContext(array $groundedProducts): array
    {
        return array_map(function (array $p) {
            return [
                'product_id' => $p['id'],
                'name' => $p['name'],
                'sku' => $p['sku'],
                'oem_number' => $p['oem_number'],
                'brand' => $p['brand'],
                'category' => $p['category'],
                'condition' => $p['condition'],
                'seller' => $p['seller_name'],
                'public_price_sar' => $p['price'],
                'stock_status' => $p['stock_status'],
                'warranty' => $p['warranty'],
                'fitment_status' => $p['compatibility']['status'] ?? 'unknown',
                'fitment_label' => $p['compatibility']['label_en'] ?? 'Unknown',
                'fitment_reason' => $p['compatibility']['reason'] ?? null,
            ];
        }, $groundedProducts);
    }
}
