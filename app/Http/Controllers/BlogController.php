<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\BlogCategory;
use App\Models\Blog;
use Illuminate\Support\Str;

class BlogController extends Controller
{
    public function __construct()
    {
        // Staff Permission Check
        $this->middleware(['permission:view_blogs'])->only(['index', 'preview']);
        $this->middleware(['permission:add_blog'])->only('create');
        $this->middleware(['permission:edit_blog'])->only('edit');
        $this->middleware(['permission:delete_blog'])->only('destroy');
        $this->middleware(['permission:publish_blog'])->only('change_status');
    }

    /**
     * Admin listing with search, category and status filters.
     */
    public function index(Request $request)
    {
        $sort_search = $request->search;
        $category_id = $request->category_id;
        $status = $request->status;

        $blogs = Blog::with('category', 'author')
            ->when($sort_search, function ($query) use ($sort_search) {
                $query->where(function ($q) use ($sort_search) {
                    $q->where('title', 'like', '%' . $sort_search . '%')
                        ->orWhere('short_description', 'like', '%' . $sort_search . '%');
                });
            })
            ->when($category_id, fn ($query) => $query->where('category_id', $category_id))
            ->when($status !== null && $status !== '', function ($query) use ($status) {
                $query->where('status', (int) $status);
            })
            ->orderByDesc('created_at')
            ->paginate(15)
            ->appends($request->query());

        $blog_categories = BlogCategory::orderBy('category_name')->get();

        return view('backend.blog_system.blog.index', compact('blogs', 'sort_search', 'category_id', 'status', 'blog_categories'));
    }

    public function create()
    {
        $blog_categories = BlogCategory::orderBy('category_name')->get();
        return view('backend.blog_system.blog.create', compact('blog_categories'));
    }

    public function store(Request $request)
    {
        $request->validate([
            'category_id' => 'required|exists:blog_categories,id',
            'title' => 'required|max:255',
            'slug' => 'nullable|max:255',
            'short_description' => 'nullable|max:500',
            'status' => 'nullable|in:0,1',
            'is_featured' => 'nullable|in:0,1',
            'published_at' => 'nullable|date',
            'tags' => 'nullable|max:255',
            'banner' => 'nullable',
            'meta_title' => 'nullable|max:255',
        ]);

        $blog = new Blog;

        $blog->category_id = $request->category_id;
        $blog->title = $request->title;
        $blog->slug = $this->uniqueSlug($request->slug ?: $request->title);
        $blog->banner = $request->banner;
        $blog->short_description = $request->short_description;
        $blog->description = $request->description;
        $blog->tags = $this->cleanTags($request->tags);
        $blog->is_featured = $request->is_featured ? 1 : 0;
        $blog->status = $request->status ? 1 : 0;
        $blog->author_id = auth()->id();
        $blog->published_at = $this->resolvePublishedAt($blog->status, $request->published_at);

        $blog->meta_title = $request->meta_title;
        $blog->meta_img = $request->meta_img;
        $blog->meta_description = $request->meta_description;
        $blog->meta_keywords = $request->meta_keywords;

        $blog->save();

        flash(translate('Blog post has been created successfully'))->success();
        return redirect()->route('blog.index');
    }

    public function show($id)
    {
        return redirect()->route('blog.preview', $id);
    }

