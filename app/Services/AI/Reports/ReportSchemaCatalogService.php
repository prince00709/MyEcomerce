<?php

namespace App\Services\AI\Reports;

use App\Models\AI\AiReportSchemaCatalog;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;

class ReportSchemaCatalogService
{
    /**
     * Sensitive columns that must NEVER be exposed to the LLM or queried by AI reports.
     *
     * @var array<int, string>
     */
    public const SENSITIVE_COLUMN_DENYLIST = [
        'password',
        'remember_token',
        'otp_code',
        'verification_code',
        'new_email_verificiation_code',
        'access_token',
        'refresh_token',
        'device_token',
        'api_key_encrypted',
        'extra_headers_encrypted',
        'bank_acc_no',
        'bank_routing_no',
        'bank_details_json',
        'manual_payment_data',
        'payment_details',
        'ip_hash',
        'guest_token_hash',
    ];

    /**
     * Ensure the catalog is populated and return all active approved entities.
     *
     * @return Collection<int, AiReportSchemaCatalog>
     */
    public function getActiveCatalog(): Collection
    {
        $items = AiReportSchemaCatalog::where('is_active', true)->orderBy('category')->orderBy('display_name')->get();
        if ($items->isEmpty()) {
            $this->syncCatalog();
            $items = AiReportSchemaCatalog::where('is_active', true)->orderBy('category')->orderBy('display_name')->get();
        }
        return $items;
    }

    public function getEntity(string $entityKey): ?AiReportSchemaCatalog
    {
        $this->getActiveCatalog();
        return AiReportSchemaCatalog::where('entity_key', $entityKey)->where('is_active', true)->first();
    }

    /**
     * Sync all 22 approved ecomerceNext tables against actual live MySQL columns while enforcing the security denylist.
     *
     * @return array{synced: int, skipped: int, entities: array<int, string>}
     */
    public function syncCatalog(): array
    {
        $definitions = $this->getBuiltInDefinitions();
        $synced = 0;
        $skipped = 0;
        $syncedKeys = [];

        foreach ($definitions as $def) {
            $table = $def['table_name'];
            if (!Schema::hasTable($table)) {
                $skipped++;
                continue;
            }

            $actualCols = Schema::getColumnListing($table);
            $actualColSet = array_flip($actualCols);

            $verifiedColumns = [];
            foreach ($def['columns'] as $colName => $meta) {
                if (in_array($colName, self::SENSITIVE_COLUMN_DENYLIST, true)) {
                    continue;
                }
                if (!isset($actualColSet[$colName])) {
                    continue;
                }
                $verifiedColumns[$colName] = $meta;
            }

            $dateCol = isset($def['date_column'], $actualColSet[$def['date_column']])
                ? $def['date_column']
                : (isset($actualColSet['created_at']) ? 'created_at' : null);

            AiReportSchemaCatalog::updateOrCreate(
                ['entity_key' => $def['entity_key']],
                [
                    'table_name' => $table,
                    'display_name' => $def['display_name'],
                    'category' => $def['category'],
                    'columns' => $verifiedColumns,
                    'relationships' => $def['relationships'] ?? [],
                    'primary_key' => $def['primary_key'] ?? 'id',
                    'date_column' => $dateCol,
                    'search_keywords' => $def['search_keywords'] ?? [],
                    'is_active' => true,
                ]
            );

            $synced++;
            $syncedKeys[] = $def['entity_key'];
        }

        return [
            'synced' => $synced,
            'skipped' => $skipped,
            'entities' => $syncedKeys,
        ];
    }

