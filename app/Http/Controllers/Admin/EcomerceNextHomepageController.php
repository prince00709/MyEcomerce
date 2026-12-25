<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Category;
use App\Models\HomepageSection;
use App\Models\Partner;
use App\Models\Product;
use App\Models\Testimonial;
use App\Models\TopBanner;
use App\Models\VehicleMake;
use App\Services\HomepageService;
use Illuminate\Http\Request;

class EcomerceNextHomepageController extends Controller
{
    public function index()
    {
        $sections = HomepageSection::orderBy('sort_order')->orderBy('id')->get();
        $banners = TopBanner::orderBy('sort_order')->orderBy('id')->get();
        $testimonials = Testimonial::orderBy('sort_order')->orderBy('id')->get();
        $partners = Partner::orderBy('sort_order')->orderBy('id')->get();
        $categories = Category::where('level', 0)->orderBy('name')->get();
        $vehicleMakes = VehicleMake::orderBy('name')->get();
        $brands = Brand::orderBy('name')->get();
        $products = Product::where('published', 1)->orderBy('name')->limit(100)->get();

        return view('backend.ecomercenext.homepage_manager', compact(
            'sections', 'banners', 'testimonials', 'partners',
            'categories', 'vehicleMakes', 'brands', 'products'
        ));
    }

    public function reorder(Request $request)
    {
        $order = $request->input('order', []);
        if (is_array($order)) {
            foreach ($order as $pos => $id) {
                HomepageSection::where('id', (int) $id)->update(['sort_order' => $pos + 1]);
            }
            HomepageService::clearCache();
        }
        return response()->json(['result' => true]);
    }

    public function updateSection(Request $request, $id)
    {
        $section = HomepageSection::findOrFail($id);
        $section->title_en = $request->input('title_en');
        $section->title_ar = $request->input('title_ar');
        $section->subtitle_en = $request->input('subtitle_en');
        $section->subtitle_ar = $request->input('subtitle_ar');
        $section->is_enabled = $request->boolean('is_enabled');

        $config = $section->config ?? [];
        if ($request->filled('limit')) {
            $config['limit'] = max(1, min(24, (int) $request->input('limit')));
        }
        if ($request->has('selected_ids')) {
            $config['selected_ids'] = array_values(array_filter(array_map('intval', (array) $request->input('selected_ids', []))));
        }
        if ($section->key === 'hero' && $request->has('slides')) {
            $slides = [];
            foreach ((array) $request->input('slides') as $sl) {
                if (empty($sl['title_en']) && empty($sl['title_ar'])) continue;
                $slides[] = $sl;
            }
            if (!empty($slides)) {
                $config['slides'] = $slides;
            }
        }
        $section->config = $config;
        $section->save();

        HomepageService::clearCache();
        flash(translate('Homepage section updated successfully.'))->success();
        return back();
    }

    public function storeBanner(Request $request)
    {
        $request->validate(['content' => 'required|string|max:500']);
        TopBanner::create([
            'badge_en' => $request->input('badge_en'),
            'badge_ar' => $request->input('badge_ar'),
            'content' => $request->input('content'),
            'content_ar' => $request->input('content_ar'),
            'link' => $request->input('link'),
            'sort_order' => (TopBanner::max('sort_order') ?? 0) + 1,
            'is_active' => true,
        ]);
        HomepageService::clearCache();
        flash(translate('Announcement added.'))->success();
        return back();
    }

    public function deleteBanner($id)
    {
        TopBanner::where('id', $id)->delete();
        HomepageService::clearCache();
        flash(translate('Announcement deleted.'))->success();
        return back();
    }

    public function storeTestimonial(Request $request)
    {
        $request->validate([
            'author_name_en' => 'required|string|max:120',
            'quote_en' => 'required|string|max:1000',
        ]);
        Testimonial::create([
            'author_name_en' => $request->input('author_name_en'),
            'author_name_ar' => $request->input('author_name_ar'),
            'company_en' => $request->input('company_en'),
            'company_ar' => $request->input('company_ar'),
            'role_en' => $request->input('role_en'),
            'role_ar' => $request->input('role_ar'),
            'quote_en' => $request->input('quote_en'),
            'quote_ar' => $request->input('quote_ar'),
            'rating' => max(1, min(5, (int) $request->input('rating', 5))),
            'sort_order' => (Testimonial::max('sort_order') ?? 0) + 1,
            'is_active' => true,
        ]);
        HomepageService::clearCache();
        flash(translate('Testimonial added.'))->success();
        return back();
    }

    public function deleteTestimonial($id)
    {
        Testimonial::where('id', $id)->delete();
        HomepageService::clearCache();
        flash(translate('Testimonial deleted.'))->success();
        return back();
    }

    public function storePartner(Request $request)
    {
        $request->validate(['name_en' => 'required|string|max:140']);
        Partner::create([
            'name_en' => $request->input('name_en'),
            'name_ar' => $request->input('name_ar'),
            'logo' => $request->input('logo'),
            'url' => $request->input('url'),
            'sort_order' => (Partner::max('sort_order') ?? 0) + 1,
            'is_active' => true,
        ]);
        HomepageService::clearCache();
        flash(translate('Partner added.'))->success();
        return back();
    }

    public function deletePartner($id)
    {
        Partner::where('id', $id)->delete();
        HomepageService::clearCache();
        flash(translate('Partner deleted.'))->success();
        return back();
    }
}
