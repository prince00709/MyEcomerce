<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponseTrait;
use App\Http\Traits\ChecksAdminPermissions;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductStock;
use App\Models\ProductTranslation;
use App\Models\ProductsExport;
use App\Models\Upload;
use App\Models\User;
use App\Services\MetaCatalogFeedService;
use App\Services\PricingService;
use App\Services\ProductService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Facades\Excel;

class AdminCatalogToolsController extends Controller
{
    use ApiResponseTrait;
    use ChecksAdminPermissions;

    public function __construct(
        private readonly MetaCatalogFeedService $metaCatalogFeedService,
        private readonly ProductService $productService,
    ) {}

    /** Neutralize spreadsheet formula injection characters in CSV exports. */
    private function sanitizeCsvCell(mixed $value): mixed
    {
        if (!is_string($value) || $value === '') {
            return $value;
        }
        $first = $value[0];
        if (in_array($first, ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $value;
        }
        return $value;
    }

    // =========================================================================
    // 1. CATEGORY-WISE PRODUCT DISCOUNT
    // =========================================================================

    public function categoryDiscounts(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_category_discounts', 'manage_categories', 'view_products'])) {
            return $denied;
        }
        $query = Category::with(['category_translations', 'parentCategory', 'sellerDiscounts'])
            ->withCount([
                'products as inhouse_products_count' => fn ($q) => $q->where('added_by', 'admin'),
                'products as seller_products_count' => fn ($q) => $q->where('added_by', 'seller'),
            ])
            ->orderByDesc('order_level')
            ->orderBy('id');

        if ($request->filled('search')) {
            $s = trim((string) $request->search);
            $query->where('name', 'like', "%{$s}%");
        }
        if ($request->filled('discounted_only') && $request->boolean('discounted_only')) {
            $query->where(function ($q) {
                $q->where('discount', '>', 0);
                if (Schema::hasColumn('categories', 'wholesale_discount')) {
                    $q->orWhere('wholesale_discount', '>', 0);
                }
            });
        }

        $perPage = min(50, max(10, (int) $request->integer('per_page', 15)));
        $cats = $query->paginate($perPage);

        $items = $cats->getCollection()->map(function (Category $cat) {
            $applyToSeller = (bool) ($cat->apply_to_seller_products ?? false);
            $applyToSubcategories = (bool) ($cat->apply_to_subcategories ?? true);

            return [
                'id' => $cat->id,
                'name' => $cat->getTranslation('name'),
                'parent_id' => (int) $cat->parent_id,
                'parent_name' => $cat->parentCategory?->getTranslation('name'),
                'digital' => (bool) $cat->digital,
                'icon' => $cat->icon ? uploaded_asset($cat->icon) : null,
                'inhouse_products_count' => (int) ($cat->inhouse_products_count ?? 0),
                'seller_products_count' => (int) ($cat->seller_products_count ?? 0),
                'seller_discount_enabled' => $applyToSeller,
                'apply_to_seller_products' => $applyToSeller,
                'apply_to_subcategories' => $applyToSubcategories,
                'discount' => (float) ($cat->discount ?? 0),
                'discount_type' => ($cat->discount_type ?? 'percent') === 'amount' ? 'amount' : 'percent',
                'discount_start_date' => $cat->discount_start_date
                    ? date('Y-m-d\TH:i', (int) $cat->discount_start_date)
                    : null,
                'discount_end_date' => $cat->discount_end_date
                    ? date('Y-m-d\TH:i', (int) $cat->discount_end_date)
                    : null,
                'wholesale_discount' => (float) ($cat->wholesale_discount ?? 0),
                'wholesale_discount_type' => ($cat->wholesale_discount_type ?? 'percent') === 'amount' ? 'amount' : 'percent',
                'wholesale_discount_start_date' => $cat->wholesale_discount_start_date
                    ? date('Y-m-d\TH:i', (int) $cat->wholesale_discount_start_date)
                    : null,
                'wholesale_discount_end_date' => $cat->wholesale_discount_end_date
                    ? date('Y-m-d\TH:i', (int) $cat->wholesale_discount_end_date)
                    : null,
            ];
        })->values();

        return $this->paginatedResponse($cats, $items);
    }

