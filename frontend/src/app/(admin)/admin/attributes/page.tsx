"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Palette, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input } from "@/components/ui/primitives";
import { AdminPageHeader, AdminQueryError } from "@/components/admin/AdminViewPrimitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface AttributesPayload {
  attributes: Array<{ id: number; name: string; values: Array<{ id: number; value: string }> }>;
  colors: Array<{ id: number; name: string; code: string }>;
}

export default function AdminAttributesPage() {
  const qc = useQueryClient();
  const [attrName, setAttrName] = useState("");
  const [valDrafts, setValDrafts] = useState<Record<number, string>>({});
  const [colorName, setColorName] = useState("");
  const [colorCode, setColorCode] = useState("#CC0000");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-attributes"],
    queryFn: async () => (await apiClient.get<ApiResponse<AttributesPayload>>("/admin/attributes")).data.data,
  });

  const addAttribute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post("/admin/attributes", { name: attrName });
      setAttrName("");
      notify.success(tr("Attribute created."));
      qc.invalidateQueries({ queryKey: ["admin-attributes"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const addValue = async (attrId: number) => {
    const val = (valDrafts[attrId] || "").trim();
    if (!val) return;
    try {
      await apiClient.post(`/admin/attributes/${attrId}/values`, { value: val });
      setValDrafts((p) => ({ ...p, [attrId]: "" }));
      notify.success(tr("Attribute value added."));
      qc.invalidateQueries({ queryKey: ["admin-attributes"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const addColor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post("/admin/colors", { name: colorName, code: colorCode });
      setColorName("");
      notify.success(tr("Color added."));
      qc.invalidateQueries({ queryKey: ["admin-attributes"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading) return <TableSkeleton rows={5} cols={3} />;
  if (isError) {
    return (
      <AdminQueryError
        title={tr("Could not load attributes")}
        message={getApiErrorMessage(error, tr("Attributes and colors did not load. Retry to fetch the current catalog options."))}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <AdminPageHeader
        title={tr("Attributes & colors")}
        subtitle={tr("Manage product attributes, values, and color swatches used by the catalog.")}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
          <h2 className="text-sm font-extrabold text-[var(--admin-ink)]">{tr("Attributes (")}{data?.attributes?.length || 0})</h2>
          <form onSubmit={addAttribute} className="flex gap-2">
            <Input required value={attrName} onChange={(e) => setAttrName(e.target.value)} placeholder={tr("New attribute (e.g. Viscosity, Size, Voltage)")} />
            <Button type="submit" size="sm">{tr("Add")}</Button>
          </form>
          <div className="space-y-3">
            {(data?.attributes || []).map((a) => (
              <div key={a.id} className="space-y-2.5 rounded-xl border border-[var(--admin-line)] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{a.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.delete(`/admin/attributes/${a.id}`);
                      notify.success(tr("Attribute deleted."));
                      qc.invalidateQueries({ queryKey: ["admin-attributes"] });
                    }}
                    className="admin-action admin-action-delete"
                    title={tr("Delete attribute")}
                    aria-label={tr("Delete attribute")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {a.values.map((v) => (
                    <span key={v.id} className="rounded-full bg-[var(--admin-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--admin-ink)]">
                      {v.value}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={valDrafts[a.id] || ""}
                    onChange={(e) => setValDrafts((p) => ({ ...p, [a.id]: e.target.value }))}
                    placeholder={tr("Add value...")}
                    className="h-8 text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => addValue(a.id)}>{tr("Add Value")}</Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-6">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[var(--admin-ink)]">
            <Palette className="h-4 w-4" /> {tr("Colors (")}{data?.colors?.length || 0})
          </h2>
          <form onSubmit={addColor} className="flex gap-2">
            <Input required value={colorName} onChange={(e) => setColorName(e.target.value)} placeholder={tr("Color name")} />
            <input type="color" value={colorCode} onChange={(e) => setColorCode(e.target.value)} className="h-10 w-12 rounded-lg border border-[var(--admin-line)] p-1" />
            <Button type="submit" size="sm">{tr("Add")}</Button>
          </form>
          <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {(data?.colors || []).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--admin-line)] p-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: c.code }} />
                  <span className="truncate font-semibold">{c.name}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.delete(`/admin/colors/${c.id}`);
                    notify.success(tr("Color removed."));
                    qc.invalidateQueries({ queryKey: ["admin-attributes"] });
                  }}
                  className="admin-action admin-action-delete"
                  title={tr("Delete color")}
                  aria-label={tr("Delete color")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
