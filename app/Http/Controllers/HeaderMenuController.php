<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\HeaderMenuItem;
use App\Models\Page;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class HeaderMenuController extends Controller
{
    public function __construct()
    {
        $this->middleware(['auth']);
    }

    public function index()
    {
        $menuItems = HeaderMenuItem::with('category')
            ->orderBy('parent_id')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $topLevel = $menuItems->where('parent_id', 0)->values();
        $children = $menuItems->where('parent_id', '!=', 0)->groupBy('parent_id');

        $categoryOptions = $this->buildCategoryOptions();
        $pageOptions = $this->buildPageOptions();

        return view('backend.header_menu.index', compact('menuItems', 'topLevel', 'children', 'categoryOptions', 'pageOptions'));
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);

        HeaderMenuItem::create($data);

        flash(translate('Menu item has been added successfully'))->success();

        return back();
    }

    public function update(Request $request, $id)
    {
        $item = HeaderMenuItem::findOrFail($id);
        $data = $this->validated($request, $item);

        $item->update($data);

        flash(translate('Menu item has been updated successfully'))->success();

        return back();
    }

    public function destroy($id)
    {
        $item = HeaderMenuItem::findOrFail($id);

        // Deleting a header entry never deletes the product category itself.
        HeaderMenuItem::where('parent_id', $item->id)->delete();
        $item->delete();

        flash(translate('Menu item has been removed from the header'))->success();

        return back();
    }

    public function toggle_status($id)
    {
        $item = HeaderMenuItem::findOrFail($id);
        $item->is_active = !$item->is_active;
        $item->save();

        flash(translate('Menu item status updated'))->success();

        return back();
    }

    public function reorder(Request $request, $id)
    {
        $item = HeaderMenuItem::findOrFail($id);
        $direction = $request->get('direction') === 'up' ? 'up' : 'down';

        $siblings = HeaderMenuItem::where('parent_id', $item->parent_id)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->values();

        $index = $siblings->search(fn ($row) => (int) $row->id === (int) $item->id);
        $swapIndex = $direction === 'up' ? $index - 1 : $index + 1;

        if ($index === false || $swapIndex < 0 || $swapIndex >= $siblings->count()) {
            return back();
        }

        foreach ($siblings as $position => $sibling) {
            $sibling->sort_order = $position + 1;
            $sibling->save();
        }

        $current = $siblings[$index]->fresh();
        $neighbour = $siblings[$swapIndex]->fresh();

        $currentOrder = $current->sort_order;
        $current->sort_order = $neighbour->sort_order;
        $neighbour->sort_order = $currentOrder;

        $current->save();
        $neighbour->save();

        return back();
    }

    /**
     * Remove individual category menu rows and keep a single "All Categories" mega-menu item.
     */
    public function import_categories(Request $request)
    {
        // Remove every product-category menu entry (parents + nested children).
        HeaderMenuItem::where('type', 'category')->delete();

        $existing = HeaderMenuItem::where('type', 'all_categories')->where('parent_id', 0)->first();

        if ($existing) {
            $existing->update([
                'label'         => 'All Categories',
                'link'          => '/categories',
                'category_id'   => null,
                'is_active'     => 1,
                'show_children' => 1,
                'target'        => '_self',
            ]);
            flash(translate('Category menu items removed. "All Categories" dropdown is ready.'))->success();
        } else {
            $sortOrder = (int) HeaderMenuItem::where('parent_id', 0)->max('sort_order') + 1;
            // Place after Home when possible
            $home = HeaderMenuItem::where('parent_id', 0)
                ->where(function ($q) {
                    $q->where('label', 'Home')->orWhere('link', '/');
                })
                ->first();
            if ($home) {
                $sortOrder = (int) $home->sort_order + 1;
                HeaderMenuItem::where('parent_id', 0)
                    ->where('sort_order', '>=', $sortOrder)
                    ->increment('sort_order');
            }

            HeaderMenuItem::create([
                'type'          => 'all_categories',
                'label'         => 'All Categories',
                'link'          => '/categories',
                'category_id'   => null,
                'parent_id'     => 0,
                'sort_order'    => $sortOrder,
                'target'        => '_self',
                'show_children' => 1,
                'is_active'     => 1,
            ]);
            flash(translate('Added "All Categories" with category + subcategory dropdown'))->success();
        }

        return back();
    }

    private function validated(Request $request, ?HeaderMenuItem $item = null)
    {
        // Empty selects submit "" which fails integer/exists — normalise first.
        $request->merge([
            'category_id' => $request->filled('category_id') ? $request->input('category_id') : null,
            'parent_id'   => $request->filled('parent_id') ? $request->input('parent_id') : 0,
            'sort_order'  => $request->filled('sort_order') ? $request->input('sort_order') : null,
            'link'        => $request->filled('link') ? trim((string) $request->input('link')) : null,
            'label'       => $request->filled('label') ? trim((string) $request->input('label')) : null,
        ]);

        $type = $request->input('type', 'custom');

        $validated = $request->validate([
            'type'        => ['required', Rule::in(['custom', 'category', 'all_categories'])],
            'label'       => 'nullable|max:120',
            'link'        => [
                Rule::requiredIf($type === 'custom'),
                'nullable',
                'max:255',
            ],
            'parent_id'   => 'nullable|integer',
            'sort_order'  => 'nullable|integer|min:0',
            'target'      => ['nullable', Rule::in(['_self', '_blank'])],
            'category_id' => [
                Rule::requiredIf($type === 'category'),
                'nullable',
                'integer',
                'exists:categories,id',
            ],
        ]);

        if ($type === 'all_categories') {
            // Only one All Categories mega-menu entry is allowed.
            $duplicate = HeaderMenuItem::where('type', 'all_categories')
                ->when($item, fn ($q) => $q->where('id', '!=', $item->id))
                ->exists();
            if ($duplicate) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'type' => translate('All Categories is already in the menu. Edit the existing item instead.'),
                ]);
            }
        }

        $parentId = (int) ($validated['parent_id'] ?? 0);
        if ($parentId !== 0) {
            $parent = HeaderMenuItem::find($parentId);

            if (!$parent || (int) $parent->parent_id !== 0) {
                $parentId = 0;
            }

            if ($item && $parentId === (int) $item->id) {
                $parentId = 0;
            }
        }

        $sortOrder = $validated['sort_order'] ?? null;
        if ($sortOrder === null || $sortOrder === '') {
            $sortOrder = (int) HeaderMenuItem::where('parent_id', $parentId)
                ->when($item, fn ($q) => $q->where('id', '!=', $item->id))
                ->max('sort_order') + 1;
        }

        $label = $validated['label'] ?? null;
        if ($type === 'all_categories' && empty($label)) {
            $label = 'All Categories';
        }

        return [
            'type'          => $type,
            'label'         => $label,
            'link'          => $type === 'custom'
                ? ($validated['link'] ?? null)
                : ($type === 'all_categories' ? '/categories' : null),
            'category_id'   => $type === 'category' ? ($validated['category_id'] ?? null) : null,
            'parent_id'     => $type === 'all_categories' ? 0 : $parentId,
            'sort_order'    => (int) $sortOrder,
            'target'        => $validated['target'] ?? '_self',
            'show_children' => $type === 'all_categories' ? 1 : ($request->boolean('show_children') ? 1 : 0),
            'is_active'     => $request->boolean('is_active') ? 1 : 0,
        ];
    }

    private function buildCategoryOptions()
    {
        $options = collect();

        $parents = Category::where('parent_id', 0)
            ->with(['childrenCategories' => function ($q) {
                $q->orderBy('order_level')->orderBy('id');
            }])
            ->orderBy('order_level')
            ->orderBy('id')
            ->get();

        foreach ($parents as $parent) {
            $options->push([
                'id'    => $parent->id,
                'label' => $parent->getTranslation('name'),
                'depth' => 0,
            ]);

            foreach ($parent->childrenCategories as $child) {
                $options->push([
                    'id'    => $child->id,
                    'label' => $child->getTranslation('name'),
                    'depth' => 1,
                ]);

                // Third level if present (childrenCategories loads nested categories relation)
                foreach ($child->categories ?? [] as $grand) {
                    $options->push([
                        'id'    => $grand->id,
                        'label' => $grand->getTranslation('name'),
                        'depth' => 2,
                    ]);
                }
            }
        }

        return $options;
    }

    /**
     * Common storefront links + website pages for the custom-link picker.
     */
    private function buildPageOptions()
    {
        $options = collect([
            ['label' => translate('Home'), 'link' => '/', 'group' => translate('Main')],
            ['label' => translate('Shop / All Categories'), 'link' => '/categories', 'group' => translate('Main')],
            ['label' => translate('Contact Us'), 'link' => '/contact', 'group' => translate('Main')],
            ['label' => translate('Blog'), 'link' => '/blogs', 'group' => translate('Main')],
            ['label' => translate('About Us'), 'link' => '/about-us', 'group' => translate('Main')],
            ['label' => translate('Track Order'), 'link' => '/track-your-order', 'group' => translate('Main')],
        ]);

        $pages = Page::where('type', '!=', 'home_page')
            ->where('type', '!=', 'contact_us_page')
            ->where('slug', '!=', 'contact-us')
            ->orderBy('id')
            ->get();

        foreach ($pages as $page) {
            $options->push([
                'label' => $page->getTranslation('title'),
                'link'  => '/' . ltrim((string) $page->slug, '/'),
                'group' => translate('Website Pages'),
            ]);
        }

        return $options;
    }
}