    public function setCategoryDiscount(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_category_discounts', 'manage_categories'])) {
            return $denied;
        }
        $validated = $request->validate([
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'discount' => ['required', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,amount'],
            'start_date' => ['nullable', 'string'],
            'end_date' => ['nullable', 'string'],
            'wholesale_discount' => ['nullable', 'numeric', 'min:0'],
            'wholesale_discount_type' => ['nullable', 'in:percent,amount'],
            'wholesale_start_date' => ['nullable', 'string'],
            'wholesale_end_date' => ['nullable', 'string'],
            'seller_product_discount' => ['nullable', 'boolean'],
            'apply_to_seller_products' => ['nullable', 'boolean'],
            'apply_to_subcategories' => ['nullable', 'boolean'],
        ]);

        $retailType = ($validated['discount_type'] ?? 'percent') === 'amount' ? 'amount' : 'percent';
        if ($retailType === 'percent' && (float) $validated['discount'] > 100) {
            return $this->errorResponse(translate('Retail percent discount cannot exceed 100%.'), 422);
        }

        $wholesaleType = ($validated['wholesale_discount_type'] ?? 'percent') === 'amount' ? 'amount' : 'percent';
        if (array_key_exists('wholesale_discount', $validated) && $wholesaleType === 'percent' && (float) ($validated['wholesale_discount'] ?? 0) > 100) {
            return $this->errorResponse(translate('Wholesale percent discount cannot exceed 100%.'), 422);
        }

        $startTs = !empty($validated['start_date']) ? strtotime($validated['start_date']) : null;
        $endTs = !empty($validated['end_date']) ? strtotime($validated['end_date']) : null;
        if ($startTs && $endTs && $endTs < $startTs) {
            return $this->errorResponse(translate('Retail discount end date must be after start date.'), 422);
        }

        $wsStartTs = !empty($validated['wholesale_start_date']) ? strtotime($validated['wholesale_start_date']) : null;
        $wsEndTs = !empty($validated['wholesale_end_date']) ? strtotime($validated['wholesale_end_date']) : null;
        if ($wsStartTs && $wsEndTs && $wsEndTs < $wsStartTs) {
            return $this->errorResponse(translate('Wholesale discount end date must be after start date.'), 422);
        }

        $applyToSeller = array_key_exists('apply_to_seller_products', $validated)
            ? (bool) $validated['apply_to_seller_products']
            : !empty($validated['seller_product_discount']);

        $payload = [
            'category_id' => (int) $validated['category_id'],
            'discount' => (float) $validated['discount'],
            'discount_type' => $retailType,
            'start_date' => $startTs,
            'end_date' => $endTs,
            'apply_to_seller_products' => $applyToSeller ? 1 : 0,
            'seller_product_discount' => $applyToSeller ? 1 : 0,
        ];

        if (array_key_exists('apply_to_subcategories', $validated)) {
            $payload['apply_to_subcategories'] = (bool) $validated['apply_to_subcategories'];
        }
        if (array_key_exists('wholesale_discount', $validated)) {
            $payload['wholesale_discount'] = (float) ($validated['wholesale_discount'] ?? 0);
            $payload['wholesale_discount_type'] = $wholesaleType;
            $payload['wholesale_start_date'] = $wsStartTs;
            $payload['wholesale_end_date'] = $wsEndTs;
        }

        $ok = $this->productService->setCategoryWiseDiscount($payload);

        if (!$ok) {
            return $this->errorResponse(translate('Failed to apply category discount.'), 422);
        }

        PricingService::flush();
        $cat = Category::find((int) $validated['category_id']);

        return $this->successResponse([
            'category_id' => (int) $validated['category_id'],
            'discount' => (float) ($cat?->discount ?? $validated['discount']),
            'discount_type' => ($cat?->discount_type ?? $retailType),
            'wholesale_discount' => (float) ($cat?->wholesale_discount ?? 0),
            'wholesale_discount_type' => ($cat?->wholesale_discount_type ?? $wholesaleType),
            'apply_to_subcategories' => (bool) ($cat?->apply_to_subcategories ?? true),
            'apply_to_seller_products' => (bool) ($cat?->apply_to_seller_products ?? $applyToSeller),
        ], translate('Category wise discount saved without modifying individual product discounts.'));
    }

    // =========================================================================
    // 2. PRODUCT BULK IMPORT & BULK EXPORT
    // =========================================================================