    public function edit($id)
    {
        $blog = Blog::with('author')->findOrFail($id);
        $blog_categories = BlogCategory::orderBy('category_name')->get();

        return view('backend.blog_system.blog.edit', compact('blog', 'blog_categories'));
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'category_id' => 'required|exists:blog_categories,id',
            'title' => 'required|max:255',
            'slug' => 'nullable|max:255',
            'short_description' => 'nullable|max:500',
            'status' => 'nullable|in:0,1',
            'is_featured' => 'nullable|in:0,1',
            'published_at' => 'nullable|date',
            'tags' => 'nullable|max:255',
            'meta_title' => 'nullable|max:255',
        ]);

        $blog = Blog::findOrFail($id);

        $blog->category_id = $request->category_id;
        $blog->title = $request->title;
        $blog->slug = $this->uniqueSlug($request->slug ?: $request->title, $blog->id);
        $blog->banner = $request->banner;
        $blog->short_description = $request->short_description;
        $blog->description = $request->description;
        $blog->tags = $this->cleanTags($request->tags);
        $blog->is_featured = $request->is_featured ? 1 : 0;
        $blog->status = $request->status ? 1 : 0;
        $blog->published_at = $this->resolvePublishedAt($blog->status, $request->published_at, $blog->published_at);

        if (!$blog->author_id) {
            $blog->author_id = auth()->id();
        }

        $blog->meta_title = $request->meta_title;
        $blog->meta_img = $request->meta_img;
        $blog->meta_description = $request->meta_description;
        $blog->meta_keywords = $request->meta_keywords;

        $blog->save();

        flash(translate('Blog post has been updated successfully'))->success();
        return redirect()->route('blog.index');
    }

    /**
     * Admin-only preview. Works for drafts as well as published posts.
     */
    public function preview($id)
    {
        $blog = Blog::with('category', 'author')->findOrFail($id);
        $isPreview = true;
        $related_blogs = $this->relatedBlogs($blog);
        $blog_categories = $this->publicCategories();

        return view('frontend.blog.details', compact('blog', 'related_blogs', 'isPreview', 'blog_categories'));
    }

    public function change_status(Request $request)
    {
        $blog = Blog::findOrFail($request->id);
        $blog->status = $request->status;
        $blog->published_at = $this->resolvePublishedAt((int) $request->status, null, $blog->published_at);

        $blog->save();
        return 1;
    }

    public function destroy($id)
    {
        Blog::findOrFail($id)->delete();
        flash(translate('Blog post has been deleted successfully'))->success();
        return back();
    }

    /**
     * Public blog listing.
     */
    public function all_blog(Request $request)
    {
        $search = trim((string) $request->search);
        $selected_category = $request->category;

        $query = Blog::with('category', 'author')->published();

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', '%' . $search . '%')
                    ->orWhere('short_description', 'like', '%' . $search . '%')
                    ->orWhere('tags', 'like', '%' . $search . '%');
            });
        }

        if ($selected_category) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $selected_category));
        }

        $blogs = (clone $query)
            ->orderByDesc('is_featured')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->paginate(9)
            ->appends($request->query());

        // One hero article: newest featured post, otherwise the newest post.
        $featured_blog = (clone $query)
            ->orderByDesc('is_featured')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->first();

        $blog_categories = BlogCategory::withCount([
            'posts as published_posts_count' => fn ($q) => $q->published(),
        ])->orderBy('category_name')->get();

        // The hero article is rendered separately on the first, unfiltered page.
        if ($featured_blog && !$search && !$selected_category && $blogs->currentPage() == 1) {
            $blogs->setCollection(
                $blogs->getCollection()->reject(fn ($blog) => $blog->id === $featured_blog->id)->values()
            );
        }

        $blogListing = true;

        return view('frontend.blog.listing', compact(
            'blogs',
            'featured_blog',
            'blog_categories',
            'selected_category',
            'search',
            'blogListing'
        ));
    }

    /**
     * Public blog details. Drafts and unknown slugs are a hard 404.
     */
    public function blog_details($slug)
    {
        $blog = Blog::with('category', 'author')
            ->published()
            ->where('slug', $slug)
            ->firstOrFail();

        $related_blogs = $this->relatedBlogs($blog);
        $blog_categories = $this->publicCategories();

        return view('frontend.blog.details', compact('blog', 'related_blogs', 'blog_categories'));
    }

    public function generateSlug(Request $request)
    {
        $slug = Str::slug($request->title);

        return response()->json(['slug' => $slug]);
    }

    /**
     * Related published posts, category first then shared tags, then latest.
     */
    private function relatedBlogs(Blog $blog)
    {
        $related = Blog::with('category')
            ->published()
            ->where('id', '!=', $blog->id)
            ->when($blog->category_id, fn ($q) => $q->where('category_id', $blog->category_id))
            ->orderByDesc('published_at')
            ->orderByDesc('created_at')
            ->limit(3)
            ->get();

        if ($related->count() < 3) {
            $tag = $blog->tag_list->first();
            $extra = Blog::with('category')
                ->published()
                ->where('id', '!=', $blog->id)
                ->whereNotIn('id', $related->pluck('id'))
                ->when($tag, fn ($q) => $q->where('tags', 'like', '%' . $tag . '%'))
                ->orderByDesc('published_at')
                ->limit(3 - $related->count())
                ->get();

            $related = $related->merge($extra);
        }

        return $related;
    }

    private function publicCategories()
    {
        return BlogCategory::withCount([
            'posts as published_posts_count' => fn ($q) => $q->published(),
        ])->orderBy('category_name')->get();
    }

    private function resolvePublishedAt($status, $requestedDate, $current = null)
    {
        if ((int) $status !== 1) {
            return null;
        }

        if ($requestedDate) {
            return \Carbon\Carbon::parse($requestedDate);
        }

        return $current ?: now();
    }

    private function cleanTags($tags)
    {
        return collect(explode(',', (string) $tags))
            ->map(fn ($tag) => trim($tag))
            ->filter()
            ->unique()
            ->take(20)
            ->implode(', ');
    }

    private function uniqueSlug($value, $ignoreId = null)
    {
        $base = Str::slug($value) ?: Str::random(8);
        $slug = $base;
        $i = 2;

        while (Blog::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = $base . '-' . $i++;
        }

        return $slug;
    }
}