    /**
     * Narrow down only the most relevant catalog entities for the user prompt & optional category filter
     * so LLM input tokens remain low and accurate.
     *
     * @return Collection<int, AiReportSchemaCatalog>
     */
    public function selectRelevantEntities(string $prompt, ?string $categoryFilter = null, int $maxEntities = 8): Collection
    {
        $catalog = $this->getActiveCatalog();
        $lower = mb_strtolower($prompt);
        $catLower = $categoryFilter ? mb_strtolower(trim($categoryFilter)) : null;

        $scored = [];
        foreach ($catalog as $entity) {
            $score = 0;

            if ($catLower && $catLower !== 'all' && mb_strtolower($entity->category) === $catLower) {
                $score += 6;
            }

            if (mb_strpos($lower, mb_strtolower($entity->entity_key)) !== false
                || mb_strpos($lower, mb_strtolower($entity->display_name)) !== false
                || mb_strpos($lower, mb_strtolower($entity->table_name)) !== false) {
                $score += 10;
            }

            foreach ((array) $entity->search_keywords as $kw) {
                $kwLower = mb_strtolower((string) $kw);
                if ($kwLower !== '' && mb_strpos($lower, $kwLower) !== false) {
                    $score += mb_strlen($kwLower) >= 5 ? 5 : 3;
                }
            }

            foreach ((array) $entity->columns as $col => $meta) {
                $colLabel = mb_strtolower((string) ($meta['label'] ?? $col));
                if (mb_strlen($colLabel) >= 4 && mb_strpos($lower, $colLabel) !== false) {
                    $score += 2;
                }
            }

            $scored[] = ['entity' => $entity, 'score' => $score];
        }

        usort($scored, fn (array $a, array $b) => $b['score'] <=> $a['score']);

        $selected = collect();
        foreach ($scored as $row) {
            if ($row['score'] > 0 && $selected->count() < $maxEntities) {
                $selected->push($row['entity']);
            }
        }

        // If few matched, include core marketplace entities so LLM always has context for broad executive queries
        if ($selected->count() < 3) {
            foreach (['orders', 'order_details', 'products', 'users', 'businesses', 'inventory_stocks'] as $coreKey) {
                if ($selected->count() >= $maxEntities) {
                    break;
                }
                $found = $catalog->firstWhere('entity_key', $coreKey);
                if ($found && !$selected->contains('entity_key', $coreKey)) {
                    $selected->push($found);
                }
            }
        }

        // Pull in direct 1-hop related entities if slots remain (e.g., orders -> users, products -> categories/brands)
        $byKey = $catalog->keyBy('entity_key');
        $expanded = collect($selected->all());
        foreach ($selected as $entity) {
            foreach ((array) $entity->relationships as $rel) {
                if ($expanded->count() >= $maxEntities + 2) {
                    break 2;
                }
                $target = (string) ($rel['target'] ?? '');
                if ($target !== '' && isset($byKey[$target]) && !$expanded->contains('entity_key', $target)) {
                    $expanded->push($byKey[$target]);
                }
            }
        }

        return $expanded->values();
    }

    /**
     * Format selected schema entities into a compact LLM-friendly text block.
     *
     * @param Collection<int, AiReportSchemaCatalog> $entities
     */
    public function formatCompactSchemaForPrompt(Collection $entities): string
    {
        $lines = [];
        foreach ($entities as $entity) {
            $colParts = [];
            foreach ((array) $entity->columns as $colName => $meta) {
                $type = $meta['type'] ?? 'string';
                $label = $meta['label'] ?? $colName;
                $colParts[] = "{$colName} ({$type}: {$label})";
            }

            $relParts = [];
            foreach ((array) $entity->relationships as $rel) {
                if (!empty($rel['target'])) {
                    $relParts[] = "{$entity->entity_key}.{$rel['from_key']} -> {$rel['target']}.{$rel['to_key']}";
                }
            }

            $dateInfo = $entity->date_column ? " | date_col={$entity->date_column}" : '';
            $line = "ENTITY `{$entity->entity_key}` (table: {$entity->table_name} | category: {$entity->category}{$dateInfo})\n"
                . "  Columns: " . implode(', ', $colParts);
            if (!empty($relParts)) {
                $line .= "\n  Joins: " . implode('; ', $relParts);
            }
            $lines[] = $line;
        }

        return implode("\n\n", $lines);
    }

