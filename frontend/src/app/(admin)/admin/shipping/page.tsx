"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Box,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  MapPin,
  RefreshCw,
  Save,
  Search,
  Settings2,
  SlidersHorizontal,
  Store,
  Trash2,
  Truck,
  Warehouse,
} from "lucide-react";
import { AdminPageHeader, StatStrip } from "@/components/admin/AdminViewPrimitives";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";

interface KsaProviderData {
  key: "smsa" | "aramex" | "local_ksa";
  name: string;
  abbr: string;
  color: string;
  badges: string[];
  active: boolean;
  sandbox: boolean;
  supports_sandbox: boolean;
  description: string;
  credentials: Record<string, string>;
}

interface ShippingData {
  shipping_type: string;
  flat_rate_shipping_cost: string;
  shipping_cost_admin: string;
  has_state: boolean;
  ksa_providers: KsaProviderData[];
  countries: Array<{ id: number; code: string; name: string; status: number }>;
  carriers: Array<{ id: number; name: string; transit_time: string; free_shipping: number; status: number }>;
  zones: Array<{ id: number; name: string; status: number; rate: number; rate_formatted: string }>;
  pickup_points: Array<{ id: number; name: string; address: string; phone: string }>;
}

type ShippingTab = "providers" | "zones" | "carriers" | "configuration" | "strategy" | "countries" | "pickup";
const VALID_TABS: ShippingTab[] = ["providers", "zones", "carriers", "configuration", "strategy", "countries", "pickup"];

const STRATEGY_CARDS = [
  {
    key: "area_wise_shipping",
    title: "Area Wise Shipping Cost",
    description:
      "Fixed rate per city/area. If customers order multiple parts from one seller, shipping is calculated by the customer's delivery area.",
    icon: MapPin,
    accent: "bg-blue-50 text-blue-700",
  },
  {
    key: "product_wise_shipping",
    title: "Product Wise Shipping Cost",
    description:
      "Shipping cost is calculated by summing the individual shipping cost configured on each spare part in the cart.",
    icon: Box,
    accent: "bg-red-50 text-red-600",
  },
  {
    key: "flat_rate",
    title: "Flat Rate Shipping Cost",
    description:
      "One fixed shipping fee in BDT (or active currency) for the entire order regardless of how many items are purchased.",
    icon: DollarSign,
    accent: "bg-emerald-50 text-emerald-700",
  },
  {
    key: "seller_wise_shipping",
    title: "Seller Wise Shipping Cost",
    description:
      "Each vendor has a fixed shipping rate. Buying from two sellers adds each seller's rate together cleanly.",
    icon: Store,
    accent: "bg-amber-50 text-amber-700",
  },
  {
    key: "carrier_wise_shipping",
    title: "Carrier Wise Shipping Cost",
    description:
      "Shipping cost is calculated by carrier (Pathao, Steadfast, RedX, DHL, FedEx) using zone rates, weight ranges, or free-shipping thresholds.",
    icon: Truck,
    accent: "bg-violet-50 text-violet-700",
  },
];

const PROVIDER_FIELD_META: Record<string, { label: string; placeholder: string; secret?: boolean }> = {
  PATHAO_CLIENT_ID: { label: "Pathao Client ID", placeholder: "Pathao Merchant Client ID" },
  PATHAO_CLIENT_SECRET: { label: "Pathao Client Secret", placeholder: "Pathao Client Secret", secret: true },
  STEADFAST_API_KEY: { label: "Steadfast API Key", placeholder: "Steadfast Courier API Key", secret: true },
  STEADFAST_SECRET_KEY: { label: "Steadfast Secret Key", placeholder: "Steadfast Secret Key", secret: true },
  REDX_API_TOKEN: { label: "RedX API Token", placeholder: "RedX Bearer Token", secret: true },
  DHL_API_KEY: { label: "DHL Express API Key", placeholder: "International DHL API Key", secret: true },
  FEDEX_API_KEY: { label: "FedEx API Key", placeholder: "International FedEx API Key", secret: true },
  LOCAL_KSA_DELIVERY_LABEL: { label: "Display Label", placeholder: "Bangladesh Express Delivery" },
};

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || "Toggle"}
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

