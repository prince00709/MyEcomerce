<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class HeaderMenuItem extends Model
{
    protected $table = 'header_menu_items';

    protected $fillable = [
        'label',
        'type',
        'link',
        'category_id',
        'parent_id',
        'sort_order',
        'is_active',
        'show_children',
        'target',
    ];

    protected $casts = [
        'is_active'     => 'boolean',
        'show_children' => 'boolean',
        'sort_order'    => 'integer',
        'parent_id'     => 'integer',
    ];

    public function category()
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    /**
     * Only active children are rendered in the storefront.
     */
    public function children()
    {
        return $this->hasMany(HeaderMenuItem::class, 'parent_id')
            ->where('is_active', 1)
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function allChildren()
    {
        return $this->hasMany(HeaderMenuItem::class, 'parent_id')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', 1);
    }

    /**
     * Active top-level items with their dropdown data, resolved once per request.
     */
    public static function menuTree()
    {
        static $tree = null;

        if ($tree !== null) {
            return $tree;
        }

        return $tree = static::active()
            ->with(['category', 'children.category'])
            ->where('parent_id', 0)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    public function getDisplayLabelAttribute()
    {
        if (!empty($this->label)) {
            // Route custom menu labels through translate() so Arabic (and other locales) can override them.
            return translate($this->label);
        }

        if ($this->type === 'all_categories') {
            return translate('All Categories');
        }

        if ($this->category) {
            return $this->category->getTranslation('name');
        }

        return translate('Menu Item');
    }

    public function getUrlAttribute()
    {
        if ($this->type === 'all_categories') {
            return route('categories.all');
        }

        if ($this->type === 'category' && $this->category) {
            return route('products.category', $this->category->slug);
        }

        $link = trim((string) $this->link);

        if ($link === '') {
            return '#';
        }

        if (Str::startsWith($link, ['http://', 'https://', '//', 'mailto:', 'tel:'])) {
            return $link;
        }

        if ($link === '/') {
            return url('/');
        }

        return url('/' . ltrim($link, '/'));
    }

    public function getIsCurrentAttribute()
    {
        $path = parse_url($this->url, PHP_URL_PATH) ?: '/';

        return trim($path, '/') === trim(request()->path(), '/');
    }

    /**
     * Product subcategories shown automatically for a category menu item
     * when no explicit dropdown children were added in the admin panel.
     */
    public function getAutoCategoriesAttribute()
    {
        if ($this->children->isNotEmpty()) {
            return collect();
        }

        if ($this->type !== 'category' || !$this->show_children || !$this->category) {
            return collect();
        }

        return $this->category->childrenCategories ?? collect();
    }
}
