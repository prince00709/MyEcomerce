<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Traits\PreventDemoModeChanges;

class Blog extends Model
{
    protected $guarded = ['id'];
    use PreventDemoModeChanges;
    use SoftDeletes;

    protected $casts = [
        'is_featured'  => 'boolean',
        'published_at' => 'datetime',
        'status'       => 'integer',
    ];

    public function category()
    {
        return $this->belongsTo(BlogCategory::class, 'category_id');
    }

    public function author()
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    /**
     * Only publicly visible posts.
     */
    public function scopePublished($query)
    {
        return $query->where('status', 1);
    }

    public function scopeFeatured($query)
    {
        return $query->where('is_featured', 1);
    }

    /**
     * Featured first, then newest publication date.
     */
    public function scopeLatestFirst($query)
    {
        return $query->orderByDesc('is_featured')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');
    }

    public function getAuthorNameAttribute()
    {
        return $this->author->name ?? (get_setting('website_name') ?: 'PartsHub');
    }

    public function getPublicDateAttribute()
    {
        return $this->published_at ?? $this->created_at;
    }

    public function getTagListAttribute()
    {
        return collect(explode(',', (string) $this->tags))
            ->map(fn ($tag) => trim($tag))
            ->filter()
            ->values();
    }
}
