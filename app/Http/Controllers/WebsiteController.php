<?php

namespace App\Http\Controllers;

use App\Models\Element;
use App\Models\ElementType;
use App\Models\Language;
use App\Models\Page;
use App\Models\TopBanner;
use App\Models\Upload;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\GroupProductCategoryStandalone;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class WebsiteController extends Controller
{
    public function __construct()
    {
        // Staff Permission Check
        $this->middleware(['permission:header_setup'])->only('header');
        $this->middleware(['permission:footer_setup'])->only('footer');
        $this->middleware(['permission:view_all_website_pages'])->only('pages');
        $this->middleware(['permission:website_appearance'])->only('appearance');
        $this->middleware(['permission:select_homepage'])->only('select_homepage');
        $this->middleware(['permission:select_header'])->only('select_header');
        $this->middleware(['permission:authentication_layout_settings'])->only('authentication_layout_settings');
    }

    public function header(Request $request)
    {
        $user = Auth::user();
        $system_language = Language::where('code', app()->getLocale())->first();
        $element_type = ElementType::find(get_setting('header_element'));
        $top_banners = TopBanner::orderBy('sort_order', 'asc')->get();
        $parent_categories = Category::where('level', 0)->orderBy('order_level', 'desc')->get();
        $group_product_categories = GroupProductCategoryStandalone::where('level', 0)->orderBy('order_level', 'desc')->get();
        $parent_categories = $parent_categories->merge($group_product_categories);
        $selected_categories = json_decode(get_setting('header_selected_categories', '[]'), true) ?? [];
        return view('backend.website_settings.header', compact('system_language', 'user', 'element_type', 'top_banners', 'parent_categories', 'selected_categories'));
    }
    public function footer(Request $request)
    {
        $lang = $request->lang;
        return view('backend.website_settings.footer', compact('lang'));
    }
    public function pages(Request $request)
    {
        // Contact content is managed under Home Page → Contact Us tab (/contact).
        // Hide the unused CMS contact_us_page so admins are not shown two Contact Us entries.
        $page = Page::where('type', '!=', 'home_page')
            ->where('type', '!=', 'contact_us_page')
            ->where('slug', '!=', 'contact-us')
            ->get();
        return view('backend.website_settings.pages.index', compact('page'));
    }
    public function appearance(Request $request)
    {
        return view('backend.website_settings.appearance');
    }
    public function select_homepage(Request $request)
    {
        return view('backend.website_settings.select_homepage');
    }

    public function select_header(Request $request)
    {
        $element = Element::find(1);
        $element_types = ElementType::where('element_id', $element->id)->get();
        $user = Auth::user();
        $system_language = Language::where('code', app()->getLocale())->first();
        return view('backend.website_settings.select_header', compact('element', 'element_types', 'user', 'system_language'));
    }

    public function authentication_layout_settings(Request $request)
    {
        return view('backend.website_settings.authentication_layout_settings');
    }

    public function previewHeader(Request $request)
    {
        $header_logo_id = $request->header_logo;

        if (!$header_logo_id) {
            return response()->json(['html' => ''], 400);
        }

        $img_url = uploaded_asset($header_logo_id);

        $html = '
        <a href="' . route('home') . '">
            <img src="' . $img_url . '" alt="' . env('APP_NAME') . '" class="mw-100 h-30px h-md-40px" height="40">
        </a>
    ';

        return response()->json(['html' => $html]);
    }

    public function getFileName(Request $request)
    {
        $id = $request->id;

        $upload = Upload::find($id);

        if ($upload) {
            return response()->json([
                'success' => true,
                'file_name' => $upload->file_name,
            ]);
        } else {
            return response()->json([
                'success' => false,
                'message' => 'File not found',
            ]);
        }
    }

    public function getElementTypesByElement(Request $request)
    {
        $element_id = $request->element_id;

        $element_types = ElementType::where('element_id', $element_id)->get();

        // Attach image URL using uploaded_asset()
        $element_types->map(function ($type) {
            $upload = Upload::find($type->image_id);
            $type->image_url = $upload ? uploaded_asset($upload->id) : null;
            return $type;
        });

        return response()->json([
            'element_types' => $element_types
        ]);
    }

    /**
     * Store a new top banner
     */
    public function storeTopBanner(Request $request)
    {
        $request->validate([
            'content' => 'required|string',
            'sort_order' => 'nullable|integer|min:0',
        ]);

        $bannerCount = TopBanner::count();
        if ($bannerCount >= 3) {
            return response()->json([
                'success' => false,
                'message' => translate('Maximum 3 banners allowed')
            ], 400);
        }

        $banner = new TopBanner();
        $banner->content = $request->content;
        $banner->sort_order = $request->sort_order ?? 0;
        $banner->is_active = $request->has('is_active') ? true : false;
        $banner->save();

        return response()->json([
            'success' => true,
            'message' => translate('Banner added successfully'),
            'banner' => $banner
        ]);
    }

    /**
     * Update a top banner
     */
    public function updateTopBanner(Request $request, $id)
    {
        $request->validate([
            'content' => 'required|string',
            'sort_order' => 'nullable|integer|min:0',
        ]);

        $banner = TopBanner::findOrFail($id);
        $banner->content = $request->content;
        $banner->sort_order = $request->sort_order ?? 0;
        $banner->is_active = $request->has('is_active') ? true : false;
        $banner->save();

        return response()->json([
            'success' => true,
            'message' => translate('Banner updated successfully'),
            'banner' => $banner
        ]);
    }

    /**
     * Delete a top banner
     */
    public function deleteTopBanner($id)
    {
        $banner = TopBanner::findOrFail($id);
        $banner->delete();

        return response()->json([
            'success' => true,
            'message' => translate('Banner deleted successfully')
        ]);
    }

    /**
     * Toggle top banner visibility
     */
    public function toggleTopBannerVisibility(Request $request)
    {
        $business_settings = BusinessSetting::where('type', 'top_banner_visibility')->first();
        if (!$business_settings) {
            $business_settings = new BusinessSetting();
            $business_settings->type = 'top_banner_visibility';
        }

        $business_settings->value = $request->value == '1' ? '1' : '0';
        $business_settings->save();

        \Artisan::call('cache:clear');

        return response()->json([
            'success' => true,
            'message' => translate('Banner visibility updated successfully')
        ]);
    }

    /**
     * Save top banner scroll speed (seconds per loop)
     */
    public function saveTopBannerSpeed(Request $request)
    {
        $request->validate([
            'speed' => 'required|integer|min:10|max:90',
        ]);

        $business_settings = BusinessSetting::where('type', 'top_banner_speed')->first();
        if (!$business_settings) {
            $business_settings = new BusinessSetting();
            $business_settings->type = 'top_banner_speed';
        }

        $business_settings->value = (string) $request->speed;
        $business_settings->save();

        \Artisan::call('cache:clear');

        return response()->json([
            'success' => true,
            'message' => translate('Banner speed updated successfully')
        ]);
    }

    /**
     * Save selected categories for header navigation
     */
    public function saveHeaderCategories(Request $request)
    {
        $request->validate([
            'categories' => 'required|array|max:2',
            'categories.*' => 'required|integer|exists:categories,id',
        ]);

        $business_settings = BusinessSetting::where('type', 'header_selected_categories')->first();
        if (!$business_settings) {
            $business_settings = new BusinessSetting();
            $business_settings->type = 'header_selected_categories';
        }

        $business_settings->value = json_encode($request->categories);
        $business_settings->save();

        \Artisan::call('cache:clear');

        return response()->json([
            'success' => true,
            'message' => translate('Categories saved successfully')
        ]);
    }

    /**
     * Save which source drives the homepage header hero slider.
     * Mutual exclusive: categories | home_slider
     */
    public function saveHomeHeroSliderSource(Request $request)
    {
        $request->validate([
            'source' => 'required|in:categories,home_slider',
        ]);

        $business_settings = BusinessSetting::where('type', 'home_hero_slider_source')->first();
        if (!$business_settings) {
            $business_settings = new BusinessSetting();
            $business_settings->type = 'home_hero_slider_source';
        }

        $business_settings->value = $request->source;
        $business_settings->save();

        \Artisan::call('cache:clear');

        return response()->json([
            'success' => true,
            'message' => translate('Hero slider source updated'),
            'source' => $request->source,
        ]);
    }
}
