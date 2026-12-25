<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Search;
use App\Models\Product;
use App\Models\Category;
use App\Models\Brand;
use App\Models\Color;
use App\Models\Shop;
use App\Models\Attribute;
use App\Models\AttributeCategory;
use App\Models\PreorderProduct;
use App\Models\VehicleMake;
use App\Utility\CategoryUtility;
use Carbon\Carbon;

class SearchController extends Controller
{
    public function index(Request $request, $category_id = null, $brand_id = null)
    {
        // dd($request->all());
        $query = $request->keyword;
        $sort_by = $request->sort_by;
        $product_type = $request->product_type ?? 'general_product';
        $min_price = $request->min_price;
        $max_price = $request->max_price;
        $seller_id = $request->seller_id;
        $attributes = Attribute::all();
        $selected_attribute_values = array();
        $colors = Color::all();
        $is_available = array();
        $selected_color = null;
        $category = [];
        $categories = [];

        $conditions = [];

        if(addon_is_activated('preorder') && $request->product_type == 'preorder_product'){
                $products = PreorderProduct::where('is_published',1);
                $products = filter_preorder_product($products);
            if ($category_id != null) {
                $category_ids[] = $category_id;
                $category = Category::with('childrenCategories')->find($category_id);

                $products = $category->preorderProducts();
            } else {
                $categories = Category::with('childrenCategories', 'coverImage')->where('level', 0)->orderBy('order_level', 'desc')->get();
            }

            if ($request->has('is_available') && $request->is_available !== null) {
                $availability = $request->is_available;
                $currentDate = Carbon::now()->format('Y-m-d');
            
                $products->where(function ($query) use ($availability, $currentDate) {
                    if ($availability == 1) {
                        $query->where('is_available', 1)->orWhere('available_date', '<=', $currentDate);
                    } else {
                        $query->where(function ($query) {
                            $query->where('is_available', '!=', 1)
                                  ->orWhereNull('is_available');
                        })
                        ->where(function ($query) use ($currentDate) {
                            $query->whereNull('available_date')
                                  ->orWhere('available_date', '>', $currentDate);
                        });
                    }
                });
            
                $is_available = $availability;
            } else {
                $is_available = null;

            }

            if ($min_price != null && $max_price != null) {
                $products->where('unit_price', '>=', $min_price)->where('unit_price', '<=', $max_price);
            }

            if ($query != null) {

                $products->where(function ($q) use ($query) {
                    foreach (explode(' ', trim($query)) as $word) {
                        $q->where('product_name', 'like', '%' . $word . '%')
                            ->orWhere('tags', 'like', '%' . $word . '%')
                            ->orWhereHas('preorder_product_translations', function ($q) use ($word) {
                                $q->where('product_name', 'like', '%' . $word . '%');
                            });
                    }
                });

                $case1 = $query . '%';
                $case2 = '%' . $query . '%';

                $products->orderByRaw('CASE
                    WHEN product_name LIKE "'.$case1.'" THEN 1
                    WHEN product_name LIKE "'.$case2.'" THEN 2
                    ELSE 3
                    END');
            }

            switch ($sort_by) {
                case 'newest':
                    $products->orderBy('created_at', 'desc');
                    break;
                case 'oldest':
                    $products->orderBy('created_at', 'asc');
                    break;
                case 'price-asc':
                    $products->orderBy('unit_price', 'asc');
                    break;
                case 'price-desc':
                    $products->orderBy('unit_price', 'desc');
                    break;
                default:
                    $products->orderBy('id', 'desc');
                    break;
            }
            $products = $products->with('taxes')->paginate(12, ['*'], 'preorder_product')->appends(request()->query());
            
            return view('frontend.product_listing', compact('products', 'query', 'category', 'categories', 'category_id', 'brand_id', 'sort_by', 'seller_id', 'min_price', 'max_price', 'attributes', 'selected_attribute_values', 'colors', 'selected_color','product_type','is_available'));            
        }


        if ($brand_id != null) {
            $conditions = array_merge($conditions, ['brand_id' => $brand_id]);
        } elseif ($request->brand != null) {
            $brand_id = (Brand::where('slug', $request->brand)->first() != null) ? Brand::where('slug', $request->brand)->first()->id : null;
            $conditions = array_merge($conditions, ['brand_id' => $brand_id]);
        }

        // Persist selected vehicle for homepage / listing / PDP
        if ($request->filled('make') || $request->filled('clear_vehicle')) {
            if ($request->boolean('clear_vehicle')) {
                session()->forget('selected_vehicle');
            } else {
                session([
                    'selected_vehicle' => [
                        'make' => $request->make,
                        'model' => $request->model,
                        'year' => $request->year,
                        'engine' => $request->engine,
                    ],
                ]);
            }
        }

        $selected_vehicle = session('selected_vehicle', []);
        $vehicle_make_id = $request->make ?: ($selected_vehicle['make'] ?? null);
        $vehicle_model_id = $request->model ?: ($selected_vehicle['model'] ?? null);
        $vehicle_year = $request->year ?: ($selected_vehicle['year'] ?? null);
        $vehicle_engine_id = $request->engine ?: ($selected_vehicle['engine'] ?? null);
        $part_condition = $request->part_condition;
        $part_type = $request->part_type;
        $oem = $request->oem;
        $part_number = $request->part_number;
        $in_stock = $request->in_stock;

        $products = Product::where($conditions);

        if ($category_id != null) {
            $category_ids = CategoryUtility::children_ids($category_id);
            $category_ids[] = $category_id;
            $category = Category::with('childrenCategories')->find($category_id);

            $products = $category->products();

            $attribute_ids = AttributeCategory::whereIn('category_id', $category_ids)->pluck('attribute_id')->toArray();
            $attributes = Attribute::whereIn('id', $attribute_ids)->get();
        } else {
            $categories = Category::with('childrenCategories', 'coverImage')->where('level', 0)->orderBy('order_level', 'asc')->get();
        }

        if ($min_price != null && $max_price != null) {
            $products->where('unit_price', '>=', $min_price)->where('unit_price', '<=', $max_price);
        }

        if ($query != null) {
            $searchController = new SearchController;
            $searchController->store($request);

            $products->where(function ($q) use ($query) {
                foreach (explode(' ', trim($query)) as $word) {
                    if ($word === '') {
                        continue;
                    }
                    $q->where(function ($inner) use ($word) {
                        $inner->where('name', 'like', '%' . $word . '%')
                            ->orWhere('tags', 'like', '%' . $word . '%')
                            ->orWhere('oem_number', 'like', '%' . $word . '%')
                            ->orWhere('part_number', 'like', '%' . $word . '%')
                            ->orWhereHas('product_translations', function ($q) use ($word) {
                                $q->where('name', 'like', '%' . $word . '%');
                            })
                            ->orWhereHas('stocks', function ($q) use ($word) {
                                $q->where('sku', 'like', '%' . $word . '%');
                            });
                    });
                }
            });

            $case1 = $query . '%';
            $case2 = '%' . $query . '%';

            $products->orderByRaw('CASE
                WHEN name LIKE "'.$case1.'" THEN 1
                WHEN oem_number LIKE "'.$case1.'" THEN 1
                WHEN part_number LIKE "'.$case1.'" THEN 1
                WHEN name LIKE "'.$case2.'" THEN 2
                ELSE 3
                END');
        }

        if (!empty($oem)) {
            $products->where('oem_number', 'like', '%' . $oem . '%');
        }
        if (!empty($part_number)) {
            $products->where('part_number', 'like', '%' . $part_number . '%');
        }
        if (!empty($part_condition)) {
            $products->where('part_condition', $part_condition);
        }
        if (!empty($part_type)) {
            $products->where('part_type', $part_type);
        }
        if ($in_stock == '1') {
            $products->whereHas('stocks', function ($q) {
                $q->where('qty', '>', 0);
            });
        }

        if (!empty($vehicle_make_id)) {
            $products->whereHas('vehicle_fitments', function ($q) use ($vehicle_make_id, $vehicle_model_id, $vehicle_year, $vehicle_engine_id) {
                $q->where('vehicle_make_id', $vehicle_make_id);
                if (!empty($vehicle_model_id)) {
                    $q->where('vehicle_model_id', $vehicle_model_id);
                }
                if (!empty($vehicle_engine_id)) {
                    $q->where(function ($qq) use ($vehicle_engine_id) {
                        $qq->whereNull('vehicle_engine_id')->orWhere('vehicle_engine_id', $vehicle_engine_id);
                    });
                }
                if (!empty($vehicle_year)) {
                    $year = (int) $vehicle_year;
                    $q->where(function ($qq) use ($year) {
                        $qq->whereNull('vehicle_year_id')
                            ->orWhereHas('year', function ($yq) use ($year) {
                                $yq->where('year_start', '<=', $year)
                                    ->where(function ($ye) use ($year) {
                                        $ye->whereNull('year_end')->orWhere('year_end', '>=', $year);
                                    });
                            });
                    });
                }
            });
        }

        switch ($sort_by) {
            case 'newest':
                $products->orderBy('created_at', 'desc');
                break;
            case 'oldest':
                $products->orderBy('created_at', 'asc');
                break;
            case 'price-asc':
                $products->orderBy('unit_price', 'asc');
                break;
            case 'price-desc':
                $products->orderBy('unit_price', 'desc');
                break;
            case 'popularity':
                $products->orderBy('num_of_sale', 'desc');
                break;
            default:
                $products->orderBy('name', 'asc');
                break;
        }

        if ($request->has('color')) {
            $str = '"' . $request->color . '"';
            $products->where('colors', 'like', '%' . $str . '%');
            $selected_color = $request->color;
        }

        if ($request->has('selected_attribute_values')) {
            $selected_attribute_values = $request->selected_attribute_values;
            $products->where(function ($query) use ($selected_attribute_values) {
                foreach ($selected_attribute_values as $key => $value) {
                    $str = '"' . $value . '"';

                    $query->orWhere('choice_options', 'like', '%' . $str . '%');
                }
            });
        }

        $vehicle_makes = VehicleMake::active()->orderBy('sort')->orderBy('name')->get();

        $vehicle_label = null;
        if (!empty($vehicle_make_id)) {
            $parts = [];
            $makeRow = VehicleMake::find($vehicle_make_id);
            if ($makeRow) {
                $parts[] = $makeRow->name;
            }
            if (!empty($vehicle_model_id)) {
                $modelRow = \App\Models\VehicleModel::find($vehicle_model_id);
                if ($modelRow) {
                    $parts[] = $modelRow->name;
                }
            }
            if (!empty($vehicle_year)) {
                $parts[] = (string) $vehicle_year;
            }
            if (!empty($vehicle_engine_id)) {
                $engineRow = \App\Models\VehicleEngine::find($vehicle_engine_id);
                if ($engineRow) {
                    $parts[] = $engineRow->label();
                }
            }
            $vehicle_label = implode(' · ', $parts);
        }
        
        $products = filter_products($products)->with(['taxes', 'stocks.wholesalePrices', 'brand.brand_translations', 'product_translations', 'thumbnail'])->paginate(24)->appends(request()->query());

        return view('frontend.product_listing', compact(
            'products', 'query', 'category', 'categories', 'category_id', 'brand_id', 'sort_by', 'seller_id',
            'min_price', 'max_price', 'attributes', 'selected_attribute_values', 'colors', 'selected_color',
            'product_type', 'is_available', 'vehicle_makes', 'vehicle_make_id', 'vehicle_model_id',
            'vehicle_year', 'vehicle_engine_id', 'part_condition', 'part_type', 'oem', 'part_number', 'in_stock',
            'vehicle_label'
        ));
    }

    public function listing(Request $request)
    {
        return $this->index($request);
    }

    public function listingByCategory(Request $request, $category_slug)
    {
        
        $category = Category::where('slug', $category_slug)->first();
        if ($category != null) {
            return $this->index($request, $category->id);
        }
        abort(404);
    }

    public function listingByBrand(Request $request, $brand_slug)
    {
        $brand = Brand::where('slug', $brand_slug)->first();
        if ($brand != null) {
            return $this->index($request, null, $brand->id);
        }
        abort(404);
    }

    //Suggestional Search
    public function ajax_search(Request $request)
    {
        $query = trim((string) $request->search);
        if (mb_strlen($query) < 2) {
            return '';
        }

        $keywords = [];
        $tagProducts = Product::where('published', 1)
            ->where('approved', 1)
            ->where('tags', 'like', '%' . $query . '%')
            ->limit(15)
            ->get(['tags']);

        foreach ($tagProducts as $tp) {
            foreach (explode(',', (string) $tp->tags) as $tag) {
                $cleanTag = trim($tag);
                if ($cleanTag !== '' && stripos($cleanTag, $query) !== false) {
                    if (count($keywords) >= 6) {
                        break 2;
                    }
                    if (!in_array(mb_strtolower($cleanTag), array_map('mb_strtolower', $keywords))) {
                        $keywords[] = $cleanTag;
                    }
                }
            }
        }

        $words = array_values(array_filter(preg_split('/\s+/', $query)));
        $hasOemCol = \Illuminate\Support\Facades\Schema::hasColumn('products', 'oem_number');
        $hasPartCol = \Illuminate\Support\Facades\Schema::hasColumn('products', 'part_number');

        $products_query = filter_products(Product::query())
            ->with(['product_translations', 'brand.brand_translations', 'main_category.category_translations', 'stocks'])
            ->where('published', 1)
            ->where(function ($q) use ($words, $hasOemCol, $hasPartCol) {
                foreach ($words as $word) {
                    $q->where(function ($sub) use ($word, $hasOemCol, $hasPartCol) {
                        $sub->where('name', 'like', '%' . $word . '%')
                            ->orWhere('tags', 'like', '%' . $word . '%')
                            ->orWhereHas('product_translations', function ($tq) use ($word) {
                                $tq->where('name', 'like', '%' . $word . '%');
                            })
                            ->orWhereHas('stocks', function ($sq) use ($word) {
                                $sq->where('sku', 'like', '%' . $word . '%');
                            })
                            ->orWhereHas('brand', function ($bq) use ($word) {
                                $bq->where('name', 'like', '%' . $word . '%');
                            })
                            ->orWhereHas('main_category', function ($cq) use ($word) {
                                $cq->where('name', 'like', '%' . $word . '%');
                            });
                        if ($hasOemCol) {
                            $sub->orWhere('oem_number', 'like', '%' . $word . '%');
                        }
                        if ($hasPartCol) {
                            $sub->orWhere('part_number', 'like', '%' . $word . '%');
                        }
                    });
                }
            });

        $totalProducts = (clone $products_query)->count();

        $products = $products_query
            ->orderByRaw('CASE WHEN name LIKE ? THEN 1 WHEN name LIKE ? THEN 2 ELSE 3 END', [$query . '%', '%' . $query . '%'])
            ->orderByDesc('num_of_sale')
            ->limit(6)
            ->get();

        $categories = Category::with(['category_translations', 'parentCategory.category_translations', 'parentCategory.parentCategory.category_translations'])
            ->where(function ($q) use ($query) {
                $q->where('name', 'like', '%' . $query . '%')
                    ->orWhereHas('category_translations', function ($tq) use ($query) {
                        $tq->where('name', 'like', '%' . $query . '%');
                    });
            })
            ->orderBy('level')
            ->orderByDesc('order_level')
            ->limit(5)
            ->get();

        $brands = Brand::with('brand_translations')
            ->where(function ($q) use ($query) {
                $q->where('name', 'like', '%' . $query . '%')
                    ->orWhereHas('brand_translations', function ($tq) use ($query) {
                        $tq->where('name', 'like', '%' . $query . '%');
                    });
            })
            ->limit(4)
            ->get();

        $shops = collect();
        $preorder_products = collect();

        return view('frontend.partials.search_content', compact(
            'query',
            'products',
            'totalProducts',
            'categories',
            'brands',
            'keywords',
            'shops',
            'preorder_products'
        ));
    }

    /**
     * Store a newly created resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return \Illuminate\Http\Response
     */
    public function store(Request $request)
    {
        $search = Search::where('query', $request->keyword)->first();
        if ($search != null) {
            $search->count = $search->count + 1;
            $search->save();
        } else {
            $search = new Search;
            $search->query = $request->keyword;
            $search->save();
        }
    }
}