function KsaProviderCard({
  provider,
  onToggle,
  onSave,
}: {
  provider: KsaProviderData;
  onToggle: (provider: KsaProviderData["key"], active: boolean) => Promise<void>;
  onSave: (provider: KsaProviderData["key"], credentials: Record<string, string>, sandbox?: boolean) => Promise<void>;
}) {
  const [creds, setCreds] = useState<Record<string, string>>(provider.credentials || {});
  const [sandbox, setSandbox] = useState(provider.sandbox);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [shownSecrets, setShownSecrets] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCreds(provider.credentials || {});
    setSandbox(provider.sandbox);
  }, [provider]);

  const handleToggle = async (next: boolean) => {
    setToggling(true);
    try {
      await onToggle(provider.key, next);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(provider.key, creds, provider.supports_sandbox ? sandbox : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--sg-border)] px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[11px] font-black text-white shadow-2xs"
            style={{ backgroundColor: provider.color }}
          >
            {provider.abbr}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black text-[var(--sg-black)]">{provider.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {provider.badges.map((b) => (
                <span key={b} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {b}
                </span>
              ))}
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                  provider.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {provider.active ? "Active" : "Inactive"}
              </span>
              {provider.supports_sandbox && sandbox && (
                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700">
                  Sandbox
                </span>
              )}
            </div>
          </div>
        </div>
        <ToggleSwitch checked={provider.active} disabled={toggling} onChange={handleToggle} label={`Toggle ${provider.name}`} />
      </div>

      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
        <p className="text-xs leading-relaxed text-[var(--sg-muted)]">{provider.description}</p>
        <form onSubmit={handleSubmit} className="space-y-3">
          {Object.keys(creds).map((fieldKey) => {
            const meta = PROVIDER_FIELD_META[fieldKey] || { label: fieldKey.replace(/_/g, " "), placeholder: "" };
            const isSecret = Boolean(meta.secret);
            const isVisible = Boolean(shownSecrets[fieldKey]);
            return (
              <div key={fieldKey} className="grid gap-1.5 sm:grid-cols-12 sm:items-center">
                <label className="text-xs font-bold text-[var(--sg-ink)] sm:col-span-4">{meta.label}</label>
                <div className="relative sm:col-span-8">
                  <input
                    type={isSecret && !isVisible ? "password" : "text"}
                    value={creds[fieldKey] ?? ""}
                    onChange={(e) => setCreds((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                    placeholder={meta.placeholder}
                    className="h-9.5 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)]/50 px-3 pe-9 text-xs font-medium text-[var(--sg-black)] outline-none focus:border-[var(--sg-black)] focus:bg-white"
                  />
                  {isSecret && (
                    <button
                      type="button"
                      onClick={() => setShownSecrets((prev) => ({ ...prev, [fieldKey]: !prev[fieldKey] }))}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--sg-muted)] hover:text-[var(--sg-black)] cursor-pointer"
                      aria-label={isVisible ? "Hide secret" : "Show secret"}
                    >
                      {isVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {provider.supports_sandbox && (
            <div className="grid gap-1.5 pt-1 sm:grid-cols-12 sm:items-center">
              <label className="text-xs font-bold text-[var(--sg-ink)] sm:col-span-4">Sandbox Mode</label>
              <div className="sm:col-span-8">
                <ToggleSwitch checked={sandbox} onChange={setSandbox} label={`${provider.name} Sandbox`} />
              </div>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#009EF7] px-4 text-xs font-extrabold text-white shadow-2xs transition hover:bg-[#0086D1] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminShippingContent() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = (searchParams.get("tab") || "providers") as ShippingTab;
  const activeTab: ShippingTab = VALID_TABS.includes(rawTab) ? rawTab : "providers";

  const [carrierName, setCarrierName] = useState("");
  const [transitTime, setTransitTime] = useState("1-3 Days");
  const [carrierFree, setCarrierFree] = useState(false);
  const [zoneName, setZoneName] = useState("");
  const [pickup, setPickup] = useState({ name: "", address: "", phone: "" });
  const [countrySearch, setCountrySearch] = useState("");
  const [selectedStrategy, setSelectedStrategy] = useState("product_wise_shipping");
  const [flatRateCost, setFlatRateCost] = useState("0");
  const [adminSellerCost, setAdminSellerCost] = useState("0");
  const [savingStrategy, setSavingStrategy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-shipping"],
    queryFn: async () => (await apiClient.get<ApiResponse<ShippingData>>("/admin/shipping")).data.data,
  });

  useEffect(() => {
    if (data) {
      setSelectedStrategy(data.shipping_type || "product_wise_shipping");
      setFlatRateCost(data.flat_rate_shipping_cost || "0");
      setAdminSellerCost(data.shipping_cost_admin || "0");
    }
  }, [data]);

  const handleTabSelect = (tab: ShippingTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/admin/shipping?${params.toString()}`, { scroll: false });
  };

  const handleToggleProvider = async (provider: KsaProviderData["key"], active: boolean) => {
    try {
      await apiClient.post("/admin/shipping/provider-toggle", { provider, active });
      notify.success(`Shipping provider ${active ? "enabled" : "disabled"}.`);
      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleSaveProvider = async (
    provider: KsaProviderData["key"],
    credentials: Record<string, string>,
    sandbox?: boolean,
  ) => {
    try {
      await apiClient.post("/admin/shipping/provider-credentials", { provider, credentials, sandbox });
      notify.success("Shipping provider credentials saved.");
      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleToggleZone = async (id: number) => {
    try {
      await apiClient.post(`/admin/shipping/zones/${id}/toggle`);
      notify.success("Zone status updated.");
      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  const handleSaveStrategy = async () => {
    setSavingStrategy(true);
    try {
      await apiClient.post("/admin/shipping/strategy", { shipping_type: selectedStrategy });
      notify.success("Active shipping method updated.");
      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setSavingStrategy(false);
    }
  };

  const handleSaveConfig = async (payload: {
    flat_rate_shipping_cost?: number;
    shipping_cost_admin?: number;
    has_state?: boolean;
  }) => {
    try {
      await apiClient.post("/admin/shipping/config", payload);
      notify.success("Shipping configuration saved.");
      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    }
  };

  if (isLoading || !data) return <TableSkeleton rows={6} cols={4} />;

  const activeProvidersCount = (data.ksa_providers || []).filter((p) => p.active).length;
  const activeZonesCount = (data.zones || []).filter((z) => z.status === 1).length;
  const activeCarriersCount = (data.carriers || []).filter((c) => c.status === 1).length;
  const activeCountriesCount = (data.countries || []).filter((c) => c.status === 1).length;
  const activeStrategyObj = STRATEGY_CARDS.find((s) => s.key === data.shipping_type) || STRATEGY_CARDS[1];

  const filteredCountries = (data.countries || []).filter((c) => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
  });

  const tabs: Array<{ key: ShippingTab; label: string; icon: React.ReactNode }> = [
    { key: "providers", label: "Shipping Providers & Credentials", icon: <Truck className="h-3.5 w-3.5" /> },
    { key: "zones", label: "Shipping Zones", icon: <MapPin className="h-3.5 w-3.5" /> },
    { key: "carriers", label: "Shipping Carriers", icon: <Box className="h-3.5 w-3.5" /> },
    { key: "configuration", label: "Shipping Configuration", icon: <Settings2 className="h-3.5 w-3.5" /> },
    { key: "strategy", label: "Select Shipping Method", icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { key: "countries", label: "Shipping Countries", icon: <Globe className="h-3.5 w-3.5" /> },
    { key: "pickup", label: "Pickup Points", icon: <Warehouse className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Shipping Providers, Zones & Strategy"
        subtitle="Configure Bangladesh (Pathao, Steadfast, RedX) and international (DHL, FedEx) courier credentials, toggle delivery zones, and manage checkout shipping rates."
        badge={activeStrategyObj.title}
        actions={
          <>
            <button
              type="button"
              onClick={() => qc.invalidateQueries({ queryKey: ["admin-shipping"] })}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--sg-border)] bg-white px-3 text-xs font-extrabold text-[var(--sg-ink)] hover:border-[var(--sg-black)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <Link
              href="/checkout"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-50 px-3.5 text-xs font-extrabold text-sky-700 transition hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Preview Checkout</span>
            </Link>
          </>
        }
      />

      <StatStrip
        items={[
          { label: "Active Shipping Providers", value: `${activeProvidersCount} / ${data.ksa_providers?.length || 5}`, tone: "success" },
          { label: "Active Delivery Zones", value: `${activeZonesCount} / ${data.zones?.length || 0}`, tone: "success" },
          { label: "Active Carriers", value: `${activeCarriersCount} / ${data.carriers?.length || 0}` },
          { label: "Enabled Countries", value: activeCountriesCount, hint: `${data.pickup_points?.length || 0} pickup hubs` },
        ]}
      />

      {/* In-page tab bar superseded by shared AdminModuleTabs */}

      {/* Tab 1: KSA Shipping Providers & Inline Zones Quick-Toggle */}
      {activeTab === "providers" && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(data.ksa_providers || []).map((provider) => (
            <KsaProviderCard
              key={provider.key}
              provider={provider}
              onToggle={handleToggleProvider}
              onSave={handleSaveProvider}
            />
          ))}

          {/* Saudi Arabia Delivery Zones (Active / Inactive) Card */}
          <div className="flex flex-col rounded-2xl border border-[var(--sg-border)] bg-white shadow-2xs">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--sg-border)] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-white">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[var(--sg-black)]">
                    Bangladesh & International Delivery Zones (Active / Inactive)
                  </h3>
                  <p className="text-[11px] text-[var(--sg-muted)]">Inactive zones are automatically hidden at checkout</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleTabSelect("zones")}
                className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-700 hover:bg-sky-100 cursor-pointer"
              >
                Manage Zones
              </button>
            </div>
            <div className="divide-y divide-[var(--sg-border)] max-h-80 overflow-y-auto">
              {(data.zones || []).map((z) => (
                <div key={z.id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <span className="font-bold text-[var(--sg-black)]">{z.name}</span>
                  <div className="flex items-center gap-4">
                    <span className="font-mono font-semibold text-[var(--sg-muted)] tabular-nums">
                      {z.rate_formatted}
                    </span>
                    <ToggleSwitch checked={z.status === 1} onChange={() => handleToggleZone(z.id)} label={`Toggle ${z.name}`} />
                  </div>
                </div>
              ))}
              {(data.zones || []).length === 0 && (
                <p className="py-10 text-center text-xs text-[var(--sg-muted)]">
                  No delivery zones configured yet. Click Manage Zones to add one.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Shipping Zones */}
      {activeTab === "zones" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-black text-[var(--sg-black)]">Shipping Zones ({data.zones?.length || 0})</h2>
            <p className="text-xs text-[var(--sg-muted)]">Create Bangladesh & international delivery zones and toggle availability.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/shipping/zones", { name: zoneName });
                setZoneName("");
                notify.success("Shipping zone created.");
                qc.invalidateQueries({ queryKey: ["admin-shipping"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="flex gap-2"
          >
            <Input
              required
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="Zone name (e.g. Dhaka Metro / Chattogram / International)"
            />
            <Button type="submit" size="sm">
              Add Zone
            </Button>
          </form>
          <div className="divide-y divide-[var(--sg-border)]">
            {(data.zones || []).map((z) => (
              <div key={z.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <div className="font-extrabold text-[var(--sg-black)]">{z.name}</div>
                  <div className="text-[11px] text-[var(--sg-muted)]">Default carrier rate: {z.rate_formatted}</div>
                </div>
                <div className="flex items-center gap-3">
                  <ToggleSwitch checked={z.status === 1} onChange={() => handleToggleZone(z.id)} label={`Toggle ${z.name}`} />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.delete(`/admin/shipping/zones/${z.id}`);
                      notify.success("Zone deleted.");
                      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
                    }}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Shipping Carriers */}
      {activeTab === "carriers" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-black text-[var(--sg-black)]">Shipping Carriers ({data.carriers?.length || 0})</h2>
            <p className="text-xs text-[var(--sg-muted)]">Manage courier carriers, transit SLA, free shipping flag, and active state.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/shipping/carriers", {
                  name: carrierName,
                  transit_time: transitTime,
                  free_shipping: carrierFree,
                });
                setCarrierName("");
                setCarrierFree(false);
                notify.success("Carrier created.");
                qc.invalidateQueries({ queryKey: ["admin-shipping"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="flex flex-wrap items-center gap-2.5"
          >
            <Input
              required
              value={carrierName}
              onChange={(e) => setCarrierName(e.target.value)}
              placeholder="Carrier Name (e.g. Pathao / Steadfast / DHL Express)"
              className="flex-1 min-w-[200px]"
            />
            <Input
              required
              value={transitTime}
              onChange={(e) => setTransitTime(e.target.value)}
              placeholder="1-3 Days"
              className="w-36"
            />
            <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--sg-border)] px-3 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={carrierFree}
                onChange={(e) => setCarrierFree(e.target.checked)}
                className="accent-[var(--sg-red)]"
              />
              <span>Free Shipping</span>
            </label>
            <Button type="submit" size="sm">
              Add Carrier
            </Button>
          </form>
          <div className="divide-y divide-[var(--sg-border)]">
            {(data.carriers || []).map((c) => (
              <div key={c.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <span className="font-extrabold text-[var(--sg-black)]">{c.name}</span>
                  <span className="ms-2 text-[var(--sg-muted)]">({c.transit_time})</span>
                  {c.free_shipping ? (
                    <span className="ms-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                      Free Shipping
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <ToggleSwitch
                    checked={c.status === 1}
                    label={`Toggle ${c.name}`}
                    onChange={async () => {
                      await apiClient.post(`/admin/shipping/carriers/${c.id}/toggle`);
                      notify.success("Carrier status updated.");
                      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
                    }}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.delete(`/admin/shipping/carriers/${c.id}`);
                      notify.success("Carrier deleted.");
                      qc.invalidateQueries({ queryKey: ["admin-shipping"] });
                    }}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Shipping Configuration */}
      {activeTab === "configuration" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4">
            <div className="text-xs font-bold text-sky-900">
              Active Shipping Calculation Method:{" "}
              <span className="font-black underline">{activeStrategyObj.title}</span>
            </div>
            <button
              type="button"
              onClick={() => handleTabSelect("strategy")}
              className="rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-700 cursor-pointer"
            >
              Change Method
            </button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Flat Rate Config */}
            <div
              className={`rounded-2xl border bg-white p-5 shadow-2xs space-y-3 ${
                data.shipping_type === "flat_rate" ? "border-2 border-sky-500" : "border-[var(--sg-border)]"
              }`}
            >
              <h3 className="text-sm font-black text-[var(--sg-black)]">Flat Rate Shipping Cost (BDT)</h3>
              <p className="text-xs text-[var(--sg-muted)]">
                Fixed shipping fee applied to every order when Flat Rate Shipping is active.
              </p>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={flatRateCost}
                  onChange={(e) => setFlatRateCost(e.target.value)}
                  placeholder="25.00"
                />
                <Button
                  size="sm"
                  onClick={() => handleSaveConfig({ flat_rate_shipping_cost: Number(flatRateCost || 0) })}
                >
                  Save
                </Button>
              </div>
            </div>

            {/* Seller Wise Admin Rate */}
            <div
              className={`rounded-2xl border bg-white p-5 shadow-2xs space-y-3 ${
                data.shipping_type === "seller_wise_shipping" ? "border-2 border-sky-500" : "border-[var(--sg-border)]"
              }`}
            >
              <h3 className="text-sm font-black text-[var(--sg-black)]">Seller Wise Admin Shipping Cost (BDT)</h3>
              <p className="text-xs text-[var(--sg-muted)]">
                Fixed rate for in-house (admin) products when Seller Wise Shipping is active.
              </p>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={adminSellerCost}
                  onChange={(e) => setAdminSellerCost(e.target.value)}
                  placeholder="25.00"
                />
                <Button
                  size="sm"
                  onClick={() => handleSaveConfig({ shipping_cost_admin: Number(adminSellerCost || 0) })}
                >
                  Save
                </Button>
              </div>
            </div>
          </div>

          {/* Location Hierarchy & State Toggle */}
          <div
            className={`rounded-2xl border bg-white p-6 shadow-2xs space-y-4 ${
              data.shipping_type === "area_wise_shipping" ? "border-2 border-sky-500" : "border-[var(--sg-border)]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sg-border)] pb-4">
              <div>
                <h3 className="text-sm font-black text-[var(--sg-black)]">
                  Area Coverage & Address Hierarchy (Country → State → City → Area)
                </h3>
                <p className="text-xs text-[var(--sg-muted)]">
                  Control whether customer address forms require selecting a State/Province before City.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-[var(--sg-black)]">Enable States / Regions</span>
                <ToggleSwitch
                  checked={data.has_state}
                  label="Enable States"
                  onChange={(next) => handleSaveConfig({ has_state: next })}
                />
              </div>
            </div>
            <ol className="list-decimal space-y-2 ps-5 text-xs leading-relaxed text-[var(--sg-muted)]">
              <li>
                Enable the countries you ship to under{" "}
                <button type="button" onClick={() => handleTabSelect("countries")} className="font-bold text-sky-700 underline cursor-pointer">
                  Shipping Countries
                </button>
                . If only Bangladesh is active, the country dropdown is automatically simplified at checkout.
              </li>
              <li>
                Toggle <strong>Enable States / Regions</strong> above to show or hide divisions/regions (Dhaka, Chattogram, Sylhet, etc.) in address forms.
              </li>
              <li>
                Configure regional delivery zones under{" "}
                <button type="button" onClick={() => handleTabSelect("zones")} className="font-bold text-sky-700 underline cursor-pointer">
                  Shipping Zones
                </button>{" "}
                and link carriers under{" "}
                <button type="button" onClick={() => handleTabSelect("carriers")} className="font-bold text-sky-700 underline cursor-pointer">
                  Shipping Carriers
                </button>
                .
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Tab 5: Select Shipping Method (5-Card Visual Selector) */}
      {activeTab === "strategy" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STRATEGY_CARDS.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedStrategy === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setSelectedStrategy(card.key)}
                  className={`flex flex-col items-start rounded-2xl border-2 bg-white p-5 text-start shadow-2xs transition cursor-pointer ${
                    isSelected
                      ? "border-[#009EF7] ring-2 ring-[#009EF7]/15"
                      : "border-[var(--sg-border)] hover:border-slate-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.accent}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    {isSelected && <CheckCircle2 className="h-5 w-5 text-[#009EF7]" />}
                  </div>
                  <h3 className="mt-4 text-sm font-black text-[var(--sg-black)]">{card.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--sg-muted)]">{card.description}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4">
            <div className="text-xs font-bold text-sky-900">
              Selected Strategy:{" "}
              <span className="font-black">
                {STRATEGY_CARDS.find((s) => s.key === selectedStrategy)?.title || selectedStrategy}
              </span>
            </div>
            <button
              type="button"
              disabled={savingStrategy}
              onClick={handleSaveStrategy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#009EF7] px-5 text-xs font-black uppercase tracking-wider text-white shadow-xs transition hover:bg-[#0086D1] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingStrategy ? "Saving..." : "Set Shipping Method"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 6: Shipping Countries */}
      {activeTab === "countries" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--sg-black)]">
                Shipping Countries ({activeCountriesCount} active of {data.countries?.length || 0})
              </h2>
              <p className="text-xs text-[var(--sg-muted)]">Bangladesh (BD) is default; enable additional countries for International shipping.</p>
            </div>
            <div className="relative w-64">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sg-muted)]" />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country or ISO code..."
                className="h-9 w-full rounded-xl border border-[var(--sg-border)] bg-[var(--sg-surface)] ps-8 pe-3 text-xs outline-none focus:border-[var(--sg-black)]"
              />
            </div>
          </div>

          <div className="max-h-[460px] divide-y divide-[var(--sg-border)] overflow-y-auto">
            {filteredCountries.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-700">
                    {c.code}
                  </span>
                  <span className="font-bold text-[var(--sg-black)]">{c.name}</span>
                  {c.code === "BD" && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                      Primary Market
                    </span>
                  )}
                </div>
                <ToggleSwitch
                  checked={c.status === 1}
                  label={`Toggle ${c.name}`}
                  onChange={async () => {
                    await apiClient.post(`/admin/shipping/countries/${c.id}/toggle`);
                    notify.success(`${c.name} status updated.`);
                    qc.invalidateQueries({ queryKey: ["admin-shipping"] });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 7: Warehouse Pickup Points */}
      {activeTab === "pickup" && (
        <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 shadow-2xs space-y-5">
          <div>
            <h2 className="text-sm font-black text-[var(--sg-black)]">
              Warehouse Pickup Points ({data.pickup_points?.length || 0})
            </h2>
            <p className="text-xs text-[var(--sg-muted)]">Allow workshops and local buyers to collect parts directly from your hubs.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.post("/admin/shipping/pickup-points", pickup);
                setPickup({ name: "", address: "", phone: "" });
                notify.success("Pickup point added.");
                qc.invalidateQueries({ queryKey: ["admin-shipping"] });
              } catch (err) {
                notify.error(getApiErrorMessage(err));
              }
            }}
            className="grid gap-2.5 sm:grid-cols-3"
          >
            <Input
              required
              value={pickup.name}
              onChange={(e) => setPickup({ ...pickup, name: e.target.value })}
              placeholder="Hub Name (e.g. Dhaka Central Pickup Hub)"
            />
            <Input
              required
              value={pickup.address}
              onChange={(e) => setPickup({ ...pickup, address: e.target.value })}
              placeholder="Full Address"
            />
            <div className="flex gap-2">
              <Input
                required
                value={pickup.phone}
                onChange={(e) => setPickup({ ...pickup, phone: e.target.value })}
                placeholder="+966 5X XXX XXXX"
              />
              <Button type="submit" size="sm">
                Add
              </Button>
            </div>
          </form>
          <div className="space-y-2.5">
            {(data.pickup_points || []).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-[var(--sg-border)] p-4 text-xs"
              >
                <div>
                  <div className="font-extrabold text-[var(--sg-black)]">{p.name}</div>
                  <div className="text-[var(--sg-muted)]">
                    {p.address} • {p.phone}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.delete(`/admin/shipping/pickup-points/${p.id}`);
                    notify.success("Pickup point deleted.");
                    qc.invalidateQueries({ queryKey: ["admin-shipping"] });
                  }}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {(data.pickup_points || []).length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--sg-muted)]">No warehouse pickup hubs configured yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminShippingPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} cols={4} />}>
      <AdminShippingContent />
    </Suspense>
  );
}
