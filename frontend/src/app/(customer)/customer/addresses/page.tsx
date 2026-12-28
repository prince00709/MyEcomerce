"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Edit3, MapPin, Phone, Plus, Search, Trash2 } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import {
  AdminViewSwitcher,
  AdminWorkspaceModal,
  type WorkspaceViewMode,
} from "@/components/admin/AdminWorkspaceModal";
import { Badge, EmptyState, Input, Select } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";

interface CustomerAddress {
  id: number;
  address: string;
  country_id?: number | null;
  country_name?: string;
  state_id?: number | null;
  state_name?: string;
  city_id?: number | null;
  city_name?: string;
  postal_code?: string;
  phone?: string;
  set_default: boolean;
}

const EMPTY_FORM = {
  address: "",
  country_id: "",
  state_id: "",
  city_id: "",
  postal_code: "",
  phone: "",
  set_default: false,
};

const fieldCls =
  "border-[var(--admin-line)] bg-[var(--admin-raised)] text-[var(--admin-ink)] placeholder:text-[var(--admin-muted)]";

const outlineBtnCls =
  "inline-flex items-center gap-1.5 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-raised)] px-3 py-1.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-accent-border)] hover:bg-[var(--admin-accent-soft)] cursor-pointer active:scale-[0.98]";

const dangerBtnCls =
  "inline-flex items-center gap-1 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--admin-danger)] cursor-pointer active:scale-[0.98]";

