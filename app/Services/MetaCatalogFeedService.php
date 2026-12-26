<?php

namespace App\Services;

use App\Models\Currency;
use App\Models\Product;

class MetaCatalogFeedService
{
    public function getRows(bool $publishedOnly = true, bool $inStockOnly = true): array
    {
        $currencyCode = $this->getCurrencyCode();

        $query = Product::with(['brand', 'stocks', 'main_category', 'product_translations'])
            ->where('auction_product', 0)
            ->where('wholesale_product', 0);

        if ($publishedOnly) {
            $query->where('published', 1)->where('approved', 1);
        }

        $products = $query->orderBy('id')->get();
        $rows = [];

        foreach ($products as $product) {
            foreach ($this->productRows($product, $currencyCode) as $row) {
                if (!$inStockOnly || ($row['availability'] ?? '') === 'in stock') {
                    $rows[] = $row;
                }
            }
        }

        return $rows;
    }

    public function getCurrencyCode(): string
    {
        try {
            $currencyId = get_setting('system_default_currency');
            if ($currencyId) {
                $currency = Currency::find($currencyId);
                if ($currency && !empty($currency->code)) {
                    return (string) $currency->code;
                }
            }
        } catch (\Throwable $e) {
        }

        return base_currency_code();
    }

    private function productRows(Product $product, string $currencyCode): array
    {
        $stocks = $product->stocks;
        $hasVariants = (int) $product->variant_product === 1 && $stocks->count() > 0;

        if (!$hasVariants) {
            return [$this->buildRow($product, null, $currencyCode)];
        }

        $rows = [];
        foreach ($stocks as $stock) {
            $rows[] = $this->buildRow($product, $stock, $currencyCode);
        }

        return $rows;
    }

    private function buildRow(Product $product, $stock = null, ?string $currencyCode = null): array
    {
        $currencyCode = $currencyCode ?: $this->getCurrencyCode();
        $title = trim((string) ($product->getTranslation('name') ?: $product->name));
        $description = trim((string) ($product->getTranslation('description') ?: $product->description));
        $description = $this->cleanText($description) ?: $title;

        $basePrice = $stock ? (float) $stock->price : (float) $product->unit_price;
        $salePrice = $this->discountedPrice($basePrice, $product);
        $quantity = $stock ? (int) $stock->qty : (int) ($product->stocks->sum('qty') ?: ($product->current_stock ?? 0));

        $photos = array_values(array_filter(array_map('trim', explode(',', (string) $product->photos))));
        $mainImage = $product->thumbnail_img ? uploaded_asset($product->thumbnail_img) : '';

        if (!$mainImage && !empty($photos)) {
            $mainImage = uploaded_asset($photos[0]);
        }

        if (!$mainImage) {
            $mainImage = static_asset('assets/img/placeholder.jpg');
        }

        $additionalImages = [];
        foreach ($photos as $photoId) {
            $imageUrl = uploaded_asset($photoId);
            if ($imageUrl && $imageUrl !== $mainImage) {
                $additionalImages[] = $imageUrl;
            }
        }
        $additionalImages = array_slice(array_values(array_unique($additionalImages)), 0, 20);

        $variantLabel = $stock && !empty($stock->variant) ? trim((string) $stock->variant) : '';
        $color = '';
        $size = '';

        if ($variantLabel !== '') {
            $parts = array_values(array_filter(array_map('trim', explode('-', $variantLabel))));
            if (count($parts) > 0) {
                $color = $parts[0] ?? '';
            }
            if (count($parts) > 1) {
                $size = $parts[1] ?? '';
            }
        }

        $id = $stock ? (string) $product->id . '_' . (string) $stock->id : (string) $product->id;
        $rowTitle = $variantLabel ? ($title . ' - ' . $variantLabel) : $title;
        $categoryName = $product->main_category?->getTranslation('name') ?: ($product->main_category?->name ?? '');

        return [
            'id' => $id,
            'title' => $rowTitle,
            'description' => $description,
            'availability' => $quantity > 0 ? 'in stock' : 'out of stock',
            'condition' => 'new',
            'price' => $this->formatPrice($basePrice, $currencyCode),
            'sale_price' => $salePrice < $basePrice ? $this->formatPrice($salePrice, $currencyCode) : '',
            'link' => $this->productUrl($product),
            'image_link' => $mainImage,
            'additional_image_link' => implode(', ', $additionalImages),
            'brand' => $product->brand?->name ?? (get_setting('site_name') ?: 'ecomerceNext'),
            'mpn' => $product->oem_number ?: ($stock?->sku ?: ($product->part_number ?? '')),
            'item_group_id' => (string) $product->id,
            'google_product_category' => $categoryName,
            'fb_product_category' => $categoryName,
            'product_type' => $categoryName,
            'quantity_to_sell_on_facebook' => max(0, $quantity),
            'color' => $color,
            'size' => $size,
            'status' => ((int) $product->published === 1 && (int) $product->approved === 1) ? 'active' : 'archived',
        ];
    }

    private function discountedPrice(float $basePrice, Product $product): float
    {
        $discountApplicable = false;

        if (is_null($product->discount_start_date)) {
            $discountApplicable = true;
        } elseif (
            time() >= (int) $product->discount_start_date &&
            time() <= (int) $product->discount_end_date
        ) {
            $discountApplicable = true;
        }

        if (!$discountApplicable || (float) $product->discount <= 0) {
            return max(0, $basePrice);
        }

        if ($product->discount_type === 'percent') {
            return max(0, $basePrice - (($basePrice * (float) $product->discount) / 100));
        }

        if ($product->discount_type === 'amount') {
            return max(0, $basePrice - (float) $product->discount);
        }

        return max(0, $basePrice);
    }

    private function formatPrice(float $price, string $currencyCode): string
    {
        return number_format(max(0, $price), 2, '.', '') . ' ' . $currencyCode;
    }

    private function productUrl(Product $product): string
    {
        $frontendUrl = rtrim((string) env('FRONTEND_URL', config('app.url', url('/'))), '/');
        return $frontendUrl . '/product/' . $product->slug;
    }

    private function cleanText(string $value): string
    {
        $value = strip_tags($value);
        $value = preg_replace('/\s+/', ' ', $value ?? '');

        return trim((string) $value);
    }
}
