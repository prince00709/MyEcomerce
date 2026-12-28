"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bold,
  BookOpen,
  Clock,
  ExternalLink,
  FolderTree,
  Heading2,
  Italic,
  List,
  Pencil,
  Plus,
  Quote,
  Search,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import { AnimatedFlipTimer } from "@/components/ui/AnimatedFlipTimer";
import { TiptapDocumentCanvas } from "@/components/admin/website/TiptapDocumentCanvas";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { TableSkeleton } from "@/components/skeletons";
import { Badge, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface BlogPostItem {
  id: number;
  title: string;
  slug: string;
  category_id: number;
  category_name: string | null;
  short_description: string;
  description: string;
  meta_title?: string;
  meta_description?: string;
  tags?: string;
  is_featured?: boolean;
  banner: string | null;
  banner_raw?: string;
  status: boolean;
  created_at: string;
}

interface BlogCategoryItem {
  id: number;
  category_name: string;
  slug: string;
  posts_count?: number;
}

interface BlogsPayload {
  blogs: BlogPostItem[];
  categories: BlogCategoryItem[];
}

const EMPTY_BLOG_FORM = {
  title: "",
  category_id: "",
  short_description: "",
  description: "",
  banner: "",
  tags: "",
  meta_title: "",
  meta_description: "",
  is_featured: false,
  status: true,
};

const themeFieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

const themeBtnOutlineCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-2 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] active:scale-[0.98] cursor-pointer";

const themeBtnDangerCls =
  "inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--admin-danger)] transition hover:opacity-90 active:scale-[0.98] cursor-pointer";