export default function CustomerAddressesPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>("grid");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerAddress | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CustomerAddress[]>>("/customer/addresses");
      return r.data.data || [];
    },
  });

  const { data: countries = [] } = useQuery({
    queryKey: ["geo-countries"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>("/geo/countries");
      return r.data.data || [];
    },
  });

  const { data: states = [] } = useQuery({
    queryKey: ["geo-states", form.country_id],
    enabled: Boolean(form.country_id),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(
        `/geo/countries/${form.country_id}/states`
      );
      return r.data.data || [];
    },
  });

  const { data: cities = [] } = useQuery({
    queryKey: ["geo-cities", form.state_id],
    enabled: Boolean(form.state_id),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(
        `/geo/states/${form.state_id}/cities`
      );
      return r.data.data || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return addresses.filter((a) => {
      if (!q) return true;
      const hay = `${a.address} ${a.city_name || ""} ${a.state_name || ""} ${a.country_name || ""} ${a.phone || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [addresses, search]);

  const defaultAddr = addresses.find((a) => a.set_default);
  const uniqueCities = new Set(addresses.map((a) => a.city_name || a.state_name).filter(Boolean)).size;

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (addr: CustomerAddress) => {
    setEditing(addr);
    setForm({
      address: addr.address || "",
      country_id: addr.country_id ? String(addr.country_id) : "",
      state_id: addr.state_id ? String(addr.state_id) : "",
      city_id: addr.city_id ? String(addr.city_id) : "",
      postal_code: addr.postal_code || "",
      phone: addr.phone || "",
      set_default: Boolean(addr.set_default),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: editing ? tr("Update shipping address?") : tr("Save new shipping address?"),
      text: form.address,
      confirmButtonText: editing ? tr("Update Address") : tr("Save Address"),
      icon: "question",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const payload = {
        address: form.address.trim(),
        country_id: Number(form.country_id),
        state_id: form.state_id ? Number(form.state_id) : null,
        city_id: form.city_id ? Number(form.city_id) : null,
        postal_code: form.postal_code.trim() || null,
        phone: form.phone.trim(),
        set_default: form.set_default,
      };
      const r = editing
        ? await apiClient.put(`/customer/addresses/${editing.id}`, payload)
        : await apiClient.post("/customer/addresses", payload);
      await notifySuccess(
        r.data.message || (editing ? tr("Address updated") : tr("Address saved"))
      );
      setModalOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      qc.invalidateQueries({ queryKey: ["customer-addresses"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addr: CustomerAddress) => {
    const ok = await confirmAction({
      title: tr("Set as default shipping address?"),
      text: addr.address,
      confirmButtonText: tr("Set Default"),
      icon: "question",
    });
    if (!ok) return;
    try {
      await apiClient.post(`/customer/addresses/${addr.id}/default`);
      await notifySuccess(tr("Default address updated"));
      qc.invalidateQueries({ queryKey: ["customer-addresses"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (addr: CustomerAddress) => {
    const ok = await confirmAction({
      title: tr("Delete this address?"),
      text: addr.address,
      confirmButtonText: tr("Delete"),
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/customer/addresses/${addr.id}`);
      await notifySuccess(tr("Address removed"));
      qc.invalidateQueries({ queryKey: ["customer-addresses"] });
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const selectedCountry = countries.find((c) => String(c.id) === form.country_id)?.name;
  const selectedState = states.find((s) => String(s.id) === form.state_id)?.name;
  const selectedCity = cities.find((c) => String(c.id) === form.city_id)?.name;

  return (
    <div className="space-y-5 pb-14">
      <AdminPageHeader
        title={tr("Saved Addresses")}
        subtitle={tr("Manage your shipping and billing destinations for faster one-click checkout.")}
        badge={`${addresses.length} ${tr("Saved")}`}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-black cursor-pointer active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> {tr("Add Address")}
          </button>
        }
      />

      <StatStrip
        items={[
          { label: tr("Saved Addresses"), value: addresses.length },
          {
            label: tr("Primary City"),
            value: defaultAddr?.city_name || defaultAddr?.state_name || "—",
            tone: defaultAddr ? "success" : "default",
          },
          { label: tr("Regions Saved"), value: uniqueCities },
        ]}
      />

      <div className="admin-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-3.5">
        <div className="relative min-w-[210px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search street, city, or phone...")}
            className={`ps-9 ${fieldCls}`}
          />
        </div>
        <AdminViewSwitcher value={viewMode} onChange={setViewMode} showKanban={false} />
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-12">
          <EmptyState
            icon={<MapPin className="h-10 w-10" />}
            title={tr("No saved addresses yet")}
            description={tr("Add a home or office delivery destination to speed up checkout.")}
            action={
              <button
                type="button"
                onClick={openCreate}
                className="admin-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {tr("Add First Address")}
              </button>
            }
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((addr) => (
            <div
              key={addr.id}
              className={`admin-card flex flex-col justify-between rounded-2xl border p-5 transition ${
                addr.set_default
                  ? "border-[var(--admin-accent-border)] bg-[var(--admin-accent-soft)]"
                  : "border-[var(--admin-line)] bg-[var(--admin-card)] hover:border-[var(--admin-accent-border)]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="admin-accent-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                    <MapPin className="h-4 w-4" />
                  </span>
                  {addr.set_default && <Badge tone="success">{tr("Default")}</Badge>}
                </div>
                <p className="mt-3 text-sm font-black text-[var(--admin-ink)]">{addr.address}</p>
                <p className="mt-1 text-xs text-[var(--admin-muted)]">
                  {[addr.city_name, addr.state_name, addr.country_name, addr.postal_code]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {addr.phone && (
                  <p className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-[var(--admin-ink)]">
                    <Phone className="h-3 w-3 text-[var(--admin-muted)]" /> {addr.phone}
                  </p>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--admin-line)] pt-3">
                {!addr.set_default && (
                  <button type="button" onClick={() => handleSetDefault(addr)} className={outlineBtnCls}>
                    <Check className="h-3.5 w-3.5" /> {tr("Set Default")}
                  </button>
                )}
                <button type="button" onClick={() => openEdit(addr)} className={outlineBtnCls}>
                  <Edit3 className="h-3.5 w-3.5" /> {tr("Edit")}
                </button>
                <button type="button" onClick={() => handleDelete(addr)} className={dangerBtnCls}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="admin-card overflow-x-auto rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)] text-[10px] font-black uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="px-4 py-3 text-start">{tr("Street Address")}</th>
                <th className="px-4 py-3 text-start">{tr("Location")}</th>
                <th className="px-4 py-3 text-start">{tr("Phone")}</th>
                <th className="px-4 py-3 text-start">{tr("Status")}</th>
                <th className="px-4 py-3 text-end">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {filtered.map((addr) => (
                <tr key={addr.id} className="transition hover:bg-[var(--admin-accent-soft)]/30">
                  <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">{addr.address}</td>
                  <td className="px-4 py-3 text-[var(--admin-muted)]">
                    {[addr.city_name, addr.state_name, addr.country_name].filter(Boolean).join(", ")}
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--admin-ink)]">{addr.phone || "—"}</td>
                  <td className="px-4 py-3">
                    {addr.set_default ? (
                      <Badge tone="success">{tr("Default")}</Badge>
                    ) : (
                      <Badge tone="default">{tr("Saved")}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      {!addr.set_default && (
                        <button type="button" onClick={() => handleSetDefault(addr)} className={outlineBtnCls}>
                          {tr("Default")}
                        </button>
                      )}
                      <button type="button" onClick={() => openEdit(addr)} className={outlineBtnCls}>
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDelete(addr)} className={dangerBtnCls}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Split-Studio Add/Edit Address Modal */}
      <AdminWorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? tr("Edit Shipping Address") : tr("Add Shipping Address")}
        subtitle={tr("Enter your delivery location for one-click checkout.")}
        maxWidth="max-w-3xl"
        previewTitle={tr("Shipping Label Preview")}
        preview={
          <div className="space-y-2 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-4">
            <div className="flex items-center justify-between">
              <span className="admin-accent-badge inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black">
                <MapPin className="h-3 w-3" /> {tr("Delivery Destination")}
              </span>
              {form.set_default && <Badge tone="success">{tr("Default")}</Badge>}
            </div>
            <p className="text-sm font-black text-[var(--admin-ink)]">
              {form.address || tr("House 12, Road 4, Gulshan")}
            </p>
            <p className="text-xs text-[var(--admin-muted)]">
              {[selectedCity, selectedState, selectedCountry, form.postal_code]
                .filter(Boolean)
                .join(", ") || tr("City, Region, Country")}
            </p>
            <p className="font-mono text-xs text-[var(--admin-ink)]">
              {form.phone || "+880 1700-000000"}
            </p>
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={outlineBtnCls}>
              {tr("Cancel")}
            </button>
            <button
              type="submit"
              form="add-address-form"
              disabled={saving}
              className="admin-accent-btn rounded-xl px-5 py-2 text-xs font-black cursor-pointer disabled:opacity-60"
            >
              {saving ? tr("Saving...") : editing ? tr("Update Address") : tr("Save Address")}
            </button>
          </>
        }
      >
        <form id="add-address-form" onSubmit={handleSave} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Street Address *")}
            </label>
            <Input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder={tr("House, Road, Block, Apartment...")}
              className={fieldCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Country *")}
            </label>
            <Select
              required
              value={form.country_id}
              onChange={(e) =>
                setForm({ ...form, country_id: e.target.value, state_id: "", city_id: "" })
              }
              className={fieldCls}
            >
              <option value="">{tr("Select Country")}</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Region / State")}
            </label>
            <Select
              value={form.state_id}
              disabled={!form.country_id}
              onChange={(e) => setForm({ ...form, state_id: e.target.value, city_id: "" })}
              className={fieldCls}
            >
              <option value="">{tr("Select Region")}</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("City")}</label>
            <Select
              value={form.city_id}
              disabled={!form.state_id}
              onChange={(e) => setForm({ ...form, city_id: e.target.value })}
              className={fieldCls}
            >
              <option value="">{tr("Select City")}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Postal Code")}
            </label>
            <Input
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              placeholder="1212"
              className={fieldCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">
              {tr("Phone *")}
            </label>
            <Input
              required
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+880 17XX-XXXXXX"
              className={fieldCls}
            />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 pt-1 text-xs font-bold text-[var(--admin-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.set_default}
              onChange={(e) => setForm({ ...form, set_default: e.target.checked })}
              className="h-4 w-4 rounded accent-[var(--admin-accent)]"
            />
            {tr("Set as default checkout shipping address")}
          </label>
        </form>
      </AdminWorkspaceModal>
    </div>
  );
}
