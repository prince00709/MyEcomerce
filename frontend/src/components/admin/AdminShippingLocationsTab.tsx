"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import { Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

export interface LocationCountrySummary {
  id: number;
  code: string;
  name: string;
  states_count: number;
  cities_count: number;
  areas_count: number;
}

export interface LocationSummaryPayload {
  countries: LocationCountrySummary[];
  totals: {
    active_countries: number;
    states: number;
    cities: number;
    areas: number;
  };
}

interface StateRow {
  id: number;
  name: string;
  country_id: number;
  country_name: string;
  country_code: string;
  cities_count: number;
  status: number;
}

interface CityRow {
  id: number;
  name: string;
  state_id: number;
  state_name: string;
  country_id: number;
  country_name: string;
  cost: number;
  areas_count: number;
  status: number;
}

interface AreaRow {
  id: number;
  name: string;
  city_id: number;
  city_name: string;
  state_id: number;
  state_name: string;
  country_id: number;
  country_name: string;
  cost: number;
  status: number;
}

interface PaginatedPayload<T> {
  data: T[];
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

type LevelTab = "states" | "cities" | "areas";

function MiniToggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
        checked ? "bg-emerald-500" : "bg-slate-200"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function AdminShippingLocationsTab({
  onNavigateCountries,
}: {
  onNavigateCountries: () => void;
}) {
  const qc = useQueryClient();
  const [level, setLevel] = useState<LevelTab>("cities");
  const [countryId, setCountryId] = useState<string>("");
  const [stateFilterId, setStateFilterId] = useState<string>("");
  const [cityFilterId, setCityFilterId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkCost, setBulkCost] = useState("");
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formName, setFormName] = useState("");
  const [formCountryId, setFormCountryId] = useState("");
  const [formStateId, setFormStateId] = useState("");
  const [formCityId, setFormCityId] = useState("");
  const [formCost, setFormCost] = useState("60");
  const [formStatus, setFormStatus] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const { data: summary } = useQuery({
    queryKey: ["admin-shipping-locations-summary"],
    queryFn: async () =>
      (await apiClient.get<ApiResponse<LocationSummaryPayload>>("/admin/shipping/locations/summary")).data.data,
  });

  // Default country selection to first active country (Bangladesh first from API)
  useEffect(() => {
    if (!countryId && summary?.countries?.length) {
      setCountryId(String(summary.countries[0].id));
    }
  }, [summary, countryId]);