function AdminBlogsPageInner() {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") === "categories" ? "categories" : "posts";

  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

  // Post Modal state
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingBlogId, setEditingBlogId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_BLOG_FORM);
  const [docSourceMode, setDocSourceMode] = useState(false);
  const [savingPost, setSavingPost] = useState(false);

  // Category Modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catName, setCatName] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  // Bulk Selection state
  const [selectedPostIds, setSelectedPostIds] = useState<number[]>([]);
  const [selectedCatIds, setSelectedCatIds] = useState<number[]>([]);

  const runBlogBulk = async (
    entity: "blogs" | "blog_categories",
    action: "activate" | "deactivate" | "delete",
    ids: number[],
    label: string,
    clearSelection: () => void
  ) => {
    if (ids.length === 0) return;
    const isDelete = action === "delete";
    const ok = await confirmAction({
      title: tr("{label} {n} selected item(s)?", { label, n: ids.length }),
      confirmButtonText: label,
      icon: isDelete ? "warning" : "question",
      danger: isDelete,
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/marketing/bulk-action", { entity, action, ids });
      clearSelection();
      await notifySuccess(tr("Bulk action applied to {n} item(s)", { n: ids.length }));
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("admin_blogs_view") as WorkspaceViewMode | null;
      if (saved === "table" || saved === "grid" || saved === "kanban") setViewMode(saved);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeTab === "categories" && viewMode === "kanban") {
      setViewMode("table");
    }
  }, [activeTab, viewMode]);

  const changeView = (next: WorkspaceViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem("admin_blogs_view", next);
    } catch {
      // ignore
    }
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-blogs"],
    queryFn: async () => (await apiClient.get<ApiResponse<BlogsPayload>>("/admin/blogs")).data.data,
  });

  const blogs = data?.blogs || [];
  const categories = data?.categories || [];

  const filteredBlogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogs.filter((b) => {
      if (q && !b.title.toLowerCase().includes(q) && !(b.category_name || "").toLowerCase().includes(q)) return false;
      if (statusFilter === "published" && !b.status) return false;
      if (statusFilter === "draft" && b.status) return false;
      return true;
    });
  }, [blogs, search, statusFilter]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter((c) => !q || c.category_name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q));
  }, [categories, search]);

  const wordCount = useMemo(() => {
    const text = (form.description || "").replace(/<[^>]+>/g, " ").trim();
    return text ? text.split(/\s+/).length : 0;
  }, [form.description]);
  const readMins = Math.max(1, Math.ceil(wordCount / 200));

  const openCreatePost = () => {
    setEditingBlogId(null);
    setDocSourceMode(false);
    setForm({
      ...EMPTY_BLOG_FORM,
      category_id: categories[0] ? String(categories[0].id) : "",
    });
    setPostModalOpen(true);
  };

  const openEditPost = (b: BlogPostItem) => {
    setEditingBlogId(b.id);
    setDocSourceMode(false);
    setForm({
      title: b.title,
      category_id: b.category_id ? String(b.category_id) : "",
      short_description: b.short_description || "",
      description: b.description || "",
      banner: b.banner || "",
      tags: b.tags || "",
      meta_title: b.meta_title || "",
      meta_description: b.meta_description || "",
      is_featured: Boolean(b.is_featured),
      status: b.status,
    });
    setPostModalOpen(true);
  };

  const openCreateCat = () => {
    setEditingCatId(null);
    setCatName("");
    setCatModalOpen(true);
  };

  const openEditCat = (c: BlogCategoryItem) => {
    setEditingCatId(c.id);
    setCatName(c.category_name);
    setCatModalOpen(true);
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.description.replace(/<[^>]+>/g, "").trim()) {
      await notifyError(tr("Please write the article body before saving."));
      return;
    }
    const ok = await confirmAction({
      title: editingBlogId ? tr("Update blog post?") : tr("Publish new blog post?"),
      text: form.title,
      confirmButtonText: editingBlogId ? tr("Save Changes") : tr("Publish Post"),
      icon: "question",
    });
    if (!ok) return;

    setSavingPost(true);
    try {
      const payload = {
        ...form,
        category_id: form.category_id ? Number(form.category_id) : null,
      };
      if (editingBlogId) {
        await apiClient.put(`/admin/blogs/${editingBlogId}`, payload);
        await notifySuccess(tr("Blog post updated"));
      } else {
        await apiClient.post("/admin/blogs", payload);
        await notifySuccess(tr("Blog post created"));
      }
      setPostModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingPost(false);
    }
  };

  const handleToggleBlog = async (b: BlogPostItem) => {
    const ok = await confirmAction({
      title: b.status ? tr("Move to Draft?") : tr("Publish Post?"),
      text: b.title,
      confirmButtonText: tr("Confirm"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/blogs/${b.id}/toggle`);
      await notifySuccess(tr("Blog status updated"));
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeleteBlog = async (b: BlogPostItem) => {
    const ok = await confirmAction({
      title: tr('Delete "{title}"?', { title: b.title }),
      confirmButtonText: tr("Yes, Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/blogs/${b.id}`);
      await notifySuccess(tr("Blog post deleted"));
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const ok = await confirmAction({
      title: editingCatId ? tr("Rename category?") : tr("Create blog category?"),
      text: catName.trim(),
      confirmButtonText: editingCatId ? tr("Save") : tr("Create"),
      icon: "question",
    });
    if (!ok) return;
    setSavingCat(true);
    try {
      if (editingCatId) {
        await apiClient.put(`/admin/blog-categories/${editingCatId}`, { category_name: catName.trim() });
        await notifySuccess(tr("Category updated"));
      } else {
        await apiClient.post("/admin/blog-categories", { category_name: catName.trim() });
        await notifySuccess(tr("Category created"));
      }
      setCatModalOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (c: BlogCategoryItem) => {
    const ok = await confirmAction({
      title: tr('Delete category "{name}"?', { name: c.category_name }),
      confirmButtonText: tr("Yes, Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/blog-categories/${c.id}`);
      await notifySuccess(tr("Category deleted"));
      qc.invalidateQueries({ queryKey: ["admin-blogs"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const selectedCatName = useMemo(() => {
    const found = categories.find((c) => String(c.id) === String(form.category_id));
    return found?.category_name || tr("Editorial");
  }, [categories, form.category_id]);

  const previewSlug = useMemo(() => {
    return (form.title || "your-article-title")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }, [form.title]);

  const catSlugPreview = useMemo(() => {
    return (catName || "buying-guides")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }, [catName]);

  if (isError) {
    return <AdminQueryError title={tr("Could not load Blogs")} message={getApiErrorMessage(error)} onRetry={() => refetch()} />;
  }

  return (
    <div className="space-y-5">
      {/* Native Theme-Synced Admin Header (Zero duplicate inner tab bar) */}
      <AdminPageHeader
        title={activeTab === "posts" ? tr("Editorial Blog Posts") : tr("Blog Categories")}
        subtitle={
          activeTab === "posts"
            ? tr("Create, edit, publish, and preview storefront stories with SEO metadata and live side-by-side preview.")
            : tr("Organize your storefront journal into clean, searchable editorial topics.")
        }
        badge={
          activeTab === "posts"
            ? `${blogs.length} ${tr("Posts")}`
            : `${categories.length} ${tr("Categories")}`
        }
        actions={
          <>
            <AnimatedFlipTimer mode="clock" variant="admin-pill" label={tr("Live")} />
            <Link href="/blogs" target="_blank" className={themeBtnOutlineCls}>
              {tr("Live Blog")} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            {activeTab === "posts" ? (
              <button
                type="button"
                onClick={openCreatePost}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Plus className="h-4 w-4" /> {tr("New Post")}
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateCat}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Plus className="h-4 w-4" /> {tr("New Category")}
              </button>
            )}
          </>
        }
      />

      {/* ======================== TAB 1: ALL POSTS ======================== */}
      {activeTab === "posts" && (
        <div className="space-y-4">
          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search posts by title or category...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-1">
                {(["all", "published", "draft"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition cursor-pointer ${
                      statusFilter === st
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-ink)]"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {tr(st)}
                  </button>
                ))}
              </div>
              {selectedPostIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedPostIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() => runBlogBulk("blogs", "activate", selectedPostIds, tr("Publish"), () => setSelectedPostIds([]))}
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-success)] border border-[var(--admin-success-border)] cursor-pointer"
                  >
                    {tr("Publish")}
                  </button>
                  <button
                    type="button"
                    onClick={() => runBlogBulk("blogs", "deactivate", selectedPostIds, tr("Move to Draft"), () => setSelectedPostIds([]))}
                    className="rounded-lg bg-[var(--admin-card)] px-2 py-1 text-[10px] font-bold text-[var(--admin-warning)] border border-[var(--admin-warning-border)] cursor-pointer"
                  >
                    {tr("Draft")}
                  </button>
                  <button
                    type="button"
                    onClick={() => runBlogBulk("blogs", "delete", selectedPostIds, tr("Delete"), () => setSelectedPostIds([]))}
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={changeView} showKanban />
          </div>

          {isLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all posts")}
                        checked={filteredBlogs.length > 0 && selectedPostIds.length === filteredBlogs.length}
                        onChange={(e) => setSelectedPostIds(e.target.checked ? filteredBlogs.map((b) => b.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Article")}</th>
                    <th className="px-4 py-3 text-start">{tr("Category")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-start">{tr("Created")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredBlogs.map((b) => (
                    <tr key={b.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedPostIds.includes(b.id)}
                          onChange={(e) =>
                            setSelectedPostIds((ids) => (e.target.checked ? [...ids, b.id] : ids.filter((id) => id !== b.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {b.banner ? (
                            <img src={b.banner} alt={b.title} className="h-12 w-20 shrink-0 rounded-xl border border-[var(--admin-line)] object-cover" />
                          ) : (
                            <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-muted)]">
                              <BookOpen className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[var(--admin-ink)]">{b.title}</p>
                            <p className="line-clamp-1 text-[10px] text-[var(--admin-muted)]">{b.short_description || `/blogs/${b.slug}`}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone="default">{b.category_name || tr("General")}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={b.status ? "success" : "warning"}>{b.status ? tr("Published") : tr("Draft")}</Badge>
                          {b.is_featured && <Badge tone="info">{tr("Featured")}</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--admin-muted)]">{b.created_at}</td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/blogs/${b.slug}`}
                            target="_blank"
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                            title={tr("Preview Live")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditPost(b)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                            title={tr("Edit")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleBlog(b)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] px-2 py-1 text-[10px] font-bold text-[var(--admin-ink)] cursor-pointer"
                          >
                            {b.status ? tr("Draft") : tr("Publish")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlog(b)}
                            className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                            title={tr("Delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredBlogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No blog posts match your filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredBlogs.map((b) => (
                <article key={b.id} className="admin-card overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
                  <div className="relative h-40 bg-[var(--admin-bg)]">
                    {b.banner ? (
                      <img src={b.banner} alt={b.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[var(--admin-muted)]">
                        <BookOpen className="h-7 w-7" />
                      </div>
                    )}
                    <div className="absolute start-3 top-3 flex gap-1.5">
                      <Badge tone={b.status ? "success" : "warning"}>{b.status ? tr("Published") : tr("Draft")}</Badge>
                      {b.is_featured && <Badge tone="info">{tr("Featured")}</Badge>}
                    </div>
                  </div>
                  <div className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[var(--admin-muted)]">
                      <span>{b.category_name || tr("General")}</span>
                      <span>{b.created_at}</span>
                    </div>
                    <h3 className="line-clamp-2 text-sm font-black text-[var(--admin-ink)]">{b.title}</h3>
                    <p className="line-clamp-2 text-xs text-[var(--admin-muted)]">{b.short_description}</p>
                    <div className="flex items-center justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                      <Link href={`/blogs/${b.slug}`} target="_blank" className={themeBtnOutlineCls}>
                        {tr("Preview")}
                      </Link>
                      <button type="button" onClick={() => openEditPost(b)} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer">
                        {tr("Edit")}
                      </button>
                      <button type="button" onClick={() => handleDeleteBlog(b)} className={themeBtnDangerCls}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {([
                { key: "published", label: tr("Published Articles"), items: filteredBlogs.filter((b) => b.status) },
                { key: "draft", label: tr("Drafts"), items: filteredBlogs.filter((b) => !b.status) },
              ] as const).map((col) => (
                <div key={col.key} className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] p-4">
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-4 py-2 text-xs font-black text-[var(--admin-ink)]">
                    <span>{col.label}</span>
                    <span className="admin-accent-badge rounded-full px-2 py-0.5 text-[10px]">{col.items.length}</span>
                  </div>
                  <div className="space-y-2.5">
                    {col.items.map((b) => (
                      <div key={b.id} className="admin-card flex items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[var(--admin-ink)]">{b.title}</p>
                          <p className="text-[10px] text-[var(--admin-muted)]">{b.category_name || tr("General")} · {b.created_at}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" onClick={() => openEditPost(b)} className="admin-accent-btn rounded-lg px-2.5 py-1 text-[10px] font-black cursor-pointer">
                            {tr("Edit")}
                          </button>
                          <button type="button" onClick={() => handleToggleBlog(b)} className={themeBtnOutlineCls}>
                            {b.status ? tr("Draft") : tr("Publish")}
                          </button>
                        </div>
                      </div>
                    ))}
                    {col.items.length === 0 && <p className="py-6 text-center text-xs text-[var(--admin-muted)]">{tr("No posts")}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 2: CATEGORIES ======================== */}
      {activeTab === "categories" && (
        <div className="space-y-4">
          <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tr("Search blog categories...")}
                  className={`ps-9 ${themeFieldCls}`}
                />
              </div>
              {selectedCatIds.length > 0 && (
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)] px-2.5 py-1">
                  <span className="text-[11px] font-black text-[var(--admin-ink)]">
                    {selectedCatIds.length} {tr("selected")}
                  </span>
                  <button
                    type="button"
                    onClick={() => runBlogBulk("blog_categories", "delete", selectedCatIds, tr("Delete"), () => setSelectedCatIds([]))}
                    className="rounded-lg bg-[var(--admin-danger-bg)] px-2 py-1 text-[10px] font-bold text-[var(--admin-danger)] border border-[var(--admin-danger-border)] cursor-pointer"
                  >
                    {tr("Delete")}
                  </button>
                </div>
              )}
            </div>
            <AdminViewSwitcher value={viewMode} onChange={changeView} showKanban={false} />
          </div>

          {isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : viewMode === "table" ? (
            <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select all categories")}
                        checked={filteredCategories.length > 0 && selectedCatIds.length === filteredCategories.length}
                        onChange={(e) => setSelectedCatIds(e.target.checked ? filteredCategories.map((c) => c.id) : [])}
                      />
                    </th>
                    <th className="px-4 py-3 text-start">{tr("Category Name")}</th>
                    <th className="px-4 py-3 text-start">{tr("URL Slug")}</th>
                    <th className="px-4 py-3 text-start">{tr("Posts")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {filteredCategories.map((c) => (
                    <tr key={c.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedCatIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedCatIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id)))
                          }
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">
                        <span className="inline-flex items-center gap-2">
                          <FolderTree className="h-4 w-4 text-[var(--admin-muted)]" />
                          {c.category_name}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--admin-muted)]">/{c.slug}</td>
                      <td className="px-4 py-3">
                        <Badge tone="default">{c.posts_count ?? blogs.filter((b) => b.category_id === c.id).length} {tr("posts")}</Badge>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditCat(c)}
                            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-raised)] p-1.5 text-[var(--admin-ink)] hover:bg-[var(--admin-accent-soft)] cursor-pointer"
                            title={tr("Edit")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c)}
                            className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-1.5 text-[var(--admin-danger)] cursor-pointer"
                            title={tr("Delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCategories.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center text-[var(--admin-muted)]">
                        {tr("No categories yet.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCategories.map((c) => (
                <div key={c.id} className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5">
                  <div className="flex items-start justify-between">
                    <div className="admin-accent-badge flex h-10 w-10 items-center justify-center rounded-xl">
                      <FolderTree className="h-5 w-5" />
                    </div>
                    <Badge tone="default">{c.posts_count ?? blogs.filter((b) => b.category_id === c.id).length} {tr("posts")}</Badge>
                  </div>
                  <h3 className="mt-3 text-sm font-black text-[var(--admin-ink)]">{c.category_name}</h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--admin-muted)]">/{c.slug}</p>
                  <div className="mt-4 flex justify-end gap-1.5 border-t border-[var(--admin-line)] pt-3">
                    <button type="button" onClick={() => openEditCat(c)} className="admin-accent-btn rounded-xl px-3 py-1.5 text-[11px] font-black cursor-pointer">
                      {tr("Edit")}
                    </button>
                    <button type="button" onClick={() => handleDeleteCategory(c)} className={themeBtnDangerCls}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== MODAL: CREATE / EDIT BLOG POST (SPLIT STUDIO) ======================== */}
      <AdminWorkspaceModal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title={editingBlogId ? tr("Edit Blog Post") : tr("Create Blog Post")}
        subtitle={tr("Rich document studio with live storefront card, article body, and Google SEO preview.")}
        badge={form.status ? tr("Published") : tr("Draft")}
        maxWidth="max-w-7xl"
        previewTitle={tr("Live Storefront & SEO Preview")}
        preview={
          <div className="space-y-4">
            {/* Storefront Card Preview */}
            <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-sm">
              <div className="relative h-44 bg-[var(--admin-bg)]">
                {form.banner ? (
                  <img
                    src={form.banner}
                    alt={form.title || tr("Blog cover")}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-[var(--admin-muted)]">
                    <BookOpen className="h-8 w-8" />
                  </div>
                )}
                <span className="admin-accent-badge absolute start-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-black">
                  {selectedCatName}
                </span>
                {form.is_featured && (
                  <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                    <Star className="h-2.5 w-2.5 fill-current" /> {tr("Featured")}
                  </span>
                )}
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center gap-2 text-[10px] font-semibold text-[var(--admin-muted)]">
                  <Clock className="h-3 w-3" /> {readMins} {tr("min read")} · {wordCount} {tr("words")}
                </div>
                <h4 className="line-clamp-2 text-sm font-black text-[var(--admin-ink)]">
                  {form.title || tr("Your Editorial Story Headline")}
                </h4>
                <p className="line-clamp-2 text-xs text-[var(--admin-muted)]">
                  {form.short_description || tr("A compelling excerpt appears here on your storefront blog hub.")}
                </p>
                {form.tags && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {form.tags
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .slice(0, 4)
                      .map((tag) => (
                        <span key={tag} className="inline-flex items-center gap-1 rounded-md border border-[var(--admin-line)] bg-[var(--admin-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">
                          <Tag className="h-2.5 w-2.5" /> {tag}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Live Article Body Preview */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
              <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
                {tr("Live Article Body Preview")}
              </p>
              {form.description && form.description.replace(/<[^>]+>/g, "").trim() ? (
                <div
                  className="cms-prose prose prose-sm max-h-56 overflow-y-auto text-xs text-[var(--admin-ink)]"
                  dangerouslySetInnerHTML={{ __html: form.description }}
                />
              ) : (
                <p className="py-4 text-center text-xs text-[var(--admin-muted)]">
                  {tr("Start writing in the document editor to preview your formatted article here.")}
                </p>
              )}
            </div>

            {/* Google Search SERP Preview */}
            <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">{tr("Google Search Preview")}</p>
              <p className="truncate text-[11px] text-[var(--admin-success)]">storefront.com/blogs/{previewSlug}</p>
              <p className="line-clamp-1 text-sm font-bold text-blue-600">
                {form.meta_title || form.title || tr("Article SEO Title")}
              </p>
              <p className="line-clamp-2 text-xs text-[var(--admin-muted)]">
                {form.meta_description || form.short_description || tr("Meta description snippet shown in search engine results.")}
              </p>
            </div>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setPostModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="blog-post-form"
              disabled={savingPost}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {savingPost ? tr("Saving...") : editingBlogId ? tr("Save Changes") : tr("Publish Post")}
            </button>
          </>
        }
      >
        <form id="blog-post-form" onSubmit={handleSaveBlog} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Post Title")}</label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={tr("e.g. Top 10 Smart Home Upgrades for 2026")}
                className={themeFieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Category")}</label>
              <Select
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                className={themeFieldCls}
              >
                <option value="">{tr("Select Category")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.category_name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Banner Image")}</label>
              <div className="flex items-center gap-2">
                <Input
                  value={form.banner}
                  onChange={(e) => setForm((f) => ({ ...f, banner: e.target.value }))}
                  placeholder="/uploads/..."
                  className={`text-xs ${themeFieldCls}`}
                />
                <ImagePickButton label={tr("Pick")} onSelect={(file) => setForm((f) => ({ ...f, banner: file.url }))} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Tags (comma separated)")}</label>
              <Input
                value={form.tags}
                onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                placeholder="buying-guide, electronics, deals"
                className={themeFieldCls}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Short Excerpt")}</label>
            <Textarea
              rows={2}
              value={form.short_description}
              onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
              placeholder={tr("2-line summary shown on blog cards...")}
              className={themeFieldCls}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Article Body (Rich Document Editor)")}
            </label>
            <TiptapDocumentCanvas
              key={editingBlogId ?? "new-blog-post"}
              value={form.description}
              onChange={(html) => setForm((f) => ({ ...f, description: html }))}
              placeholder={tr('Start writing your article, or type "/" for headings, tables, images, callouts, and ready blocks...')}
              sourceMode={docSourceMode}
              onToggleSourceMode={() => setDocSourceMode((v) => !v)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Title")}</label>
              <Input
                value={form.meta_title}
                onChange={(e) => setForm((f) => ({ ...f, meta_title: e.target.value }))}
                placeholder={tr("Optional custom search title")}
                className={themeFieldCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("SEO Meta Description")}</label>
              <Input
                value={form.meta_description}
                onChange={(e) => setForm((f) => ({ ...f, meta_description: e.target.value }))}
                placeholder={tr("Optional search snippet")}
                className={themeFieldCls}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-ink)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))} />
              {tr("Feature as Lead Story")}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.checked }))} />
              {tr("Published Live")}
            </label>
          </div>
        </form>
      </AdminWorkspaceModal>

      {/* ======================== MODAL: CREATE / EDIT BLOG CATEGORY (SPLIT STUDIO) ======================== */}
      <AdminWorkspaceModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCatId ? tr("Edit Blog Category") : tr("Create Blog Category")}
        subtitle={tr("Categories power the storefront blog filter pills and navigation.")}
        maxWidth="max-w-2xl"
        previewTitle={tr("Storefront Pill Preview")}
        preview={
          <div className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4 space-y-2.5">
            <span className="admin-accent-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black">
              <FolderTree className="h-3.5 w-3.5" /> {catName.trim() || tr("Buying Guides")}
            </span>
            <p className="font-mono text-[11px] text-[var(--admin-muted)]">/blogs?category={catSlugPreview}</p>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setCatModalOpen(false)} className={themeBtnOutlineCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="blog-cat-form"
              disabled={savingCat}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
            >
              {savingCat ? tr("Saving...") : editingCatId ? tr("Save Changes") : tr("Create Category")}
            </button>
          </>
        }
      >
        <form id="blog-cat-form" onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Category Name")}</label>
            <Input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={tr("e.g. Buying Guides")}
              className={themeFieldCls}
            />
          </div>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}

export default function AdminBlogsPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={5} />}>
      <AdminBlogsPageInner />
    </Suspense>
  );
}