    public function bulkImportMeta(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products', 'view_products'])) {
            return $denied;
        }
        $categories = Category::with('category_translations')
            ->orderByDesc('order_level')
            ->orderBy('id')
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->getTranslation('name'),
                'parent_id' => (int) $c->parent_id,
                'level' => (int) $c->level,
            ])->values();

        $brands = Brand::with('brand_translations')
            ->orderBy('name')
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'name' => $b->getTranslation('name'),
            ])->values();

        return $this->successResponse([
            'categories' => $categories,
            'brands' => $brands,
            'total_products' => Product::count(),
        ]);
    }

    public function bulkImportTemplate(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products', 'view_products'])) {
            return $denied;
        }
        $headers = [
            'name',
            'description',
            'category_id',
            'multi_categories',
            'brand_id',
            'unit_price',
            'unit',
            'current_stock',
            'sku',
            'oem_number',
            'part_type',
            'tags',
            'est_shipping_days',
            'meta_title',
            'meta_description',
            'thumbnail_img',
            'photos',
            'video_provider',
            'video_link',
            'slug',
        ];

        $sampleCategoryId = Category::orderByDesc('order_level')->value('id') ?? 1;
        $sampleBrandId = Brand::value('id') ?? 1;

        $example = [
            'Toyota Genuine Engine Oil Filter 90915-YZZD4',
            'Genuine OEM oil filter for Toyota Camry, RAV4, and Highlander.',
            $sampleCategoryId,
            (string) $sampleCategoryId,
            $sampleBrandId,
            '45.00',
            'Pc',
            '50',
            'TOY-90915-YZZD4',
            '90915-YZZD4',
            'OEM',
            'oil filter,toyota,genuine,engine',
            '2',
            'Toyota Genuine Engine Oil Filter 90915-YZZD4',
            'Original Toyota engine oil filter with fast delivery across KSA.',
            '',
            '',
            'youtube',
            '',
            'toyota-genuine-engine-oil-filter-90915-yzzd4',
        ];

        $stream = fopen('php://temp', 'w+');
        fputcsv($stream, $headers);
        fputcsv($stream, $example);
        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="ecomercenext_product_bulk_template.csv"',
        ]);
    }

    public function bulkImportReference(string $type, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products', 'view_products'])) {
            return $denied;
        }
        $type = strtolower($type);
        if (!in_array($type, ['categories', 'brands'], true)) {
            return $this->errorResponse('Invalid reference type.', 404);
        }

        $stream = fopen('php://temp', 'w+');

        if ($type === 'categories') {
            fputcsv($stream, ['id', 'name', 'parent_id', 'level']);
            $rows = Category::with('category_translations')->orderByDesc('order_level')->orderBy('id')->get();
            foreach ($rows as $c) {
                fputcsv($stream, [$c->id, $this->sanitizeCsvCell($c->getTranslation('name')), $c->parent_id, $c->level]);
            }
            $filename = 'ecomercenext_categories_reference.csv';
        } else {
            fputcsv($stream, ['id', 'name']);
            $rows = Brand::with('brand_translations')->orderBy('name')->get();
            foreach ($rows as $b) {
                fputcsv($stream, [$b->id, $this->sanitizeCsvCell($b->getTranslation('name'))]);
            }
            $filename = 'ecomercenext_brands_reference.csv';
        }

        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
        ]);
    }

    public function bulkImport(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products'])) {
            return $denied;
        }
        $request->validate([
            'bulk_file' => ['required', 'file', 'mimes:csv,txt,xlsx,xls', 'max:20480'],
        ]);

        $file = $request->file('bulk_file');
        $ext = strtolower($file->getClientOriginalExtension());

        try {
            if (in_array($ext, ['xlsx', 'xls'], true)) {
                $sheets = Excel::toArray(new class {}, $file);
                $rawRows = $sheets[0] ?? [];
            } else {
                $rawRows = [];
                if (($handle = fopen($file->getRealPath(), 'r')) !== false) {
                    $firstLine = fgets($handle);
                    $delimiter = ',';
                    if ($firstLine !== false) {
                        $commaCount = substr_count($firstLine, ',');
                        $semicolonCount = substr_count($firstLine, ';');
                        $tabCount = substr_count($firstLine, "\t");
                        if ($semicolonCount > $commaCount && $semicolonCount >= $tabCount) {
                            $delimiter = ';';
                        } elseif ($tabCount > $commaCount) {
                            $delimiter = "\t";
                        }
                        rewind($handle);
                    }
                    while (($data = fgetcsv($handle, 0, $delimiter)) !== false) {
                        $rawRows[] = $data;
                    }
                    fclose($handle);
                }
            }
        } catch (\Throwable $e) {
            return $this->errorResponse('Could not parse uploaded file: ' . $e->getMessage(), 422);
        }

        if (count($rawRows) < 2) {
            return $this->errorResponse('The uploaded file contains no product rows.', 422);
        }

        $headerRow = array_map(function ($h) {
            $h = preg_replace('/^\xEF\xBB\xBF/', '', (string) $h);
            return strtolower(trim(str_replace([' ', '-'], '_', $h)));
        }, $rawRows[0]);

        $adminId = User::where('user_type', 'admin')->value('id') ?? auth()->id();
        $defaultCategoryId = Category::orderByDesc('order_level')->value('id') ?? Category::value('id');
        $productColumns = Schema::getColumnListing('products');
        $hasColumn = fn (string $col) => in_array($col, $productColumns, true);

        $imported = 0;
        $skipped = 0;
        $errors = [];

        foreach (array_slice($rawRows, 1) as $idx => $values) {
            $lineNum = $idx + 2;
            if (empty(array_filter($values, fn ($v) => trim((string) $v) !== ''))) {
                continue;
            }

            $row = [];
            foreach ($headerRow as $colIdx => $colName) {
                if ($colName !== '') {
                    $row[$colName] = isset($values[$colIdx]) ? trim((string) $values[$colIdx]) : '';
                }
            }

            $name = $row['name'] ?? '';
            $unitPrice = $row['unit_price'] ?? '';

            if ($name === '') {
                $skipped++;
                $errors[] = "Row {$lineNum}: Missing required 'name' column.";
                continue;
            }
            if ($unitPrice === '' || !is_numeric($unitPrice)) {
                $skipped++;
                $errors[] = "Row {$lineNum} ({$name}): 'unit_price' must be numeric.";
                continue;
            }

            try {
                DB::transaction(function () use ($row, $name, $unitPrice, $adminId, $hasColumn, $defaultCategoryId) {
                    $categoryId = !empty($row['category_id']) && is_numeric($row['category_id'])
                        ? (int) $row['category_id']
                        : ($defaultCategoryId ? (int) $defaultCategoryId : null);
                    if (!$categoryId) {
                        throw new \RuntimeException('No category found. Create a category before importing products.');
                    }
                    if (!Category::whereKey($categoryId)->exists()) {
                        throw new \RuntimeException("Category ID {$categoryId} was not found.");
                    }
                    $brandId = !empty($row['brand_id']) && is_numeric($row['brand_id'])
                        ? (int) $row['brand_id']
                        : null;
                    if ($brandId && !Brand::whereKey($brandId)->exists()) {
                        throw new \RuntimeException("Brand ID {$brandId} was not found.");
                    }
                    $stockQty = isset($row['current_stock']) && is_numeric($row['current_stock'])
                        ? max(0, (int) $row['current_stock'])
                        : 0;

                    $baseSlug = !empty($row['slug']) ? Str::slug($row['slug']) : Str::slug($name);
                    $slug = ($baseSlug ?: 'product') . '-' . Str::lower(Str::random(5));

                    $thumbId = !empty($row['thumbnail_img']) ? $this->createExternalUpload($row['thumbnail_img']) : null;
                    $photoIds = [];
                    if (!empty($row['photos'])) {
                        foreach (array_filter(array_map('trim', explode(',', $row['photos']))) as $url) {
                            $upId = $this->createExternalUpload($url);
                            if ($upId) {
                                $photoIds[] = $upId;
                            }
                        }
                    }

                    $data = [
                        'name' => $name,
                        'description' => $row['description'] ?? '',
                        'added_by' => 'admin',
                        'user_id' => $adminId,
                        'approved' => 1,
                        'published' => 1,
                        'category_id' => $categoryId,
                        'brand_id' => $brandId,
                        'video_provider' => !empty($row['video_provider']) ? $row['video_provider'] : 'youtube',
                        'video_link' => !empty($row['video_link']) ? $row['video_link'] : null,
                        'tags' => !empty($row['tags']) ? $row['tags'] : null,
                        'unit_price' => (float) $unitPrice,
                        'unit' => !empty($row['unit']) ? $row['unit'] : 'Pc',
                        'current_stock' => $stockQty,
                        'meta_title' => !empty($row['meta_title']) ? $row['meta_title'] : $name,
                        'meta_description' => $row['meta_description'] ?? '',
                        'est_shipping_days' => isset($row['est_shipping_days']) && is_numeric($row['est_shipping_days'])
                            ? (int) $row['est_shipping_days']
                            : null,
                        'colors' => json_encode([]),
                        'choice_options' => json_encode([]),
                        'variations' => json_encode([]),
                        'slug' => $slug,
                        'thumbnail_img' => $thumbId,
                        'photos' => implode(',', $photoIds),
                    ];

                    if ($hasColumn('oem_number') && !empty($row['oem_number'])) {
                        $data['oem_number'] = $row['oem_number'];
                    }
                    if ($hasColumn('part_number') && !empty($row['sku'])) {
                        $data['part_number'] = $row['sku'];
                    }
                    if ($hasColumn('part_type') && !empty($row['part_type'])) {
                        $data['part_type'] = $row['part_type'];
                    }

                    $product = Product::create($data);

                    ProductStock::create([
                        'product_id' => $product->id,
                        'qty' => $stockQty,
                        'price' => (float) $unitPrice,
                        'sku' => !empty($row['sku']) ? $row['sku'] : ($row['oem_number'] ?? ''),
                        'variant' => '',
                    ]);

                    $catIds = [];
                    if ($categoryId) {
                        $catIds[] = $categoryId;
                    }
                    if (!empty($row['multi_categories'])) {
                        $extraCatIds = array_values(array_filter(array_map(
                            fn ($cid) => is_numeric(trim($cid)) ? (int) trim($cid) : 0,
                            explode(',', $row['multi_categories'])
                        )));
                        if (!empty($extraCatIds)) {
                            $validExtraIds = Category::whereIn('id', $extraCatIds)->pluck('id')->all();
                            $catIds = array_merge($catIds, $validExtraIds);
                        }
                    }
                    foreach (array_unique($catIds) as $cid) {
                        ProductCategory::firstOrCreate([
                            'product_id' => $product->id,
                            'category_id' => $cid,
                        ]);
                    }

                    ProductTranslation::firstOrCreate(
                        ['product_id' => $product->id, 'lang' => 'en'],
                        ['name' => $name, 'unit' => $data['unit'], 'description' => $data['description']]
                    );
                });
                $imported++;
            } catch (\Throwable $e) {
                $skipped++;
                $errors[] = "Row {$lineNum} ({$name}): " . $e->getMessage();
            }
        }

        return $this->successResponse([
            'imported' => $imported,
            'skipped' => $skipped,
            'errors' => array_slice($errors, 0, 25),
        ], "Imported {$imported} product(s)" . ($skipped ? " ({$skipped} skipped)." : '.'));
    }

    public function bulkExportCount(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products', 'view_products'])) {
            return $denied;
        }
        $count = $this->filteredExportQuery($request)->count();

        return $this->successResponse([
            'count' => $count,
        ]);
    }

    public function bulkExport(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['bulk_import_export_products'])) {
            return $denied;
        }
        $format = strtolower((string) $request->input('format', 'csv'));
        if (!in_array($format, ['csv', 'xlsx'], true)) {
            $format = 'csv';
        }

        $products = $this->filteredExportQuery($request)
            ->with(['stocks', 'main_category.category_translations', 'brand.brand_translations', 'user'])
            ->orderBy('id')
            ->get();

        $headers = [
            'id',
            'name',
            'sku',
            'oem_number',
            'part_type',
            'category_id',
            'category_name',
            'brand_id',
            'brand_name',
            'added_by',
            'seller_name',
            'unit_price',
            'discount',
            'discount_type',
            'unit',
            'current_stock',
            'published',
            'approved',
            'featured',
            'todays_deal',
            'num_of_sale',
            'rating',
            'slug',
            'meta_title',
            'meta_description',
        ];

        $rows = $products->map(function (Product $p) {
            $qty = (int) ($p->stocks->sum('qty') ?: $p->current_stock);
            $sku = $p->stocks->first()?->sku ?: ($p->part_number ?? '');

            return [
                $p->id,
                $p->name,
                $sku,
                $p->oem_number ?? '',
                $p->part_type ?? 'OEM',
                $p->category_id ?? '',
                $p->main_category?->getTranslation('name') ?? '',
                $p->brand_id ?? '',
                $p->brand?->getTranslation('name') ?? '',
                $p->added_by,
                $p->user?->name ?? 'Admin',
                $p->unit_price,
                $p->discount ?? 0,
                $p->discount_type ?? 'amount',
                $p->unit ?? 'Pc',
                $qty,
                (int) $p->published,
                (int) $p->approved,
                (int) $p->featured,
                (int) $p->todays_deal,
                (int) $p->num_of_sale,
                round((float) ($p->rating ?? 0), 1),
                $p->slug,
                $p->meta_title ?? '',
                $p->meta_description ?? '',
            ];
        });

        if ($format === 'xlsx') {
            return Excel::download(
                new ProductsExport($rows, $headers),
                'ecomercenext_products_' . date('Ymd_His') . '.xlsx'
            );
        }

        $stream = fopen('php://temp', 'w+');
        fputcsv($stream, $headers);
        foreach ($rows as $row) {
            fputcsv($stream, array_map(fn ($cell) => $this->sanitizeCsvCell($cell), $row));
        }
        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="ecomercenext_products_' . date('Ymd_His') . '.csv"',
        ]);
    }

    // =========================================================================
    // 3. META CATALOG FEED (FACEBOOK / INSTAGRAM COMMERCE)
    // =========================================================================

    public function metaCatalogSummary(Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_meta_catalog', 'view_products'])) {
            return $denied;
        }
        $publishedOnly = $request->boolean('published_only', true);
        $allRows = $this->metaCatalogFeedService->getRows($publishedOnly, false);
        $inStockRows = array_values(array_filter($allRows, fn ($r) => ($r['availability'] ?? '') === 'in stock'));
        $outOfStockCount = count($allRows) - count($inStockRows);

        $apiBase = rtrim(url('/api/v1'), '/');

        return $this->successResponse([
            'total_in_stock_items' => count($inStockRows),
            'total_all_items' => count($allRows),
            'out_of_stock_excluded' => $outOfStockCount,
            'currency' => $this->metaCatalogFeedService->getCurrencyCode(),
            'published_only' => $publishedOnly,
            'public_csv_url' => $apiBase . '/feeds/meta-catalog.csv',
            'public_xml_url' => $apiBase . '/feeds/meta-catalog.xml',
            'preview' => array_slice($inStockRows, 0, 12),
        ]);
    }

    public function metaCatalogDownload(string $format, Request $request)
    {
        if ($denied = $this->denyIfCannot($request, ['manage_meta_catalog'])) {
            return $denied;
        }
        $publishedOnly = $request->boolean('published_only', true);
        return $this->buildMetaFeedResponse($format, $publishedOnly, true);
    }

    public function metaCatalogPublicFeed(string $format)
    {
        return $this->buildMetaFeedResponse($format, true, false);
    }

    // =========================================================================
    // HELPERS
    // =========================================================================

    private function filteredExportQuery(Request $request)
    {
        $query = Product::query();
        if ($request->filled('category_id')) {
            $catId = (int) $request->category_id;
            $query->where(function ($q) use ($catId) {
                $q->where('category_id', $catId)
                    ->orWhereHas('categories', fn ($cq) => $cq->where('categories.id', $catId));
            });
        }
        if ($request->filled('added_by')) {
            $query->where('added_by', $request->added_by);
        }
        if ($request->filled('published')) {
            $query->where('published', (int) $request->published);
        }
        if ($request->filled('stock_status')) {
            if ($request->stock_status === 'in_stock') {
                $query->where('current_stock', '>', 0);
            } elseif ($request->stock_status === 'low') {
                $query->where('current_stock', '<=', 5);
            } elseif ($request->stock_status === 'out') {
                $query->where('current_stock', '<=', 0);
            }
        }
        return $query;
    }

    private function createExternalUpload(string $url): ?int
    {
        if (is_numeric($url)) {
            return (int) $url;
        }
        if (!filter_var($url, FILTER_VALIDATE_URL)) {
            return null;
        }
        try {
            $upload = new Upload();
            $upload->external_link = $url;
            $upload->type = 'image';
            $upload->save();
            return $upload->id;
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function buildMetaFeedResponse(string $format, bool $publishedOnly, bool $asAttachment)
    {
        $format = strtolower($format);
        if (!in_array($format, ['csv', 'xml'], true)) {
            abort(404);
        }

        $rows = $this->metaCatalogFeedService->getRows($publishedOnly, true);

        if ($format === 'csv') {
            return $this->metaCsvResponse($rows, $asAttachment);
        }

        return $this->metaXmlResponse($rows, $asAttachment);
    }

    private function metaCsvResponse(array $rows, bool $asAttachment)
    {
        $headers = [
            'id',
            'title',
            'description',
            'availability',
            'condition',
            'price',
            'sale_price',
            'link',
            'image_link',
            'additional_image_link',
            'brand',
            'mpn',
            'item_group_id',
            'google_product_category',
            'fb_product_category',
            'product_type',
            'quantity_to_sell_on_facebook',
            'color',
            'size',
            'status',
        ];

        $stream = fopen('php://temp', 'w+');
        fputcsv($stream, $headers);
        foreach ($rows as $row) {
            $line = [];
            foreach ($headers as $header) {
                $line[] = $row[$header] ?? '';
            }
            fputcsv($stream, $line);
        }
        rewind($stream);
        $content = stream_get_contents($stream);
        fclose($stream);

        $disposition = $asAttachment ? 'attachment' : 'inline';

        return response($content, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => $disposition . '; filename="ecomercenext_meta_catalog.csv"',
        ]);
    }

    private function metaXmlResponse(array $rows, bool $asAttachment)
    {
        $escape = fn (string $v) => htmlspecialchars($v, ENT_QUOTES | ENT_XML1, 'UTF-8');
        $siteName = (string) (get_setting('site_name') ?: 'ecomerceNext');
        $siteUrl = rtrim((string) env('FRONTEND_URL', config('app.url', url('/'))), '/');

        $xml = '<?xml version="1.0" encoding="UTF-8"?>';
        $xml .= '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">';
        $xml .= '<channel>';
        $xml .= '<title>' . $escape($siteName) . '</title>';
        $xml .= '<description>ecomerceNext Meta Catalog Feed</description>';
        $xml .= '<link>' . $escape($siteUrl) . '</link>';

        foreach ($rows as $row) {
            $xml .= '<item>';
            $xml .= '<g:id>' . $escape((string) ($row['id'] ?? '')) . '</g:id>';
            $xml .= '<g:title>' . $escape((string) ($row['title'] ?? '')) . '</g:title>';
            $xml .= '<g:description>' . $escape((string) ($row['description'] ?? '')) . '</g:description>';
            $xml .= '<g:link>' . $escape((string) ($row['link'] ?? '')) . '</g:link>';
            $xml .= '<g:image_link>' . $escape((string) ($row['image_link'] ?? '')) . '</g:image_link>';

            if (!empty($row['additional_image_link'])) {
                foreach (preg_split('/\s*,\s*/', (string) $row['additional_image_link']) as $img) {
                    if ($img !== '') {
                        $xml .= '<g:additional_image_link>' . $escape($img) . '</g:additional_image_link>';
                    }
                }
            }

            $xml .= '<g:availability>' . $escape((string) ($row['availability'] ?? 'in stock')) . '</g:availability>';
            $xml .= '<g:condition>' . $escape((string) ($row['condition'] ?? 'new')) . '</g:condition>';
            $xml .= '<g:price>' . $escape((string) ($row['price'] ?? '')) . '</g:price>';
            if (!empty($row['sale_price'])) {
                $xml .= '<g:sale_price>' . $escape((string) $row['sale_price']) . '</g:sale_price>';
            }
            $xml .= '<g:brand>' . $escape((string) ($row['brand'] ?? $siteName)) . '</g:brand>';
            if (!empty($row['mpn'])) {
                $xml .= '<g:mpn>' . $escape((string) $row['mpn']) . '</g:mpn>';
            }
            if (!empty($row['item_group_id'])) {
                $xml .= '<g:item_group_id>' . $escape((string) $row['item_group_id']) . '</g:item_group_id>';
            }
            if (!empty($row['google_product_category'])) {
                $xml .= '<g:google_product_category>' . $escape((string) $row['google_product_category']) . '</g:google_product_category>';
            }
            if (!empty($row['product_type'])) {
                $xml .= '<g:product_type>' . $escape((string) $row['product_type']) . '</g:product_type>';
            }
            $xml .= '<g:identifier_exists>FALSE</g:identifier_exists>';
            $xml .= '</item>';
        }

        $xml .= '</channel></rss>';

        $disposition = $asAttachment ? 'attachment' : 'inline';

        return response($xml, 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Content-Disposition' => $disposition . '; filename="ecomercenext_meta_catalog.xml"',
        ]);
    }
}
