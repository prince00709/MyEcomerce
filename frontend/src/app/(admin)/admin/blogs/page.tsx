"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface BlogsPayload {
  blogs: Array<{ id: number; title: string; slug: string; category_name: string | null; created_at: string }>;
  categories: Array<{ id: number; category_name: string }>;
}

export default function AdminBlogsPage() {
  const qc = useQueryClient();
  const [catName, setCatName] = useState("");
  const [form, setForm] = useState({ title: "", category_id: "", short_description: "", description: "" });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-blogs"],
    queryFn: async () => (await apiClient.get<ApiResponse<BlogsPayload>>("/admin/blogs")).data.data,
  });

  if (isLoading) return <TableSkeleton rows={5} cols={4} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load blog posts")}
        message={getApiErrorMessage(error, tr("Blog posts did not load. Retry to fetch the current articles."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={tr("Blog Posts & Categories")}
        subtitle={tr("Publish articles and organize blog categories.")}
        badge={data?.blogs?.length || 0}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiClient.post("/admin/blogs", { ...form, category_id: Number(form.category_id) });
              setForm({ title: "", category_id: "", short_description: "", description: "" });
              notify.success(tr("Blog post published."));
              qc.invalidateQueries({ queryKey: ["admin-blogs"] });
            } catch (err) {
              notify.error(getApiErrorMessage(err));
            }
          }}
          className="space-y-3 rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-5"
        >
          <h2 className="text-sm font-extrabold">{tr("Publish Blog Article")}</h2>
          <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={tr("Article Title")} />
          <Select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
            <option value="">{tr("Select Category")}</option>
            {(data?.categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.category_name}</option>
            ))}
          </Select>
          <Input value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} placeholder={tr("Short summary")} />
          <Textarea required rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={tr("Article content...")} />
          <Button type="submit" className="w-full">{tr("Publish Article")}</Button>

          <div className="border-t border-[var(--sg-border)] pt-4">
            <div className="mb-2 text-xs font-extrabold">{tr("Add Blog Category")}</div>
            <div className="flex gap-2">
              <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder={tr("e.g. Maintenance Guides")} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (!catName.trim()) return;
                  await apiClient.post("/admin/blog-categories", { category_name: catName });
                  setCatName("");
                  notify.success(tr("Category created."));
                  qc.invalidateQueries({ queryKey: ["admin-blogs"] });
                }}
              >
                {tr("Add")}</Button>
            </div>
          </div>
        </form>

        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 lg:col-span-7 space-y-3">
          <h2 className="text-sm font-extrabold">{tr("Published Articles (")}{data?.blogs?.length || 0})</h2>
          {(data?.blogs || []).map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sg-border)] p-4 text-xs">
              <div>
                <div className="font-bold text-sm">{b.title}</div>
                <div className="text-[var(--sg-muted)]">{b.category_name || tr("General")} • /{b.slug} • {b.created_at}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiClient.delete(`/admin/blogs/${b.id}`);
                  notify.success(tr("Article deleted."));
                  qc.invalidateQueries({ queryKey: ["admin-blogs"] });
                }}
                className="admin-action admin-action-delete"
                title={tr("Delete article")}
                aria-label={tr("Delete article")}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
