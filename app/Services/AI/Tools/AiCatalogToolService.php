<?php

namespace App\Services\AI\Tools;

use App\Models\Product;
use App\Models\User;
use App\Support\MediaUrl;
use App\Support\Settings;

class AiCatalogToolService
{
    public function __construct(
        private readonly AiCompatibilityToolService $compatibility,
    ) {}

    /**
     * Search published ecomerceNext catalog products by keywords, category, brand, and optional budget range.
     *
     * @param array<int, string> $searchTerms
     * @param array<string, mixed> $filters
     * @return array<int, array<string, mixed>>
     */
    public function searchGroundedProducts(
        array $searchTerms,
        array $filters = [],
        ?User $user = null,
        int $limit = 6,
        ?int $focusProductId = null
    ): array {
        $productIds = [];

        if ($focusProductId) {
            $productIds[] = $focusProductId;
        }

        $stopWords = [
            'for', 'the', 'and', 'with', 'need', 'want', 'my', 'under', 'below', 'above',
            'over', 'best', 'good', 'show', 'find', 'buy', 'price', 'cheap', 'budget', 'product', 'products',
        ];

        $tokens = [];
        foreach (array_slice($searchTerms, 0, 8) as $term) {
            $clean = trim((string) $term);
            if (mb_strlen($clean) >= 2 && !is_numeric($clean)) {
                $tokens[] = $clean;
            }
            foreach (preg_split('/\s+/u', $clean) ?: [] as $word) {
                $w = trim((string) $word);
                if (mb_strlen($w) >= 3 && !is_numeric($w) && !in_array(mb_strtolower($w), $stopWords, true)) {
                    $tokens[] = $w;
                }
            }
        }
        $tokens = array_values(array_unique(array_slice($tokens, 0, 8)));

        $minPrice = isset($filters['min_price']) && is_numeric($filters['min_price']) ? (float) $filters['min_price'] : null;
        $maxPrice = isset($filters['max_price']) && is_numeric($filters['max_price']) ? (float) $filters['max_price'] : null;
        $category = !empty($filters['category']) ? trim((string) $filters['category']) : null;
        $brand = !empty($filters['brand']) ? trim((string) $filters['brand']) : null;

        $baseQuery = Product::query()
            ->where('published', 1)
            ->where('approved', 1);

        if ($minPrice !== null) {
            $baseQuery->where('unit_price', '>=', $minPrice);
        }
        if ($maxPrice !== null) {
            $baseQuery->where('unit_price', '<=', $maxPrice);
        }
        if ($category) {
            $baseQuery->whereHas('main_category', fn ($cq) => $cq->where('name', 'like', '%' . $category . '%'));
        }
        if ($brand) {
            $baseQuery->whereHas('brand', fn ($bq) => $bq->where('name', 'like', '%' . $brand . '%'));
        }

        if (!empty($tokens)) {
            $matched = (clone $baseQuery)
                ->where(function ($q) use ($tokens) {
                    foreach ($tokens as $tok) {
                        $like = '%' . $tok . '%';
                        $q->orWhere('name', 'like', $like)
                            ->orWhere('tags', 'like', $like)
                            ->orWhere('barcode', 'like', $like)
                            ->orWhereHas('main_category', fn ($cq) => $cq->where('name', 'like', $like))
                            ->orWhereHas('brand', fn ($bq) => $bq->where('name', 'like', $like));
                    }
                })
                ->orderByDesc('current_stock')
                ->orderByDesc('num_of_sale')
                ->limit($limit)
                ->pluck('id')
                ->all();
            $productIds = array_merge($productIds, $matched);
        } elseif ($minPrice !== null || $maxPrice !== null || $category || $brand) {
            $filtered = (clone $baseQuery)
                ->orderByDesc('current_stock')
                ->orderByDesc('num_of_sale')
                ->limit($limit)
                ->pluck('id')
                ->all();
            $productIds = array_merge($productIds, $filtered);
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
        ])
            ->whereIn('id', $uniqueIds)
            ->where('published', 1)
            ->where('approved', 1)
            ->get()
            ->sortBy(fn (Product $p) => array_search($p->id, $uniqueIds, true))
            ->take($limit)
            ->values();

        return $products
            ->map(fn (Product $p) => $this->formatGroundedProduct($p, $filters))
            ->values()
            ->all();
    }

    public function formatGroundedProduct(Product $product, array $context = []): array
    {
        $compatibility = $this->compatibility->evaluateProductCompatibility($product, $context);
        $shop = $product->user?->shop;
        $storeName = (string) Settings::get('website_name', 'ecomerceNext');
        $sellerName = ($product->added_by === 'seller' && $shop) ? $shop->name : $storeName;

        $publicPrice = (float) $product->unit_price > 0 ? round((float) $product->unit_price, 2) : null;
        $effectiveStock = (int) ($product->current_stock ?? 0);
        $currencyCode = function_exists('base_currency_code') ? base_currency_code() : 'BDT';
        $currencySymbol = function_exists('base_currency_symbol') ? base_currency_symbol() : $currencyCode;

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
            'image' => $product->thumbnail_img ? MediaUrl::uploaded($product->thumbnail_img) : null,
            'sku' => $product->barcode ?: ('SKU-' . $product->id),
            'condition' => $product->part_condition ?: 'new',
            'brand' => $product->brand?->name,
            'category' => $product->main_category?->name,
            'seller_name' => $sellerName,
            'offers_count' => 0,
            'offers' => [],
            'show_price' => true,
            'price_hidden' => false,
            'ask_for_price' => false,
            'price' => $publicPrice,
            'price_formatted' => $publicPrice !== null ? ($currencySymbol . ' ' . number_format($publicPrice, 2)) : null,
            'currency' => $currencyCode,
            'show_stock' => true,
            'in_stock' => $effectiveStock > 0,
            'stock_qty' => $effectiveStock,
            'stock_status' => $effectiveStock > 0 ? 'in_stock' : 'out_of_stock',
            'warranty' => $warrantySummary,
            'specifications' => [],
            'compatibility' => $compatibility,
            'alternatives' => [],
            'inquiry' => [
                'allow_website_inquiry' => true,
                'allow_whatsapp_inquiry' => false,
                'whatsapp_available' => false,
                'whatsapp_url' => null,
                'fallback_contact' => (string) Settings::get('contact_phone', ''),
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
                'brand' => $p['brand'],
                'category' => $p['category'],
                'seller' => $p['seller_name'],
                'public_price' => $p['price'],
                'currency' => $p['currency'],
                'stock_status' => $p['stock_status'],
                'stock_qty' => $p['stock_qty'],
                'warranty' => $p['warranty'],
                'compatibility_status' => $p['compatibility']['status'] ?? 'unknown',
                'compatibility_label' => $p['compatibility']['label_en'] ?? 'Check Specs',
                'compatibility_reason' => $p['compatibility']['reason'] ?? null,
            ];
        }, $groundedProducts);
    }
}