    /**
     * Return all available report categories from active schema entities.
     *
     * @return array<int, string>
     */
    public function getCategories(): array
    {
        return $this->getActiveCatalog()
            ->pluck('category')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Built-in curated metadata for all 22 verified ecomerceNext reportable tables.
     *
     * @return array<int, array<string, mixed>>
     */
    private function getBuiltInDefinitions(): array
    {
        return [
            [
                'entity_key' => 'orders',
                'table_name' => 'orders',
                'display_name' => 'Orders & Sales',
                'category' => 'Sales',
                'date_column' => 'created_at',
                'search_keywords' => ['order', 'orders', 'sale', 'sales', 'revenue', 'gmv', 'checkout', 'payment', 'delivery', 'paid', 'unpaid', 'cod', 'pos', 'vat', 'discount', 'invoice', 'مبيعات', 'طلبات', 'إيرادات', 'অর্ডার', 'বিক্রয়'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Order ID'],
                    'code' => ['type' => 'string', 'label' => 'Order Code'],
                    'invoice_number' => ['type' => 'string', 'label' => 'Invoice Number'],
                    'user_id' => ['type' => 'integer', 'label' => 'Customer User ID'],
                    'seller_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'order_from' => ['type' => 'string', 'label' => 'Order Channel'],
                    'shipping_type' => ['type' => 'string', 'label' => 'Shipping Type'],
                    'delivery_status' => ['type' => 'string', 'label' => 'Delivery Status'],
                    'payment_type' => ['type' => 'string', 'label' => 'Payment Method'],
                    'payment_status' => ['type' => 'string', 'label' => 'Payment Status'],
                    'grand_total' => ['type' => 'currency', 'label' => 'Grand Total (' . base_currency_symbol() . ')'],
                    'coupon_discount' => ['type' => 'currency', 'label' => 'Coupon Discount (' . base_currency_symbol() . ')'],
                    'discount_total' => ['type' => 'currency', 'label' => 'Discount Total (' . base_currency_symbol() . ')'],
                    'vat_total' => ['type' => 'currency', 'label' => 'VAT Total (' . base_currency_symbol() . ')'],
                    'purchase_order_number' => ['type' => 'string', 'label' => 'PO Number'],
                    'pos_location_id' => ['type' => 'integer', 'label' => 'POS Location ID'],
                    'delivered_date' => ['type' => 'datetime', 'label' => 'Delivered Date'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Order Date'],
                ],
                'relationships' => [
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                    ['target' => 'order_details', 'from_key' => 'id', 'to_key' => 'order_id'],
                    ['target' => 'inventory_locations', 'from_key' => 'pos_location_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'order_details',
                'table_name' => 'order_details',
                'display_name' => 'Order Line Items',
                'category' => 'Sales',
                'date_column' => 'created_at',
                'search_keywords' => ['item', 'items', 'line item', 'sold', 'best selling', 'top selling', 'units', 'quantity', 'product sales', 'category sales', 'brand sales', 'تفاصيل الطلب', 'الأكثر مبيعاً'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Line Item ID'],
                    'order_id' => ['type' => 'integer', 'label' => 'Order ID'],
                    'seller_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'product_id' => ['type' => 'integer', 'label' => 'Product ID'],
                    'seller_product_id' => ['type' => 'integer', 'label' => 'Seller Offer ID'],
                    'variation' => ['type' => 'string', 'label' => 'Variation'],
                    'price' => ['type' => 'currency', 'label' => 'Line Total Price (' . base_currency_symbol() . ')'],
                    'tax' => ['type' => 'currency', 'label' => 'Tax (' . base_currency_symbol() . ')'],
                    'shipping_cost' => ['type' => 'currency', 'label' => 'Shipping Cost (' . base_currency_symbol() . ')'],
                    'quantity' => ['type' => 'integer', 'label' => 'Quantity Sold'],
                    'payment_status' => ['type' => 'string', 'label' => 'Payment Status'],
                    'delivery_status' => ['type' => 'string', 'label' => 'Delivery Status'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id'],
                    ['target' => 'products', 'from_key' => 'product_id', 'to_key' => 'id'],
                    ['target' => 'seller_products', 'from_key' => 'seller_product_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'seller_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'products',
                'table_name' => 'products',
                'display_name' => 'Spare Parts Catalog',
                'category' => 'Catalog',
                'date_column' => 'created_at',
                'search_keywords' => ['product', 'products', 'part', 'parts', 'spare', 'catalog', 'oem', 'sku', 'price', 'stock', 'low stock', 'out of stock', 'rating', 'warranty', 'published', 'منتجات', 'قطع غيار', 'كتالوج'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Product ID'],
                    'name' => ['type' => 'string', 'label' => 'Product Name'],
                    'added_by' => ['type' => 'string', 'label' => 'Added By'],
                    'user_id' => ['type' => 'integer', 'label' => 'Owner User ID'],
                    'category_id' => ['type' => 'integer', 'label' => 'Category ID'],
                    'brand_id' => ['type' => 'integer', 'label' => 'Brand ID'],
                    'unit_price' => ['type' => 'currency', 'label' => 'Unit Price (' . base_currency_symbol() . ')'],
                    'purchase_price' => ['type' => 'currency', 'label' => 'Purchase Cost (' . base_currency_symbol() . ')'],
                    'current_stock' => ['type' => 'integer', 'label' => 'Current Stock'],
                    'low_stock_quantity' => ['type' => 'integer', 'label' => 'Low Stock Threshold'],
                    'num_of_sale' => ['type' => 'integer', 'label' => 'Total Sales Count'],
                    'rating' => ['type' => 'number', 'label' => 'Rating'],
                    'oem_number' => ['type' => 'string', 'label' => 'OEM Number'],
                    'part_number' => ['type' => 'string', 'label' => 'Part Number'],
                    'part_condition' => ['type' => 'string', 'label' => 'Part Condition'],
                    'part_type' => ['type' => 'string', 'label' => 'Part Type'],
                    'quality_grade' => ['type' => 'string', 'label' => 'Quality Grade'],
                    'published' => ['type' => 'boolean', 'label' => 'Published'],
                    'approved' => ['type' => 'boolean', 'label' => 'Approved'],
                    'show_price' => ['type' => 'boolean', 'label' => 'Price Visible'],
                    'featured' => ['type' => 'boolean', 'label' => 'Featured'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'categories', 'from_key' => 'category_id', 'to_key' => 'id'],
                    ['target' => 'brands', 'from_key' => 'brand_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'categories',
                'table_name' => 'categories',
                'display_name' => 'Product Categories',
                'category' => 'Catalog',
                'date_column' => 'created_at',
                'search_keywords' => ['category', 'categories', 'commission', 'فئة', 'فئات', 'تصنيف'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Category ID'],
                    'name' => ['type' => 'string', 'label' => 'Category Name'],
                    'parent_id' => ['type' => 'integer', 'label' => 'Parent Category ID'],
                    'level' => ['type' => 'integer', 'label' => 'Hierarchy Level'],
                    'commision_rate' => ['type' => 'number', 'label' => 'Commission Rate (%)'],
                    'featured' => ['type' => 'boolean', 'label' => 'Featured'],
                    'top' => ['type' => 'boolean', 'label' => 'Top Category'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [],
            ],
            [
                'entity_key' => 'brands',
                'table_name' => 'brands',
                'display_name' => 'Brands',
                'category' => 'Catalog',
                'date_column' => 'created_at',
                'search_keywords' => ['brand', 'brands', 'manufacturer', 'ماركة', 'علامة تجارية'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Brand ID'],
                    'name' => ['type' => 'string', 'label' => 'Brand Name'],
                    'top' => ['type' => 'boolean', 'label' => 'Top Brand'],
                    'slug' => ['type' => 'string', 'label' => 'Slug'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [],
            ],
            [
                'entity_key' => 'users',
                'table_name' => 'users',
                'display_name' => 'Users & Customers',
                'category' => 'Customers',
                'date_column' => 'created_at',
                'search_keywords' => ['user', 'users', 'customer', 'customers', 'buyer', 'buyers', 'b2b', 'seller', 'registration', 'signup', 'city', 'banned', 'عملاء', 'مستخدمين', 'تسجيل'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'User ID'],
                    'name' => ['type' => 'string', 'label' => 'Full Name'],
                    'email' => ['type' => 'string', 'label' => 'Email'],
                    'phone' => ['type' => 'string', 'label' => 'Phone'],
                    'user_type' => ['type' => 'string', 'label' => 'User Type'],
                    'account_type' => ['type' => 'string', 'label' => 'Account Type'],
                    'company_name' => ['type' => 'string', 'label' => 'Company Name'],
                    'business_type' => ['type' => 'string', 'label' => 'Business Type'],
                    'b2b_status' => ['type' => 'string', 'label' => 'B2B Verification Status'],
                    'country' => ['type' => 'string', 'label' => 'Country'],
                    'city' => ['type' => 'string', 'label' => 'City'],
                    'balance' => ['type' => 'currency', 'label' => 'Wallet Balance (' . base_currency_symbol() . ')'],
                    'banned' => ['type' => 'boolean', 'label' => 'Banned'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Joined Date'],
                ],
                'relationships' => [],
            ],
            [
                'entity_key' => 'shops',
                'table_name' => 'shops',
                'display_name' => 'Seller Shops',
                'category' => 'Sellers',
                'date_column' => 'created_at',
                'search_keywords' => ['shop', 'shops', 'store', 'vendor', 'seller', 'sellers', 'rating', 'commission', 'متاجر', 'بائعين', 'موردين'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Shop ID'],
                    'user_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'name' => ['type' => 'string', 'label' => 'Shop Name'],
                    'seller_type' => ['type' => 'string', 'label' => 'Seller Type'],
                    'phone' => ['type' => 'string', 'label' => 'Phone'],
                    'rating' => ['type' => 'number', 'label' => 'Shop Rating'],
                    'num_of_reviews' => ['type' => 'integer', 'label' => 'Review Count'],
                    'num_of_sale' => ['type' => 'integer', 'label' => 'Total Sales'],
                    'verification_status' => ['type' => 'boolean', 'label' => 'Verified'],
                    'admin_to_pay' => ['type' => 'currency', 'label' => 'Admin Payable (' . base_currency_symbol() . ')'],
                    'commission_percentage' => ['type' => 'number', 'label' => 'Commission (%)'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'businesses',
                'table_name' => 'businesses',
                'display_name' => 'Registered Businesses',
                'category' => 'Sellers',
                'date_column' => 'created_at',
                'search_keywords' => ['business', 'businesses', 'merchant', 'company', 'pos enabled', 'verified business', 'شركات', 'أعمال'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'owner_user_id' => ['type' => 'integer', 'label' => 'Owner User ID'],
                    'shop_id' => ['type' => 'integer', 'label' => 'Shop ID'],
                    'name' => ['type' => 'string', 'label' => 'Business Name'],
                    'email' => ['type' => 'string', 'label' => 'Business Email'],
                    'phone' => ['type' => 'string', 'label' => 'Phone'],
                    'trade_license_no' => ['type' => 'string', 'label' => 'Trade License'],
                    'vat_number' => ['type' => 'string', 'label' => 'VAT Number'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'pos_enabled' => ['type' => 'boolean', 'label' => 'POS Enabled'],
                    'verification_level' => ['type' => 'string', 'label' => 'Verification Level'],
                    'verified_at' => ['type' => 'datetime', 'label' => 'Verified Date'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'users', 'from_key' => 'owner_user_id', 'to_key' => 'id'],
                    ['target' => 'shops', 'from_key' => 'shop_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'seller_products',
                'table_name' => 'seller_products',
                'display_name' => 'Multi-Seller Offers',
                'category' => 'Catalog',
                'date_column' => 'created_at',
                'search_keywords' => ['offer', 'offers', 'seller product', 'listing', 'multi-seller', 'dispatch', 'warranty', 'عروض الموردين'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Offer ID'],
                    'product_id' => ['type' => 'integer', 'label' => 'Product ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'seller_user_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'shop_id' => ['type' => 'integer', 'label' => 'Shop ID'],
                    'seller_sku' => ['type' => 'string', 'label' => 'Seller SKU'],
                    'offer_type' => ['type' => 'string', 'label' => 'Offer Type'],
                    'condition' => ['type' => 'string', 'label' => 'Condition'],
                    'stock_qty' => ['type' => 'integer', 'label' => 'Offer Stock Qty'],
                    'reserved_qty' => ['type' => 'integer', 'label' => 'Reserved Qty'],
                    'dispatch_days' => ['type' => 'integer', 'label' => 'Dispatch Days'],
                    'warranty_months' => ['type' => 'integer', 'label' => 'Warranty (Months)'],
                    'status' => ['type' => 'string', 'label' => 'Approval Status'],
                    'is_active' => ['type' => 'boolean', 'label' => 'Active'],
                    'show_price' => ['type' => 'boolean', 'label' => 'Price Visible'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'products', 'from_key' => 'product_id', 'to_key' => 'id'],
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                    ['target' => 'shops', 'from_key' => 'shop_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'inventory_stocks',
                'table_name' => 'inventory_stocks',
                'display_name' => 'Unified Inventory Stocks',
                'category' => 'Inventory',
                'date_column' => 'updated_at',
                'search_keywords' => ['inventory', 'stock', 'stocks', 'warehouse', 'on hand', 'reserved', 'damaged', 'low stock', 'valuation', 'مخزون', 'مستودع', 'جرد'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Stock Record ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'location_id' => ['type' => 'integer', 'label' => 'Location ID'],
                    'product_id' => ['type' => 'integer', 'label' => 'Product ID'],
                    'seller_product_id' => ['type' => 'integer', 'label' => 'Seller Offer ID'],
                    'variant' => ['type' => 'string', 'label' => 'Variant'],
                    'on_hand' => ['type' => 'integer', 'label' => 'On Hand Qty'],
                    'reserved' => ['type' => 'integer', 'label' => 'Reserved Qty'],
                    'damaged' => ['type' => 'integer', 'label' => 'Damaged Qty'],
                    'in_transit' => ['type' => 'integer', 'label' => 'In Transit Qty'],
                    'average_cost' => ['type' => 'currency', 'label' => 'Average Cost (' . base_currency_symbol() . ')'],
                    'low_stock_threshold' => ['type' => 'integer', 'label' => 'Low Stock Threshold'],
                    'last_synced_at' => ['type' => 'datetime', 'label' => 'Last Synced'],
                    'updated_at' => ['type' => 'datetime', 'label' => 'Last Updated'],
                ],
                'relationships' => [
                    ['target' => 'products', 'from_key' => 'product_id', 'to_key' => 'id'],
                    ['target' => 'inventory_locations', 'from_key' => 'location_id', 'to_key' => 'id'],
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'inventory_locations',
                'table_name' => 'inventory_locations',
                'display_name' => 'Inventory Warehouses & Branches',
                'category' => 'Inventory',
                'date_column' => 'created_at',
                'search_keywords' => ['location', 'locations', 'warehouse', 'branch', 'branches', 'fulfillment', 'فروع', 'مستودعات'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Location ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'name' => ['type' => 'string', 'label' => 'Location Name'],
                    'code' => ['type' => 'string', 'label' => 'Location Code'],
                    'type' => ['type' => 'string', 'label' => 'Location Type'],
                    'address' => ['type' => 'string', 'label' => 'Address'],
                    'online_fulfillment_enabled' => ['type' => 'boolean', 'label' => 'Online Fulfillment'],
                    'is_active' => ['type' => 'boolean', 'label' => 'Active'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'pos_invoices',
                'table_name' => 'pos_invoices',
                'display_name' => 'POS Invoices',
                'category' => 'POS',
                'date_column' => 'created_at',
                'search_keywords' => ['pos', 'invoice', 'invoices', 'receipt', 'counter sale', 'zatca', 'فواتير', 'نقطة بيع'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'POS Invoice ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'order_id' => ['type' => 'integer', 'label' => 'Order ID'],
                    'invoice_number' => ['type' => 'string', 'label' => 'Invoice Number'],
                    'type' => ['type' => 'string', 'label' => 'Invoice Type'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Issued Date'],
                ],
                'relationships' => [
                    ['target' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id'],
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'pos_expenses',
                'table_name' => 'pos_expenses',
                'display_name' => 'POS Operational Expenses',
                'category' => 'POS',
                'date_column' => 'expense_date',
                'search_keywords' => ['expense', 'expenses', 'cost', 'spending', 'pos expense', 'مصروفات', 'نفقات'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Expense ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'location_id' => ['type' => 'integer', 'label' => 'Location ID'],
                    'amount' => ['type' => 'currency', 'label' => 'Amount (' . base_currency_symbol() . ')'],
                    'expense_date' => ['type' => 'date', 'label' => 'Expense Date'],
                    'payment_method' => ['type' => 'string', 'label' => 'Payment Method'],
                    'description' => ['type' => 'string', 'label' => 'Description'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Recorded Date'],
                ],
                'relationships' => [
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                    ['target' => 'inventory_locations', 'from_key' => 'location_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'rfq_requests',
                'table_name' => 'rfq_requests',
                'display_name' => 'B2B RFQ Requests',
                'category' => 'B2B & RFQ',
                'date_column' => 'created_at',
                'search_keywords' => ['rfq', 'rfqs', 'request for quote', 'quotation', 'b2b', 'bulk', 'procurement', 'طلبات التسعير'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'RFQ ID'],
                    'reference_code' => ['type' => 'string', 'label' => 'RFQ Reference'],
                    'title' => ['type' => 'string', 'label' => 'RFQ Title'],
                    'user_id' => ['type' => 'integer', 'label' => 'Buyer User ID'],
                    'company_name' => ['type' => 'string', 'label' => 'Buyer Company'],
                    'city' => ['type' => 'string', 'label' => 'City'],
                    'status' => ['type' => 'string', 'label' => 'RFQ Status'],
                    'quoted_total' => ['type' => 'currency', 'label' => 'Quoted Total (' . base_currency_symbol() . ')'],
                    'required_by_date' => ['type' => 'date', 'label' => 'Required By'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Submitted Date'],
                ],
                'relationships' => [
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'rfq_quotes',
                'table_name' => 'rfq_quotes',
                'display_name' => 'Supplier RFQ Quotes',
                'category' => 'B2B & RFQ',
                'date_column' => 'created_at',
                'search_keywords' => ['quote', 'quotes', 'rfq quote', 'supplier quote', 'عروض أسعار'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Quote ID'],
                    'rfq_request_id' => ['type' => 'integer', 'label' => 'RFQ Request ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Supplier Business ID'],
                    'quote_code' => ['type' => 'string', 'label' => 'Quote Code'],
                    'subtotal' => ['type' => 'currency', 'label' => 'Subtotal (' . base_currency_symbol() . ')'],
                    'tax_total' => ['type' => 'currency', 'label' => 'Tax (' . base_currency_symbol() . ')'],
                    'grand_total' => ['type' => 'currency', 'label' => 'Grand Total (' . base_currency_symbol() . ')'],
                    'delivery_days' => ['type' => 'integer', 'label' => 'Delivery Days'],
                    'status' => ['type' => 'string', 'label' => 'Quote Status'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Quoted Date'],
                ],
                'relationships' => [
                    ['target' => 'rfq_requests', 'from_key' => 'rfq_request_id', 'to_key' => 'id'],
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'garages',
                'table_name' => 'garages',
                'display_name' => 'Verified Garages & Workshops',
                'category' => 'Garages',
                'date_column' => 'created_at',
                'search_keywords' => ['garage', 'garages', 'workshop', 'workshops', 'mechanic', 'service center', 'ورش', 'ورشة', 'صيانة'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Garage ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'name' => ['type' => 'string', 'label' => 'Garage Name'],
                    'city' => ['type' => 'string', 'label' => 'City'],
                    'district' => ['type' => 'string', 'label' => 'District'],
                    'phone' => ['type' => 'string', 'label' => 'Phone'],
                    'service_bay_count' => ['type' => 'integer', 'label' => 'Service Bays'],
                    'accepts_walkins' => ['type' => 'boolean', 'label' => 'Accepts Walk-ins'],
                    'accepts_home_service' => ['type' => 'boolean', 'label' => 'Home Service'],
                    'rating' => ['type' => 'number', 'label' => 'Rating'],
                    'reviews_count' => ['type' => 'integer', 'label' => 'Reviews'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'is_featured' => ['type' => 'boolean', 'label' => 'Featured'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Registered Date'],
                ],
                'relationships' => [
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'service_bookings',
                'table_name' => 'service_bookings',
                'display_name' => 'Garage Service Bookings',
                'category' => 'Garages',
                'date_column' => 'scheduled_date',
                'search_keywords' => ['booking', 'bookings', 'appointment', 'appointments', 'service booking', 'حجوزات', 'مواعيد'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Booking ID'],
                    'booking_code' => ['type' => 'string', 'label' => 'Booking Code'],
                    'garage_id' => ['type' => 'integer', 'label' => 'Garage ID'],
                    'customer_user_id' => ['type' => 'integer', 'label' => 'Customer User ID'],
                    'scheduled_date' => ['type' => 'date', 'label' => 'Scheduled Date'],
                    'vehicle_make' => ['type' => 'string', 'label' => 'Vehicle Make'],
                    'vehicle_model' => ['type' => 'string', 'label' => 'Vehicle Model'],
                    'vehicle_year' => ['type' => 'integer', 'label' => 'Vehicle Year'],
                    'service_location_type' => ['type' => 'string', 'label' => 'Location Type'],
                    'quoted_price' => ['type' => 'currency', 'label' => 'Quoted Price (' . base_currency_symbol() . ')'],
                    'final_price' => ['type' => 'currency', 'label' => 'Final Price (' . base_currency_symbol() . ')'],
                    'status' => ['type' => 'string', 'label' => 'Booking Status'],
                    'payment_status' => ['type' => 'string', 'label' => 'Payment Status'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'garages', 'from_key' => 'garage_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'customer_user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'payout_requests',
                'table_name' => 'payout_requests',
                'display_name' => 'Seller Payout Requests',
                'category' => 'Finance',
                'date_column' => 'requested_at',
                'search_keywords' => ['payout', 'payouts', 'withdrawal', 'settlement', 'finance', 'تحويلات', 'مستحقات'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Payout ID'],
                    'payout_code' => ['type' => 'string', 'label' => 'Payout Code'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'seller_user_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'amount' => ['type' => 'currency', 'label' => 'Amount (' . base_currency_symbol() . ')'],
                    'payout_method' => ['type' => 'string', 'label' => 'Payout Method'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'requested_at' => ['type' => 'datetime', 'label' => 'Requested Date'],
                    'processed_at' => ['type' => 'datetime', 'label' => 'Processed Date'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Created Date'],
                ],
                'relationships' => [
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'seller_user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'disputes',
                'table_name' => 'disputes',
                'display_name' => 'Order Disputes',
                'category' => 'Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['dispute', 'disputes', 'claim', 'complaint', 'issue', 'نزاعات', 'شكاوى'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Dispute ID'],
                    'dispute_code' => ['type' => 'string', 'label' => 'Dispute Code'],
                    'order_id' => ['type' => 'integer', 'label' => 'Order ID'],
                    'buyer_user_id' => ['type' => 'integer', 'label' => 'Buyer User ID'],
                    'business_id' => ['type' => 'integer', 'label' => 'Business ID'],
                    'reason_code' => ['type' => 'string', 'label' => 'Reason Code'],
                    'claimed_amount' => ['type' => 'currency', 'label' => 'Claimed Amount (' . base_currency_symbol() . ')'],
                    'resolved_amount' => ['type' => 'currency', 'label' => 'Resolved Amount (' . base_currency_symbol() . ')'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'resolved_at' => ['type' => 'datetime', 'label' => 'Resolved Date'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Opened Date'],
                ],
                'relationships' => [
                    ['target' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id'],
                    ['target' => 'businesses', 'from_key' => 'business_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'buyer_user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'refund_requests',
                'table_name' => 'refund_requests',
                'display_name' => 'Refund & Return Requests',
                'category' => 'Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['refund', 'refunds', 'return', 'returns', 'damaged', 'restock', 'استرجاع', 'مرتجعات'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Refund ID'],
                    'user_id' => ['type' => 'integer', 'label' => 'Customer User ID'],
                    'order_id' => ['type' => 'integer', 'label' => 'Order ID'],
                    'seller_id' => ['type' => 'integer', 'label' => 'Seller User ID'],
                    'refund_amount' => ['type' => 'currency', 'label' => 'Refund Amount (' . base_currency_symbol() . ')'],
                    'refund_status' => ['type' => 'integer', 'label' => 'Refund Status'],
                    'seller_approval' => ['type' => 'integer', 'label' => 'Seller Approval'],
                    'admin_approval' => ['type' => 'integer', 'label' => 'Admin Approval'],
                    'inspection_status' => ['type' => 'string', 'label' => 'Inspection Status'],
                    'resalable_qty' => ['type' => 'integer', 'label' => 'Resalable Qty'],
                    'damaged_qty' => ['type' => 'integer', 'label' => 'Damaged Qty'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Requested Date'],
                ],
                'relationships' => [
                    ['target' => 'orders', 'from_key' => 'order_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'ai_usage_records',
                'table_name' => 'ai_usage_records',
                'display_name' => 'AI Usage & Cost Analytics',
                'category' => 'AI Operations',
                'date_column' => 'usage_date',
                'search_keywords' => ['ai usage', 'token', 'tokens', 'ai cost', 'provider usage', 'model usage', 'استهلاك الذكاء'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Usage ID'],
                    'usage_date' => ['type' => 'date', 'label' => 'Usage Date'],
                    'feature_key' => ['type' => 'string', 'label' => 'AI Feature'],
                    'provider_slug' => ['type' => 'string', 'label' => 'Provider'],
                    'model_identifier' => ['type' => 'string', 'label' => 'Model'],
                    'requests_count' => ['type' => 'integer', 'label' => 'Requests'],
                    'success_count' => ['type' => 'integer', 'label' => 'Successes'],
                    'failed_count' => ['type' => 'integer', 'label' => 'Failures'],
                    'fallback_count' => ['type' => 'integer', 'label' => 'Fallbacks'],
                    'input_tokens' => ['type' => 'integer', 'label' => 'Input Tokens'],
                    'output_tokens' => ['type' => 'integer', 'label' => 'Output Tokens'],
                    'total_tokens' => ['type' => 'integer', 'label' => 'Total Tokens'],
                    'estimated_cost_usd' => ['type' => 'number', 'label' => 'Est. Cost (USD)'],
                    'estimated_cost_sar' => ['type' => 'currency', 'label' => 'Est. Cost (' . base_currency_symbol() . ')'],
                    'total_duration_ms' => ['type' => 'integer', 'label' => 'Total Latency (ms)'],
                ],
                'relationships' => [],
            ],
            [
                'entity_key' => 'ai_request_logs',
                'table_name' => 'ai_request_logs',
                'display_name' => 'AI API Request Logs',
                'category' => 'AI Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['ai log', 'ai logs', 'api log', 'latency', 'error category', 'fallback', 'سجل الذكاء'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Log ID'],
                    'feature_key' => ['type' => 'string', 'label' => 'AI Feature'],
                    'provider_slug' => ['type' => 'string', 'label' => 'Provider'],
                    'model_identifier' => ['type' => 'string', 'label' => 'Model'],
                    'routing_strategy' => ['type' => 'string', 'label' => 'Routing Strategy'],
                    'was_fallback' => ['type' => 'boolean', 'label' => 'Was Fallback'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'http_status' => ['type' => 'integer', 'label' => 'HTTP Status'],
                    'error_category' => ['type' => 'string', 'label' => 'Error Category'],
                    'total_tokens' => ['type' => 'integer', 'label' => 'Total Tokens'],
                    'estimated_cost_sar' => ['type' => 'currency', 'label' => 'Est. Cost (' . base_currency_symbol() . ')'],
                    'duration_ms' => ['type' => 'integer', 'label' => 'Duration (ms)'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Timestamp'],
                ],
                'relationships' => [],
            ],
            [
                'entity_key' => 'ai_conversations',
                'table_name' => 'ai_conversations',
                'display_name' => 'AI Assistant Conversations',
                'category' => 'AI Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['conversation', 'conversations', 'chat', 'chats', 'assistant', 'ai chat', 'chat history', 'محادثات', 'سجل المحادثات'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Conversation ID'],
                    'uuid' => ['type' => 'string', 'label' => 'Conversation UUID'],
                    'user_id' => ['type' => 'integer', 'label' => 'User ID'],
                    'title' => ['type' => 'string', 'label' => 'Conversation Title'],
                    'language' => ['type' => 'string', 'label' => 'Language'],
                    'entry_source' => ['type' => 'string', 'label' => 'Entry Source'],
                    'message_count' => ['type' => 'integer', 'label' => 'Message Count'],
                    'last_message_at' => ['type' => 'datetime', 'label' => 'Last Message At'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Started At'],
                ],
                'relationships' => [
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'ai_conversation_messages',
                'table_name' => 'ai_conversation_messages',
                'display_name' => 'AI Assistant Chat & Replies',
                'category' => 'AI Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['message', 'messages', 'chat', 'reply', 'replies', 'assistant reply', 'user question', 'prompt', 'ردود المساعد', 'رسائل'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Message ID'],
                    'conversation_id' => ['type' => 'integer', 'label' => 'Conversation ID'],
                    'role' => ['type' => 'string', 'label' => 'Sender Role'],
                    'content' => ['type' => 'string', 'label' => 'Chat / Reply Content'],
                    'language' => ['type' => 'string', 'label' => 'Language'],
                    'provider_slug' => ['type' => 'string', 'label' => 'Provider'],
                    'model_identifier' => ['type' => 'string', 'label' => 'Model'],
                    'input_tokens' => ['type' => 'integer', 'label' => 'Input Tokens'],
                    'output_tokens' => ['type' => 'integer', 'label' => 'Output Tokens'],
                    'latency_ms' => ['type' => 'integer', 'label' => 'Latency (ms)'],
                    'status' => ['type' => 'string', 'label' => 'Status'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Timestamp'],
                ],
                'relationships' => [
                    ['target' => 'ai_conversations', 'from_key' => 'conversation_id', 'to_key' => 'id'],
                ],
            ],
            [
                'entity_key' => 'ai_safety_events',
                'table_name' => 'ai_safety_events',
                'display_name' => 'AI Assistant Safety Events',
                'category' => 'AI Operations',
                'date_column' => 'created_at',
                'search_keywords' => ['safety', 'safety event', 'brake warning', 'stop driving', 'critical alert', 'تنبيهات السلامة'],
                'columns' => [
                    'id' => ['type' => 'integer', 'label' => 'Event ID'],
                    'conversation_id' => ['type' => 'integer', 'label' => 'Conversation ID'],
                    'user_id' => ['type' => 'integer', 'label' => 'User ID'],
                    'severity' => ['type' => 'string', 'label' => 'Severity'],
                    'stop_driving' => ['type' => 'boolean', 'label' => 'Stop Driving Alert'],
                    'created_at' => ['type' => 'datetime', 'label' => 'Triggered At'],
                ],
                'relationships' => [
                    ['target' => 'ai_conversations', 'from_key' => 'conversation_id', 'to_key' => 'id'],
                    ['target' => 'users', 'from_key' => 'user_id', 'to_key' => 'id'],
                ],
            ],
        ];
    }
}