  // Reset pagination & selections on filter changes
  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [level, countryId, stateFilterId, cityFilterId, debouncedSearch, statusFilter]);

  // Dropdown options for states of selected country (used in filters & modal)
  const effectiveStateCountry = modalOpen ? formCountryId || countryId : countryId;
  const { data: stateOptions } = useQuery({
    queryKey: ["admin-location-state-options", effectiveStateCountry],
    enabled: Boolean(effectiveStateCountry),
    queryFn: async () => {
      const res = await apiClient.get<PaginatedPayload<StateRow>>("/admin/shipping/locations/states", {
        params: { country_id: effectiveStateCountry, per_page: 100, page: 1 },
      });
      return res.data.data || [];
    },
  });

  // Dropdown options for cities of selected state (used in Areas filter & modal)
  const effectiveCityState = modalOpen ? formStateId || stateFilterId : stateFilterId;
  const { data: cityOptions } = useQuery({
    queryKey: ["admin-location-city-options", effectiveStateCountry, effectiveCityState],
    enabled: Boolean(effectiveCityState || (level === "areas" && effectiveStateCountry)),
    queryFn: async () => {
      const res = await apiClient.get<PaginatedPayload<CityRow>>("/admin/shipping/locations/cities", {
        params: {
          country_id: effectiveCityState ? undefined : effectiveStateCountry,
          state_id: effectiveCityState || undefined,
          per_page: 100,
          page: 1,
        },
      });
      return res.data.data || [];
    },
  });

  // Main paginated table query
  const { data: listPayload, isLoading } = useQuery({
    queryKey: [
      "admin-shipping-locations-list",
      level,
      countryId,
      stateFilterId,
      cityFilterId,
      debouncedSearch,
      statusFilter,
      page,
    ],
    queryFn: async () => {
      const endpoint =
        level === "states"
          ? "/admin/shipping/locations/states"
          : level === "cities"
          ? "/admin/shipping/locations/cities"
          : "/admin/shipping/locations/areas";
      const params: Record<string, string | number | undefined> = {
        country_id: countryId || undefined,
        search: debouncedSearch || undefined,
        status: statusFilter,
        per_page: 25,
        page,
      };
      if (level === "cities" || level === "areas") {
        params.state_id = stateFilterId || undefined;
      }
      if (level === "areas") {
        params.city_id = cityFilterId || undefined;
      }
      const res = await apiClient.get<PaginatedPayload<StateRow | CityRow | AreaRow>>(endpoint, { params });
      return res.data;
    },
  });

  const rows = listPayload?.data || [];
  const meta = listPayload?.meta || { current_page: 1, last_page: 1, per_page: 25, total: rows.length };
  const allVisibleSelected = rows.length > 0 && rows.every((r) => selectedIds.includes(r.id));

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["admin-shipping-locations-summary"] });
    qc.invalidateQueries({ queryKey: ["admin-shipping-locations-list"] });
    qc.invalidateQueries({ queryKey: ["admin-location-state-options"] });
    qc.invalidateQueries({ queryKey: ["admin-location-city-options"] });
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.id));
    }
  };

  const handleToggleRow = async (row: StateRow | CityRow | AreaRow, next: boolean) => {
    const label = level === "states" ? "division / state" : level === "cities" ? "city / district" : "area";
    const ok = await confirmAction({
      title: `${next ? "Activate" : "Deactivate"} "${row.name}"?`,
      text: next
        ? tr("Customers will be able to choose this {label} at checkout.", { label: label })
        : `This ${label} will be hidden from checkout dropdowns.`,
      confirmButtonText: next ? tr("Activate") : tr("Deactivate"),
      danger: !next,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/shipping/locations/${level}/${row.id}/toggle`);
      await notifySuccess(`"${row.name}" ${next ? "activated" : "deactivated"}.`);
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeleteArea = async (row: AreaRow) => {
    const ok = await confirmAction({
      title: tr("Delete area \"{name}\"?", { name: row.name }),
      text: tr("This removes the area and its custom delivery fee permanently."),
      confirmButtonText: tr("Delete Area"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/shipping/locations/areas/${row.id}`);
      await notifySuccess(tr("Area \"{name}\" deleted.", { name: row.name }));
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleBulkStatus = async (status: boolean) => {
    if (!selectedIds.length) return;
    const ok = await confirmAction({
      title: tr("{Deactivate} {selectedIds} selected item(s)?", { Deactivate: status ? "Activate" : "Deactivate", selectedIds: selectedIds.length }),
      text: status
        ? tr("All selected entries will be enabled for storefront checkout.")
        : tr("All selected entries will be hidden from storefront checkout."),
      confirmButtonText: status ? tr("Activate Selected") : tr("Deactivate Selected"),
      danger: !status,
    });
    if (!ok) return;
    setBusy(true);
    try {
      if (level === "states") {
        await apiClient.post("/admin/shipping/locations/states/bulk-status", { ids: selectedIds, status });
      } else {
        await apiClient.post(`/admin/shipping/locations/${level}/bulk-update`, { ids: selectedIds, status });
      }
      await notifySuccess(tr("{selectedIds} item(s) updated.", { selectedIds: selectedIds.length }));
      setSelectedIds([]);
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkCost = async () => {
    if (!selectedIds.length || level === "states") return;
    const parsed = Number(bulkCost);
    if (bulkCost.trim() === "" || Number.isNaN(parsed) || parsed < 0) {
      await notifyError(tr("Enter a valid non-negative delivery fee (৳)."));
      return;
    }
    const ok = await confirmAction({
      title: tr("Set delivery fee ৳{parsed} for {selectedIds} selected {level}?", { parsed: parsed.toFixed(2), selectedIds: selectedIds.length, level: level }),
      text: tr("Checkout will charge this delivery fee whenever Area / City Wise Shipping is active."),
      confirmButtonText: tr("Apply Fee"),
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiClient.post(`/admin/shipping/locations/${level}/bulk-update`, { ids: selectedIds, cost: parsed });
      await notifySuccess(tr("Delivery fee set to ৳{parsed} for {selectedIds} {level}.", { parsed: parsed.toFixed(2), selectedIds: selectedIds.length, level: level }));
      setBulkCost("");
      setSelectedIds([]);
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeedStarterAreas = async () => {
    const ok = await confirmAction({
      title: tr("Seed popular starter areas?"),
      text: tr("Adds major Dhaka, Chattogram, Sylhet, Khulna, Rajshahi areas (Gulshan, Banani, Dhanmondi, Uttara, Mirpur, etc.) plus starter hubs for other active countries without creating duplicates."),
      confirmButtonText: tr("Seed Areas"),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await apiClient.post<ApiResponse<{ created: number }>>("/admin/shipping/locations/seed-areas");
      await notifySuccess(res.data.message || tr("Starter areas seeded."));
      setLevel("areas");
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setFormName("");
    setFormCountryId(countryId || String(summary?.countries?.[0]?.id || ""));
    setFormStateId(stateFilterId || String(stateOptions?.[0]?.id || ""));
    setFormCityId(cityFilterId || String(cityOptions?.[0]?.id || ""));
    setFormCost("60");
    setFormStatus(true);
    setModalOpen(true);
  };

  const openEditModal = (row: StateRow | CityRow | AreaRow) => {
    setEditingId(row.id);
    setFormName(row.name);
    setFormCountryId(String(row.country_id || countryId || ""));
    if ("state_id" in row) {
      setFormStateId(String(row.state_id || ""));
    }
    if ("city_id" in row) {
      setFormCityId(String(row.city_id || ""));
    }
    if ("cost" in row) {
      setFormCost(String(row.cost ?? 0));
    }
    setFormStatus(Boolean(row.status));
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = formName.trim();
    if (!clean) {
      await notifyError(tr("Name is required."));
      return;
    }
    if (level === "states" && !Number(formCountryId)) {
      await notifyError(tr("Please select an activated country first."));
      return;
    }
    if (level === "cities" && !Number(formStateId)) {
      await notifyError(tr("Please select a division / state first."));
      return;
    }
    if (level === "areas" && !Number(formCityId)) {
      await notifyError(tr("Please select a district / city first."));
      return;
    }
    const entityLabel =
      level === "states" ? "Division / State" : level === "cities" ? "City / District" : "Area / Thana";
    const ok = await confirmAction({
      title: editingId ? tr("Update {entityLabel} \"{clean}\"?", { entityLabel: entityLabel, clean: clean }) : tr("Add {entityLabel} \"{clean}\"?", { entityLabel: entityLabel, clean: clean }),
      text:
        level === "states"
          ? tr("This entry will immediately update the checkout location hierarchy.")
          : tr("Delivery fee will be saved as ৳{formCost}.", { formCost: Number(formCost || 0).toFixed(2) }),
      confirmButtonText: editingId ? tr("Save Changes") : tr("Create {entityLabel}", { entityLabel: entityLabel }),
    });
    if (!ok) return;

    setBusy(true);
    try {
      if (level === "states") {
        const payload = {
          name: clean,
          country_id: Number(formCountryId),
          status: formStatus,
        };
        if (editingId) {
          await apiClient.put(`/admin/shipping/locations/states/${editingId}`, payload);
        } else {
          await apiClient.post("/admin/shipping/locations/states", payload);
        }
      } else if (level === "cities") {
        const payload = {
          name: clean,
          state_id: Number(formStateId),
          cost: Number(formCost || 0),
          status: formStatus,
        };
        if (editingId) {
          await apiClient.put(`/admin/shipping/locations/cities/${editingId}`, payload);
        } else {
          await apiClient.post("/admin/shipping/locations/cities", payload);
        }
      } else {
        const payload = {
          name: clean,
          city_id: Number(formCityId),
          cost: Number(formCost || 0),
          status: formStatus,
        };
        if (editingId) {
          await apiClient.put(`/admin/shipping/locations/areas/${editingId}`, payload);
        } else {
          await apiClient.post("/admin/shipping/locations/areas", payload);
        }
      }
      await notifySuccess(tr("{entityLabel} \"{clean}\" saved.", { entityLabel: entityLabel, clean: clean }));
      setModalOpen(false);
      invalidateAll();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const activeCountries = summary?.countries || [];
  const selectedCountryMeta = activeCountries.find((c) => String(c.id) === countryId);

  return (
    <div
      data-no-stretch="true"
      className="admin-card admin-table-card overflow-hidden rounded-2xl border border-sky-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]"
    >
      {/* Ambient Gradient Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100/80 px-5 py-4"
        style={{
          background:
            "linear-gradient(135deg, rgba(2, 132, 199, 0.11) 0%, rgba(14, 165, 233, 0.03) 65%, transparent 100%)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-500 to-indigo-600" />
          <div>
            <h3 className="text-sm font-black text-[var(--admin-ink)]">
              {tr("Activated Country Locations & Delivery Rates")}</h3>
            <p className="text-xs text-[var(--admin-muted)]">
              {tr("Manage Divisions/States, Districts/Cities, and Areas with per-location delivery fees for activated countries only.")}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedStarterAreas}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-800 transition hover:bg-amber-100 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {tr("Seed Starter Areas")}</button>
          <button
            type="button"
            onClick={openAddModal}
            className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr("Add")}{" "}{level === "states" ? tr("Division / State") : level === "cities" ? tr("City / District") : tr("Area")}
          </button>
        </div>
      </div>

      {/* Level Switcher + Activated Country Selector */}
      <div className="space-y-4 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/35 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 3 Inner Hierarchy Pills */}
          <div className="inline-flex flex-wrap rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-1 shadow-2xs">
            {(
              [
                {
                  key: "states" as const,
                  label: tr("Divisions / States"),
                  count: selectedCountryMeta ? selectedCountryMeta.states_count : summary?.totals.states ?? 0,
                },
                {
                  key: "cities" as const,
                  label: tr("Districts / Cities"),
                  count: selectedCountryMeta ? selectedCountryMeta.cities_count : summary?.totals.cities ?? 0,
                },
                {
                  key: "areas" as const,
                  label: tr("Areas / Thanas"),
                  count: selectedCountryMeta ? selectedCountryMeta.areas_count : summary?.totals.areas ?? 0,
                },
              ]
            ).map((tab) => {
              const active = level === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLevel(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      active ? "bg-white/20 text-white" : "bg-[var(--admin-bg)] text-[var(--admin-ink)]"
                    }`}
                  >
                    {tab.count.toLocaleString(intlLocale())}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Activated Country Picker */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--admin-muted)]">
              <Globe className="h-3.5 w-3.5 text-sky-600" />
              <span>{tr("Activated Country:")}</span>
            </div>
            <select
              value={countryId}
              onChange={(e) => {
                setCountryId(e.target.value);
                setStateFilterId("");
                setCityFilterId("");
              }}
              className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] outline-none focus:border-sky-500"
            >
              <option value="">{tr("All Activated Countries (")}{activeCountries.length})</option>
              {activeCountries.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} ({c.code}) — {c.states_count} {tr("div ·")}{" "}{c.cities_count} {tr("cities ·")}{" "}{c.areas_count} areas
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onNavigateCountries}
              className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 py-2 text-[11px] font-bold text-sky-700 hover:border-sky-400 cursor-pointer"
            >
              {tr("Activate More Countries")}</button>
          </div>
        </div>

        {/* Search + Cascading Parent Filters + Status Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("Search {thanas}...", { thanas: level === "states" ? "divisions / states" : level === "cities" ? "cities / districts" : "areas / thanas" })}
              className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-9 pe-3 text-xs text-[var(--admin-ink)] outline-none focus:border-sky-500"
            />
          </div>

          {(level === "cities" || level === "areas") && countryId && (
            <select
              value={stateFilterId}
              onChange={(e) => {
                setStateFilterId(e.target.value);
                setCityFilterId("");
              }}
              className="h-9 max-w-[210px] rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none focus:border-sky-500"
            >
              <option value="">{tr("All Divisions / States")}</option>
              {(stateOptions || []).map((st) => (
                <option key={st.id} value={String(st.id)}>
                  {st.name}
                </option>
              ))}
            </select>
          )}

          {level === "areas" && (stateFilterId || countryId) && (
            <select
              value={cityFilterId}
              onChange={(e) => setCityFilterId(e.target.value)}
              className="h-9 max-w-[210px] rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-semibold text-[var(--admin-ink)] outline-none focus:border-sky-500"
            >
              <option value="">{tr("All Cities / Districts")}</option>
              {(cityOptions || []).map((ct) => (
                <option key={ct.id} value={String(ct.id)}>
                  {ct.name}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5">
            {(["all", "active", "inactive"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold capitalize transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-slate-900 text-white"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/75 px-3.5 py-2.5">
            <div className="text-xs font-extrabold text-sky-900">
              {selectedIds.length} row{selectedIds.length === 1 ? "" : "s"} {tr("selected on this page")}</div>
            <div className="flex flex-wrap items-center gap-2">
              {level !== "states" && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={bulkCost}
                    onChange={(e) => setBulkCost(e.target.value)}
                    placeholder={tr("Fee (৳)")}
                    className="h-8 w-24 rounded-lg border border-sky-300 bg-white px-2.5 text-xs font-bold text-slate-900 outline-none focus:border-sky-600"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBulkCost}
                    className="h-8 rounded-lg bg-sky-600 px-3 text-[11px] font-bold text-white hover:bg-sky-700 cursor-pointer disabled:opacity-50"
                  >
                    {tr("Bulk Set Fee")}</button>
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus(true)}
                className="h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
              >
                {tr("Activate Selected")}</button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus(false)}
                className="h-8 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {tr("Deactivate Selected")}</button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                {tr("Clear")}</button>
            </div>
          </div>
        )}
      </div>

      {/* Table Body */}
      {isLoading ? (
        <div className="p-5">
          <TableSkeleton rows={8} cols={5} />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
            <MapPin className="h-6 w-6" />
          </div>
          <h4 className="mt-3 text-sm font-black text-[var(--admin-ink)]">
            {tr("No")}{" "}{level === "states" ? tr("divisions / states") : level === "cities" ? tr("cities / districts") : "areas"} found
          </h4>
          <p className="mt-1 max-w-md text-xs text-[var(--admin-muted)]">
            {level === "areas"
              ? tr("Click 'Seed Starter Areas' above to populate popular Dhaka, Chattogram, Sylhet, Khulna & Rajshahi areas with default fees, or add your own custom area.")
              : tr("Try clearing your search filter or add a new entry for this country.")}
          </p>
          {level === "areas" && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSeedStarterAreas}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {tr("Seed Starter Areas Now")}</button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/55 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="w-10 px-4 py-3">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="inline-flex items-center text-[var(--admin-muted)] hover:text-sky-600 cursor-pointer"
                    title={allVisibleSelected ? tr("Deselect all on page") : tr("Select all on page")}
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="h-4 w-4 text-sky-600" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">
                  {level === "states" ? tr("Division / State") : level === "cities" ? tr("District / City") : tr("Area / Thana")}
                </th>
                <th className="px-4 py-3">
                  {level === "states" ? tr("Country") : level === "cities" ? tr("Division / State") : tr("City & Division")}
                </th>
                <th className="px-4 py-3">
                  {level === "states" ? tr("Districts / Cities") : tr("Delivery Fee (৳)")}
                </th>
                <th className="px-4 py-3">{tr("Status")}</th>
                <th className="px-4 py-3 text-right">{tr("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-line)]">
              {rows.map((row) => {
                const isSelected = selectedIds.includes(row.id);
                return (
                  <tr
                    key={`${level}-${row.id}`}
                    className={`transition-colors ${
                      isSelected ? "bg-sky-50/55" : "hover:bg-[var(--admin-bg)]/45"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSelectRow(row.id)}
                        className="inline-flex items-center text-[var(--admin-muted)] hover:text-sky-600 cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-sky-600" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[var(--admin-ink)]">{row.name}</div>
                      {level === "cities" && "areas_count" in row && row.areas_count > 0 && (
                        <div className="mt-0.5 text-[10px] font-semibold text-sky-600">
                          {row.areas_count} area{row.areas_count === 1 ? "" : "s"} configured
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--admin-muted)]">
                      {level === "states" && "country_name" in row && (
                        <span className="font-semibold text-[var(--admin-ink)]">
                          {row.country_name}{" "}
                          <span className="rounded bg-[var(--admin-bg)] px-1.5 py-0.5 text-[10px] font-bold">
                            {(row as StateRow).country_code}
                          </span>
                        </span>
                      )}
                      {level === "cities" && "state_name" in row && (
                        <div>
                          <div className="font-semibold text-[var(--admin-ink)]">{(row as CityRow).state_name}</div>
                          <div className="text-[10px]">{(row as CityRow).country_name}</div>
                        </div>
                      )}
                      {level === "areas" && "city_name" in row && (
                        <div>
                          <div className="font-semibold text-[var(--admin-ink)]">{(row as AreaRow).city_name}</div>
                          <div className="text-[10px]">
                            {(row as AreaRow).state_name} · {(row as AreaRow).country_name}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {level === "states" ? (
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                          {(row as StateRow).cities_count} cities
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                            Number((row as CityRow | AreaRow).cost || 0) > 0
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          ৳{Number((row as CityRow | AreaRow).cost || 0).toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <MiniToggle
                        checked={Boolean(row.status)}
                        onChange={(next) => handleToggleRow(row, next)}
                        label={tr("Toggle {name}", { name: row.name })}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2.5 text-[11px] font-bold text-[var(--admin-ink)] hover:border-sky-500 hover:text-sky-700 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          {tr("Edit")}</button>
                        {level === "areas" && (
                          <button
                            type="button"
                            onClick={() => handleDeleteArea(row as AreaRow)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title={tr("Delete Area")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Server-side Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/35 px-5 py-3 text-xs">
        <div className="font-semibold text-[var(--admin-muted)]">
          {tr("Showing page")}{" "}<span className="font-black text-[var(--admin-ink)]">{meta.current_page}</span> of{" "}
          <span className="font-black text-[var(--admin-ink)]">{meta.last_page}</span> ({meta.total.toLocaleString(intlLocale())}{" "}
          {tr("total)")}</div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={meta.current_page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] disabled:opacity-40 cursor-pointer"
          >
            {tr("Previous")}</button>
          <button
            type="button"
            disabled={meta.current_page >= meta.last_page}
            onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
            className="h-8 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] disabled:opacity-40 cursor-pointer"
          >
            {tr("Next")}</button>
        </div>
      </div>

      {/* Add / Edit Location Modal */}
      {modalOpen && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="my-auto flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b border-sky-100 px-5 py-4"
              style={{
                background:
                  "linear-gradient(135deg, rgba(2, 132, 199, 0.10) 0%, rgba(14, 165, 233, 0.02) 70%, #ffffff 100%)",
              }}
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-1.5 rounded-full bg-gradient-to-b from-sky-500 to-indigo-600" />
                <h4 className="text-sm font-black text-slate-900">
                  {editingId ? tr("Edit") : tr("Add")}{" "}
                  {level === "states" ? tr("Division / State") : level === "cities" ? tr("City / District") : tr("Area / Thana")}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveModal} className="flex-1 space-y-4 overflow-y-auto p-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">{tr("Country")}</label>
                <select
                  value={formCountryId}
                  onChange={(e) => {
                    setFormCountryId(e.target.value);
                    setFormStateId("");
                    setFormCityId("");
                  }}
                  required
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 focus:bg-white"
                >
                  <option value="">{tr("Select activated country")}</option>
                  {activeCountries.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              {(level === "cities" || level === "areas") && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">{tr("Division / State")}</label>
                  <select
                    value={formStateId}
                    onChange={(e) => {
                      setFormStateId(e.target.value);
                      setFormCityId("");
                    }}
                    required
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 focus:bg-white"
                  >
                    <option value="">{tr("Select division / state")}</option>
                    {(stateOptions || []).map((st) => (
                      <option key={st.id} value={String(st.id)}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {level === "areas" && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">{tr("District / City")}</label>
                  <select
                    value={formCityId}
                    onChange={(e) => setFormCityId(e.target.value)}
                    required
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 focus:bg-white"
                  >
                    <option value="">{tr("Select city / district")}</option>
                    {(cityOptions || []).map((ct) => (
                      <option key={ct.id} value={String(ct.id)}>
                        {ct.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-800">
                  {level === "states" ? tr("Division / State Name") : level === "cities" ? tr("City / District Name") : tr("Area / Thana Name")}
                </label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={level === "states" ? tr("e.g. Dhaka Division") : level === "cities" ? tr("e.g. Dhaka") : tr("e.g. Gulshan-2")}
                  required
                />
              </div>

              {level !== "states" && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-800">{tr("Delivery Fee (৳)")}</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formCost}
                    onChange={(e) => setFormCost(e.target.value)}
                    placeholder="60"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {tr("Charged at checkout when")}{" "}<strong>{tr("Area / City Wise Shipping")}</strong> {tr("is active.")}</p>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <span className="text-xs font-bold text-slate-800">{tr("Active at Checkout")}</span>
                <MiniToggle checked={formStatus} onChange={setFormStatus} label={tr("Active at Checkout")} />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  disabled={busy}
                  className="admin-accent-btn h-9 rounded-xl px-5 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busy ? tr("Saving...") : editingId ? tr("Save Changes") : tr("Create")}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.querySelector(".admin-portal") || document.body
      )}
    </div>
  );
}
