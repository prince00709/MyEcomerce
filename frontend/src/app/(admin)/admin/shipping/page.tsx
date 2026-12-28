"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { pushShallowAdminHref } from "@/lib/admin-tab-navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Box,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Info,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Search,
  Settings2,
  Square,
  Store,
  Trash2,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminViewPrimitives";
import { AdminTabPanel } from "@/components/admin/ui/AdminTabPanel";
import { AdminShippingLocationsTab, type LocationSummaryPayload } from "@/components/admin/AdminShippingLocationsTab";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { ImagePickButton } from "@/components/media/ImagePickButton";
import { confirmAction, notifyError, notifySuccess } from "@/lib/alert";
import { TableSkeleton } from "@/components/skeletons";
import { Button, Input } from "@/components/ui/primitives";
import type { ApiResponse } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface ProviderData {
  key: "pathao" | "steadfast" | "redx" | "dhl" | "local_ksa" | string;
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

interface CarrierRangeRow {
  id?: number;
  billing_type?: "weight_based" | "price_based";
  delimiter1: number;
  delimiter2: number;
  prices: Record<string, number | string>;
}

interface CarrierItem {
  id: number;
  name: string;
  logo?: number | string | null;
  logo_url?: string | null;
  transit_time: string;
  free_shipping: number;
  status: number;
  billing_type?: "weight_based" | "price_based";
  ranges?: CarrierRangeRow[];
}

interface ZoneItem {
  id: number;
  name: string;
  status: number;
  rate: number;
  rate_formatted: string;
}

interface CountryItem {
  id: number;
  code: string;
  name: string;
  status: number;
}

interface PickupPointItem {
  id: number;
  name: string;
  address: string;
  phone: string;
  pick_up_status: number;
  cash_on_pickup_status: number;
}

interface CheckoutAddressFields {
  country: boolean;
  state: boolean;
  city: boolean;
  area: boolean;
  postal_code: boolean;
}

interface ShippingData {
  shipping_type: string;
  flat_rate_shipping_cost: string;
  shipping_cost_admin: string;
  has_state: boolean;
  checkout_address_fields?: CheckoutAddressFields;
  ksa_providers: ProviderData[];
  countries: CountryItem[];
  carriers: CarrierItem[];
  zones: ZoneItem[];
  pickup_points: PickupPointItem[];
}

type ShippingTab = "providers" | "configuration" | "zones" | "carriers" | "countries" | "locations" | "pickup";
const VALID_TABS: ShippingTab[] = ["providers", "configuration", "zones", "carriers", "countries", "locations", "pickup"];

const STRATEGY_CARDS = [
  {
    key: "flat_rate",
    get title() { return tr("Flat Rate Shipping"); },
    get bestFor() { return tr("Best for beginners & simple pricing"); },
    get description() { return tr("Charge one fixed delivery fee per order regardless of weight, items, or seller count."); },
    icon: DollarSign,
    color: "#059669",
    bg: "rgba(5, 150, 105, 0.08)",
    border: "rgba(5, 150, 105, 0.28)",
  },
  {
    key: "product_wise_shipping",
    get title() { return tr("Product Wise Shipping"); },
    get bestFor() { return tr("Best for mixed product sizes"); },
    get description() { return tr("Sums each individual product's shipping cost set in the catalog (respects Free Shipping products)."); },
    icon: Box,
    color: "#e11d48",
    bg: "rgba(225, 29, 72, 0.08)",
    border: "rgba(225, 29, 72, 0.28)",
  },
  {
    key: "area_wise_shipping",
    get title() { return tr("Area / City Wise Shipping"); },
    get bestFor() { return tr("Best for local city-based rates"); },
    get description() { return tr("Applies the fixed delivery fee configured for the customer's selected delivery city or area."); },
    icon: MapPin,
    color: "#0284c7",
    bg: "rgba(2, 132, 199, 0.08)",
    border: "rgba(2, 132, 199, 0.28)",
  },
  {
    key: "seller_wise_shipping",
    get title() { return tr("Seller Wise Shipping"); },
    get bestFor() { return tr("Best for multi-vendor marketplaces"); },
    get description() { return tr("Charges one fixed rate per seller in the cart (admin rate for in-house items, vendor rate for sellers)."); },
    icon: Store,
    color: "#d97706",
    bg: "rgba(217, 119, 6, 0.08)",
    border: "rgba(217, 119, 6, 0.28)",
  },
  {
    key: "carrier_wise_shipping",
    get title() { return tr("Carrier & Weight Wise Shipping"); },
    get bestFor() { return tr("Best for parcel weight slabs & couriers"); },
    get description() { return tr("Calculates shipping by active carrier, delivery zone, and product weight (kg) or order-price slabs."); },
    icon: Truck,
    color: "#7c3aed",
    bg: "rgba(124, 58, 237, 0.08)",
    border: "rgba(124, 58, 237, 0.28)",
  },
];

const PROVIDER_LOGO_MAP: Record<string, string> = {
  pathao: "/images/carriers/pathao.svg",
  steadfast: "/images/carriers/steadfast.svg",
  redx: "/images/carriers/redx.svg",
  dhl: "/images/carriers/dhl.svg",
  local_ksa: "/images/carriers/express.svg",
};

function resolveCarrierLogo(name: string, customUrl?: string | null): string | null {
  if (customUrl) return customUrl;
  const lower = (name || "").toLowerCase();
  if (lower.includes("pathao")) return "/images/carriers/pathao.svg";
  if (lower.includes("steadfast")) return "/images/carriers/steadfast.svg";
  if (lower.includes("redx")) return "/images/carriers/redx.svg";
  if (lower.includes("dhl")) return "/images/carriers/dhl.svg";
  if (lower.includes("express")) return "/images/carriers/express.svg";
  return null;
}

const PROVIDER_FIELD_META: Record<string, { label: string; placeholder: string; secret?: boolean }> = {
  PATHAO_CLIENT_ID: { get label() { return tr("Pathao Client ID"); }, get placeholder() { return tr("Pathao Merchant Client ID"); } },
  PATHAO_CLIENT_SECRET: { get label() { return tr("Pathao Client Secret"); }, get placeholder() { return tr("Pathao Client Secret"); }, secret: true },
  STEADFAST_API_KEY: { get label() { return tr("Steadfast API Key"); }, get placeholder() { return tr("Steadfast Courier API Key"); }, secret: true },
  STEADFAST_SECRET_KEY: { get label() { return tr("Steadfast Secret Key"); }, get placeholder() { return tr("Steadfast Secret Key"); }, secret: true },
  REDX_API_TOKEN: { get label() { return tr("RedX API Token"); }, get placeholder() { return tr("RedX Bearer Token"); }, secret: true },
  DHL_API_KEY: { get label() { return tr("DHL Express API Key"); }, get placeholder() { return tr("International DHL API Key"); }, secret: true },
  FEDEX_API_KEY: { get label() { return tr("FedEx API Key"); }, get placeholder() { return tr("International FedEx API Key"); }, secret: true },
  LOCAL_KSA_DELIVERY_LABEL: { get label() { return tr("Display Label"); }, get placeholder() { return tr("Standard Express Delivery"); } },
};

const TAB_HEADER_META: Record<ShippingTab, { title: string; subtitle: string; guidelines: Array<{ title: string; text: string }> }> = {
  providers: {
    get title() { return tr("Shipping Providers & Courier APIs"); },
    get subtitle() { return tr("Connect Bangladesh and international courier credentials, manage sandbox testing, and toggle active providers."); },
    guidelines: [
      { get title() { return tr("Sandbox First"); }, get text() { return tr("Keep Sandbox ON while testing booking APIs so live courier pickups are not triggered."); } },
      { get title() { return tr("API Security"); }, get text() { return tr("Client secrets and bearer tokens are masked by default and saved securely on the server."); } },
      { get title() { return tr("Active Providers"); }, get text() { return tr("Only enabled providers appear as delivery options during storefront checkout."); } },
      { get title() { return tr("Zone Sync"); }, get text() { return tr("Pair active courier providers with enabled delivery zones for smooth order routing."); } },
    ],
  },
  configuration: {
    get title() { return tr("Shipping Method & Configuration"); },
    get subtitle() { return tr("Pick one active shipping rule and configure its exact rates in two simple steps — checkout strictly follows your active selection."); },
    guidelines: [
      { get title() { return tr("One Active Rule"); }, get text() { return tr("Checkout strictly enforces whichever shipping method is currently marked Active in Step 1."); } },
      { get title() { return tr("Quick Novice Setup"); }, get text() { return tr("New stores can start with Flat Rate Shipping in seconds, then upgrade to Weight-Based Carriers later."); } },
      { get title() { return tr("Weight-Based Precision"); }, get text() { return tr("Select Carrier & Weight Wise Shipping and define kg slabs inside the Shipping Carriers tab."); } },
      { get title() { return tr("Address Hierarchy"); }, get text() { return tr("Enable States / Regions when shipping across divisions or provinces; disable for city-only flows."); } },
    ],
  },
  zones: {
    get title() { return tr("Shipping Zones"); },
    get subtitle() { return tr("Organize domestic and international delivery regions used for carrier pricing slabs and checkout zone selection."); },
    guidelines: [
      { get title() { return tr("Clear Region Names"); }, get text() { return tr("Use customer-friendly labels such as Dhaka Metro, Outside Dhaka, or International."); } },
      { get title() { return tr("Carrier Rate Matrix"); }, get text() { return tr("Every active zone automatically appears as a price column inside Shipping Carriers."); } },
      { get title() { return tr("Instant Visibility"); }, get text() { return tr("Toggling a zone inactive immediately hides it from customer checkout without deleting history."); } },
      { get title() { return tr("Safe Editing"); }, get text() { return tr("Renaming a zone preserves all existing carrier weight-range prices linked to that zone."); } },
    ],
  },
  carriers: {
    get title() { return tr("Shipping Carriers & Weight Rules"); },
    get subtitle() { return tr("Configure courier transit times, free-shipping flags, and product weight-based (kg) or price-based delivery slabs per zone."); },
    guidelines: [
      { get title() { return tr("Weight Slabs (kg)"); }, get text() { return tr("Define non-overlapping kg slabs (e.g. 0–1 kg, 1–5 kg, 5–20 kg) so cart weight matches accurately."); } },
      { get title() { return tr("Product Weights"); }, get text() { return tr("Ensure products have accurate weight (kg) set in Catalog so weight-based totals calculate precisely."); } },
      { get title() { return tr("Free Shipping Override"); }, get text() { return tr("Enabling Free Shipping on a carrier sets checkout delivery cost to 0 regardless of weight slabs."); } },
      { get title() { return tr("Activate Carrier Strategy"); }, get text() { return tr("Remember to select Carrier & Weight Wise Shipping in Method & Configuration to enforce these slabs."); } },
    ],
  },
  countries: {
    get title() { return tr("Shipping Countries"); },
    get subtitle() { return tr("Control which countries are available at checkout, add or edit ISO country entries, and activate or deactivate in bulk."); },
    guidelines: [
      { get title() { return tr("Bulk Controls"); }, get text() { return tr("Use Select All / Deselect All with Activate or Deactivate Selected to update regions in one click."); } },
      { get title() { return tr("ISO Alpha-2 Codes"); }, get text() { return tr("Use standard 2-letter ISO codes (e.g. BD, US, GB, AE) for courier and address compatibility."); } },
      { get title() { return tr("Simplified Checkout"); }, get text() { return tr("When only one country is active, checkout automatically defaults to that market."); } },
      { get title() { return tr("Search & Filter"); }, get text() { return tr("Filter by All, Active, or Inactive before using Select All to bulk-toggle only matching rows."); } },
    ],
  },
  locations: {
    get title() { return tr("Locations & Area Delivery Rates"); },
    get subtitle() { return tr("Manage Divisions/States, Districts/Cities, and Areas with per-location delivery fees for every activated country."); },
    guidelines: [
      { get title() { return tr("Activated Countries Only"); }, get text() { return tr("Only countries enabled in Shipping Countries appear here to keep location management clean."); } },
      { get title() { return tr("Area → City Priority"); }, get text() { return tr("Under Area / City Wise Shipping, checkout uses the selected Area fee first, falling back to City fee."); } },
      { get title() { return tr("Bulk Delivery Fees"); }, get text() { return tr("Select multiple cities or areas on any page and apply one delivery fee (৳) in a single click."); } },
      { get title() { return tr("Starter Areas"); }, get text() { return tr("Use Seed Starter Areas to populate popular Dhaka, Chattogram, Sylhet, Khulna & Rajshahi zones instantly."); } },
    ],
  },
  pickup: {
    get title() { return tr("Warehouse Pickup Points"); },
    get subtitle() { return tr("Manage store and warehouse self-pickup hubs, edit hub contact details, and toggle hub availability or cash-on-pickup."); },
    guidelines: [
      { get title() { return tr("Zero Delivery Fee"); }, get text() { return tr("Orders placed for an active Pickup Point automatically charge 0 shipping at checkout."); } },
      { get title() { return tr("Instant On / Off"); }, get text() { return tr("Pause any hub temporarily with its status switch without deleting its address or phone."); } },
      { get title() { return tr("Cash on Pickup"); }, get text() { return tr("Control whether walk-in customers can pay on collection for each individual pickup hub."); } },
      { get title() { return tr("Accurate Directions"); }, get text() { return tr("Include landmark details and a working phone number so buyers can locate the hub easily."); } },
    ],
  },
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
      aria-label={label || tr("Toggle")}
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

function KpiCard({
  label,
  value,
  hint,
  tone,
  bg,
  border,
}: {
  label: string;
  value: string | number;
  hint: string;
  tone: string;
  bg: string;
  border: string;
}) {
  return (
    <div
      className="admin-card admin-follow relative overflow-hidden rounded-2xl border px-4 py-3.5 shadow-[var(--admin-shadow)]"
      style={{
        background: `linear-gradient(145deg, ${bg} 0%, var(--admin-card) 72%)`,
        borderColor: border,
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -top-6 -end-6 h-20 w-20 rounded-full opacity-20 blur-2xl"
        style={{ background: tone }}
      />
      <div className="relative flex items-start gap-3">
        <span aria-hidden className="mt-0.5 h-10 w-1 shrink-0 rounded-full" style={{ background: tone }} />
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: tone }}>
            {label}
          </div>
          <div className="mt-1 truncate text-2xl font-black text-[var(--admin-ink)]">{value}</div>
          <div className="mt-0.5 truncate text-xs text-[var(--admin-muted)]">{hint}</div>
        </div>
      </div>
    </div>
  );
}

function ProviderCard({
  provider,
  onToggle,
  onSave,
}: {
  provider: ProviderData;
  onToggle: (provider: ProviderData, active: boolean) => Promise<void>;
  onSave: (provider: ProviderData, credentials: Record<string, string>, sandbox?: boolean) => Promise<void>;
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
      await onToggle(provider, next);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(provider, creds, provider.supports_sandbox ? sandbox : undefined);
    } finally {
      setSaving(false);
    }
  };

  const tintColor = provider.color || "#0284c7";

  return (
    <div
      className="admin-card admin-follow flex flex-col overflow-hidden rounded-2xl border bg-[var(--admin-card)] shadow-[var(--admin-shadow)]"
      style={{ borderColor: `${tintColor}33` }}
    >
      <div
        className="flex items-start justify-between gap-3 border-b px-5 py-4"
        style={{
          borderColor: `${tintColor}22`,
          background: `linear-gradient(135deg, ${tintColor}18 0%, ${tintColor}05 65%, transparent 100%)`,
        }}
      >
        <div className="flex items-start gap-3">
          {PROVIDER_LOGO_MAP[provider.key] ? (
            <img
              src={PROVIDER_LOGO_MAP[provider.key]}
              alt={provider.name}
              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-xs"
            />
          ) : (
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white shadow-xs"
              style={{ backgroundColor: tintColor }}
            >
              {provider.abbr}
            </div>
          )}
          <div>
            <h3 className="text-sm font-black text-[var(--admin-ink)]">{provider.name}</h3>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {provider.badges.map((b) => (
                <span
                  key={b}
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: `${tintColor}18`, color: tintColor }}
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        </div>
        <ToggleSwitch
          checked={provider.active}
          disabled={toggling}
          onChange={handleToggle}
          label={tr("Toggle {name}", { name: provider.name })}
        />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between gap-4 p-5 pt-5">
        <div className="space-y-3.5">
          <p className="text-xs leading-relaxed text-[var(--admin-muted)]">{provider.description}</p>
          {Object.keys(provider.credentials || {}).map((fieldKey) => {
            const meta = PROVIDER_FIELD_META[fieldKey] || { label: fieldKey, placeholder: fieldKey };
            const isSecret = Boolean(meta.secret);
            const shown = Boolean(shownSecrets[fieldKey]);
            return (
              <div key={fieldKey} className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--admin-ink)]">{meta.label}</label>
                <div className="relative">
                  <input
                    type={isSecret && !shown ? "password" : "text"}
                    value={creds[fieldKey] || ""}
                    onChange={(e) => setCreds((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                    placeholder={meta.placeholder}
                    className="h-10 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/70 px-3 pe-10 text-xs font-medium text-[var(--admin-ink)] outline-none transition focus:border-[var(--admin-ink)]"
                  />
                  {isSecret && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShownSecrets((prev) => ({ ...prev, [fieldKey]: !prev[fieldKey] }))}
                      className="absolute end-1.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--admin-muted)] hover:bg-[var(--admin-bg)] hover:text-[var(--admin-ink)] cursor-pointer"
                      aria-label={shown ? tr("Hide value") : tr("Show value")}
                    >
                      {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {provider.supports_sandbox && (
            <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/60 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Sandbox / Test Mode")}</div>
                <div className="text-[11px] text-[var(--admin-muted)]">{tr("Use test endpoint before live parcel booking")}</div>
              </div>
              <ToggleSwitch checked={sandbox} onChange={setSandbox} label={tr("{name} Sandbox", { name: provider.name })} />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: tintColor }}
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? tr("Saving...") : tr("Save {abbr} Credentials", { abbr: provider.abbr })}</span>
        </button>
      </form>
    </div>
  );
}

function AdminShippingContent() {
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Alias legacy ?tab=strategy -> merged "configuration" tab
  const rawParam = searchParams.get("tab") || "providers";
  const normalizedTab = rawParam === "strategy" ? "configuration" : rawParam;
  const activeTab: ShippingTab = VALID_TABS.includes(normalizedTab as ShippingTab)
    ? (normalizedTab as ShippingTab)
    : "providers";

  // Method & Configuration state
  const [selectedStrategy, setSelectedStrategy] = useState("product_wise_shipping");
  const [flatRateCost, setFlatRateCost] = useState("0");
  const [adminSellerCost, setAdminSellerCost] = useState("0");
  const [hasState, setHasState] = useState(true);
  const [fieldCountry, setFieldCountry] = useState(true);
  const [fieldCity, setFieldCity] = useState(true);
  const [fieldArea, setFieldArea] = useState(false);
  const [fieldPostalCode, setFieldPostalCode] = useState(true);
  const [savingMethodConfig, setSavingMethodConfig] = useState(false);
  const [savingAddressFields, setSavingAddressFields] = useState(false);

  // Zones state
  const [zoneName, setZoneName] = useState("");
  const [editingZone, setEditingZone] = useState<ZoneItem | null>(null);
  const [editZoneName, setEditZoneName] = useState("");
  const [editZoneActive, setEditZoneActive] = useState(true);

  // Carriers modal state (Add / Edit with logo & weight/price slabs)
  const [carrierModalOpen, setCarrierModalOpen] = useState(false);
  const [editingCarrierId, setEditingCarrierId] = useState<number | null>(null);
  const [carrierForm, setCarrierForm] = useState<{
    name: string;
    logo: number | string | null;
    logo_url: string | null;
    transit_time: string;
    free_shipping: boolean;
    billing_type: "weight_based" | "price_based";
    ranges: CarrierRangeRow[];
  }>({
    name: "",
    logo: null,
    logo_url: null,
    transit_time: "1-3 Days",
    free_shipping: false,
    billing_type: "weight_based",
    ranges: [{ delimiter1: 0, delimiter2: 1, prices: {} }],
  });
  const [savingCarrier, setSavingCarrier] = useState(false);

  // Mouse wheel → horizontal scroll for the wide weight/zone pricing matrix
  const slabScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = slabScrollRef.current;
    if (!el || !carrierModalOpen || carrierForm.free_shipping) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta === 0) return;
      const max = el.scrollWidth - el.clientWidth;
      const canScroll = delta > 0 ? el.scrollLeft < max - 1 : el.scrollLeft > 1;
      if (!canScroll) return;
      e.preventDefault();
      el.scrollLeft += delta;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [carrierModalOpen, carrierForm.free_shipping]);

  // Countries state
  const [countrySearch, setCountrySearch] = useState("");
  const [countryFilter, setCountryFilter] = useState<"all" | "active" | "inactive">("all");
  const [countryPage, setCountryPage] = useState(1);
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [selectedCountryIds, setSelectedCountryIds] = useState<number[]>([]);
  const [bulkCountryBusy, setBulkCountryBusy] = useState(false);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [editingCountry, setEditingCountry] = useState<CountryItem | null>(null);
  const [countryForm, setCountryForm] = useState({ name: "", code: "", status: true });

  // Pickup Points state
  const [pickupModalOpen, setPickupModalOpen] = useState(false);
  const [editingPickup, setEditingPickup] = useState<PickupPointItem | null>(null);
  const [pickupForm, setPickupForm] = useState({
    name: "",
    address: "",
    phone: "",
    pick_up_status: true,
    cash_on_pickup_status: true,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["admin-shipping"],
    queryFn: async () => (await apiClient.get<ApiResponse<ShippingData>>("/admin/shipping")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const { data: locationsSummary } = useQuery({
    queryKey: ["admin-shipping-locations-summary"],
    enabled: activeTab === "locations",
    queryFn: async () =>
      (await apiClient.get<ApiResponse<LocationSummaryPayload>>("/admin/shipping/locations/summary")).data.data,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (data) {
      setSelectedStrategy(data.shipping_type || "product_wise_shipping");
      setFlatRateCost(data.flat_rate_shipping_cost || "0");
      setAdminSellerCost(data.shipping_cost_admin || "0");
      const cf = data.checkout_address_fields;
      setFieldCountry(cf ? Boolean(cf.country) : true);
      setHasState(cf ? Boolean(cf.state) : Boolean(data.has_state));
      setFieldCity(cf ? Boolean(cf.city) : true);
      setFieldArea(cf ? Boolean(cf.area) : false);
      setFieldPostalCode(cf ? Boolean(cf.postal_code) : true);
    }
  }, [data]);

  const handleTabSelect = (tab: ShippingTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    const nextHref = `/admin/shipping?${params.toString()}`;
    if (!pushShallowAdminHref(nextHref)) {
      router.replace(nextHref, { scroll: false });
    }
  };

  const refreshShipping = () => qc.invalidateQueries({ queryKey: ["admin-shipping"] });

  // --- Providers handlers (all Swal-confirmed) ---
  const handleToggleProvider = async (provider: ProviderData, nextActive: boolean) => {
    const ok = await confirmAction({
      title: `${nextActive ? "Enable" : "Disable"} ${provider.name}?`,
      text: nextActive
        ? tr("This courier provider will become available in your active shipping workflow.")
        : tr("Customers will no longer see this courier option at checkout."),
      confirmButtonText: nextActive ? tr("Enable") : tr("Disable"),
      danger: !nextActive,
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/shipping/provider-toggle", { provider: provider.key, active: nextActive });
      await notifySuccess(`${provider.name} ${nextActive ? "enabled" : "disabled"}.`);
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleSaveProvider = async (
    provider: ProviderData,
    credentials: Record<string, string>,
    sandbox?: boolean,
  ) => {
    const ok = await confirmAction({
      title: tr("Save {name} credentials?", { name: provider.name }),
      text: tr("Updated API keys and mode settings will apply immediately."),
      confirmButtonText: tr("Save Credentials"),
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/shipping/provider-credentials", {
        provider: provider.key,
        credentials,
        sandbox,
      });
      await notifySuccess(tr("{name} credentials saved.", { name: provider.name }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Merged Method & Configuration handler ---
  const handleSaveMethodAndConfig = async () => {
    const strategyMeta = STRATEGY_CARDS.find((s) => s.key === selectedStrategy);
    const ok = await confirmAction({
      title: tr("Apply \"{selectedStrategy}\"?", { selectedStrategy: strategyMeta?.title || selectedStrategy }),
      text: tr("Checkout will strictly calculate shipping using this rule and the saved configuration values."),
      confirmButtonText: tr("Save & Activate"),
    });
    if (!ok) return;
    setSavingMethodConfig(true);
    try {
      await apiClient.post("/admin/shipping/strategy", { shipping_type: selectedStrategy });
      await apiClient.post("/admin/shipping/config", {
        flat_rate_shipping_cost: Number(flatRateCost || 0),
        shipping_cost_admin: Number(adminSellerCost || 0),
        has_state: hasState,
        checkout_field_country: fieldCountry,
        checkout_field_state: hasState,
        checkout_field_city: fieldCity,
        checkout_field_area: fieldArea,
        checkout_field_postal_code: fieldPostalCode,
      });
      await notifySuccess(tr("Shipping method set to {selectedStrategy} and configuration saved.", { selectedStrategy: strategyMeta?.title || selectedStrategy }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingMethodConfig(false);
    }
  };

  const applyAddressFieldPreset = (preset: "address_only" | "division_only" | "division_district" | "full") => {
    if (preset === "address_only") {
      setFieldCountry(false);
      setHasState(false);
      setFieldCity(false);
      setFieldArea(false);
      setFieldPostalCode(false);
    } else if (preset === "division_only") {
      setFieldCountry(false);
      setHasState(true);
      setFieldCity(false);
      setFieldArea(false);
      setFieldPostalCode(false);
    } else if (preset === "division_district") {
      setFieldCountry(true);
      setHasState(true);
      setFieldCity(true);
      setFieldArea(false);
      setFieldPostalCode(false);
    } else {
      setFieldCountry(true);
      setHasState(true);
      setFieldCity(true);
      setFieldArea(true);
      setFieldPostalCode(true);
    }
  };

  const handleSaveAddressFieldsOnly = async () => {
    const enabledNames = [
      fieldCountry ? "Country" : null,
      hasState ? "Division/State" : null,
      fieldCity ? "District/City" : null,
      fieldArea ? "Area" : null,
      fieldPostalCode ? "Postal Code" : null,
      "Street Address",
    ].filter(Boolean);
    const ok = await confirmAction({
      title: tr("Save Checkout Address Form Fields?"),
      text: tr("Customers will see: {enabledNames}.", { enabledNames: enabledNames.join(" → ") }),
      confirmButtonText: tr("Save Fields"),
    });
    if (!ok) return;
    setSavingAddressFields(true);
    try {
      await apiClient.post("/admin/shipping/config", {
        has_state: hasState,
        checkout_field_country: fieldCountry,
        checkout_field_state: hasState,
        checkout_field_city: fieldCity,
        checkout_field_area: fieldArea,
        checkout_field_postal_code: fieldPostalCode,
      });
      await notifySuccess(tr("Checkout address form fields updated."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingAddressFields(false);
    }
  };

  // --- Zones handlers ---
  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = zoneName.trim();
    if (!clean) return;
    const ok = await confirmAction({
      title: tr("Create zone \"{clean}\"?", { clean: clean }),
      text: tr("This delivery zone will be active and available in carrier pricing matrices."),
      confirmButtonText: tr("Create Zone"),
    });
    if (!ok) return;
    try {
      await apiClient.post("/admin/shipping/zones", { name: clean });
      setZoneName("");
      await notifySuccess(tr("Shipping zone created."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const openEditZone = (z: ZoneItem) => {
    setEditingZone(z);
    setEditZoneName(z.name);
    setEditZoneActive(z.status === 1);
  };

  const handleUpdateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingZone || !editZoneName.trim()) return;
    const ok = await confirmAction({
      title: tr("Update zone \"{name}\"?", { name: editingZone.name }),
      text: tr("Save changes as \"{editZoneName}\" ({Inactive}).", { editZoneName: editZoneName.trim(), Inactive: editZoneActive ? "Active" : "Inactive" }),
      confirmButtonText: tr("Save Changes"),
    });
    if (!ok) return;
    try {
      await apiClient.put(`/admin/shipping/zones/${editingZone.id}`, {
        name: editZoneName.trim(),
        status: editZoneActive,
      });
      setEditingZone(null);
      await notifySuccess(tr("Shipping zone updated."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleZone = async (z: ZoneItem) => {
    const next = z.status !== 1;
    const ok = await confirmAction({
      title: `${next ? "Activate" : "Deactivate"} "${z.name}"?`,
      text: next ? tr("Customers will be able to select this zone at checkout.") : tr("This zone will be hidden at checkout."),
      confirmButtonText: next ? tr("Activate") : tr("Deactivate"),
      danger: !next,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/shipping/zones/${z.id}/toggle`);
      await notifySuccess(tr("Zone \"{name}\" {deactivated}.", { name: z.name, deactivated: next ? "activated" : "deactivated" }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeleteZone = async (z: ZoneItem) => {
    const ok = await confirmAction({
      title: tr("Delete zone \"{name}\"?", { name: z.name }),
      text: tr("This delivery zone will be permanently removed."),
      confirmButtonText: tr("Delete Zone"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/shipping/zones/${z.id}`);
      await notifySuccess(tr("Shipping zone deleted."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Carriers handlers (with Weight/Price Slab Matrix) ---
  const buildDefaultRanges = (zones: ZoneItem[]): CarrierRangeRow[] => {
    const makePrices = (base: number) => {
      const p: Record<string, number> = {};
      zones.forEach((z) => {
        p[String(z.id)] = base;
      });
      return p;
    };
    return [
      { delimiter1: 0, delimiter2: 1, prices: makePrices(60) },
      { delimiter1: 1.01, delimiter2: 5, prices: makePrices(120) },
    ];
  };

  const openAddCarrier = () => {
    setEditingCarrierId(null);
    setCarrierForm({
      name: "",
      logo: null,
      logo_url: null,
      transit_time: "1-3 Days",
      free_shipping: false,
      billing_type: "weight_based",
      ranges: buildDefaultRanges(data?.zones || []),
    });
    setCarrierModalOpen(true);
  };

  const openEditCarrier = (c: CarrierItem) => {
    const zones = data?.zones || [];
    const existingRanges: CarrierRangeRow[] =
      c.ranges && c.ranges.length > 0
        ? c.ranges.map((r) => {
            const prices: Record<string, number | string> = {};
            zones.forEach((z) => {
              prices[String(z.id)] = r.prices?.[String(z.id)] ?? 0;
            });
            return {
              delimiter1: Number(r.delimiter1 ?? 0),
              delimiter2: Number(r.delimiter2 ?? 0),
              prices,
            };
          })
        : buildDefaultRanges(zones);

    setEditingCarrierId(c.id);
    setCarrierForm({
      name: c.name,
      logo: c.logo ?? null,
      logo_url: c.logo_url ?? null,
      transit_time: c.transit_time || "1-3 Days",
      free_shipping: c.free_shipping === 1,
      billing_type: c.billing_type === "price_based" ? "price_based" : "weight_based",
      ranges: existingRanges,
    });
    setCarrierModalOpen(true);
  };

  const addRangeRow = () => {
    setCarrierForm((prev) => {
      const last = prev.ranges[prev.ranges.length - 1];
      const nextMin = last ? Number((Number(last.delimiter2 || 0) + 0.01).toFixed(2)) : 0;
      const nextMax = Number((nextMin + 5).toFixed(2));
      const prices: Record<string, number> = {};
      (data?.zones || []).forEach((z) => {
        prices[String(z.id)] = Number(last?.prices?.[String(z.id)] || 0);
      });
      return {
        ...prev,
        ranges: [...prev.ranges, { delimiter1: nextMin, delimiter2: nextMax, prices }],
      };
    });
  };

  const removeRangeRow = (idx: number) => {
    setCarrierForm((prev) => ({
      ...prev,
      ranges: prev.ranges.length > 1 ? prev.ranges.filter((_, i) => i !== idx) : prev.ranges,
    }));
  };

  const handleSaveCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carrierForm.name.trim()) return;
    if (!carrierForm.free_shipping) {
      const invalidRange = carrierForm.ranges.find(
        (r) => Number(r.delimiter2) <= Number(r.delimiter1) || Number(r.delimiter1) < 0
      );
      if (invalidRange) {
        await notifyError(
          tr("Each pricing slab must have a Max value strictly greater than its Min value.")
        );
        return;
      }
    }
    const isEdit = editingCarrierId !== null;
    const ok = await confirmAction({
      title: isEdit ? tr("Update carrier \"{name}\"?", { name: carrierForm.name.trim() }) : tr("Create carrier \"{name}\"?", { name: carrierForm.name.trim() }),
      text: carrierForm.free_shipping
        ? tr("This carrier will offer Free Shipping across all zones.")
        : tr("Save {ranges} {price} pricing slab(s).", { ranges: carrierForm.ranges.length, price: carrierForm.billing_type === "weight_based" ? "weight (kg)" : "order price" }),
      confirmButtonText: isEdit ? tr("Save Carrier") : tr("Create Carrier"),
    });
    if (!ok) return;

    setSavingCarrier(true);
    try {
      const payload = {
        name: carrierForm.name.trim(),
        logo: carrierForm.logo,
        transit_time: carrierForm.transit_time.trim() || "1-3 Days",
        free_shipping: carrierForm.free_shipping,
        billing_type: carrierForm.billing_type,
        ranges: carrierForm.free_shipping
          ? []
          : carrierForm.ranges.map((r) => ({
              delimiter1: Number(r.delimiter1 || 0),
              delimiter2: Number(r.delimiter2 || 0),
              prices: Object.fromEntries(
                Object.entries(r.prices || {}).map(([k, v]) => [k, Number(v || 0)])
              ),
            })),
      };
      if (isEdit) {
        await apiClient.put(`/admin/shipping/carriers/${editingCarrierId}`, payload);
        await notifySuccess(tr("Carrier and pricing slabs updated."));
      } else {
        await apiClient.post("/admin/shipping/carriers", payload);
        await notifySuccess(tr("Carrier created with pricing slabs."));
      }
      setCarrierModalOpen(false);
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setSavingCarrier(false);
    }
  };

  const handleToggleCarrier = async (c: CarrierItem) => {
    const next = c.status !== 1;
    const ok = await confirmAction({
      title: `${next ? "Activate" : "Deactivate"} "${c.name}"?`,
      text: next ? tr("This carrier will be selectable during checkout.") : tr("This carrier will be hidden from checkout."),
      confirmButtonText: next ? tr("Activate") : tr("Deactivate"),
      danger: !next,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/shipping/carriers/${c.id}/toggle`);
      await notifySuccess(tr("Carrier \"{name}\" {deactivated}.", { name: c.name, deactivated: next ? "activated" : "deactivated" }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeleteCarrier = async (c: CarrierItem) => {
    const ok = await confirmAction({
      title: tr("Delete carrier \"{name}\"?", { name: c.name }),
      text: tr("This will permanently delete the carrier and all its weight/price slabs."),
      confirmButtonText: tr("Delete Carrier"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/shipping/carriers/${c.id}`);
      await notifySuccess(tr("Carrier deleted."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Countries handlers ---
  const filteredCountries = useMemo(() => {
    const list = data?.countries || [];
    const q = countrySearch.trim().toLowerCase();
    return list.filter((c) => {
      if (countryFilter === "active" && c.status !== 1) return false;
      if (countryFilter === "inactive" && c.status === 1) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
    });
  }, [data?.countries, countrySearch, countryFilter]);

  useEffect(() => {
    setCountryPage(1);
  }, [countrySearch, countryFilter]);

  const COUNTRIES_PER_PAGE = 30;
  const totalCountryPages = Math.max(1, Math.ceil(filteredCountries.length / COUNTRIES_PER_PAGE));
  const visibleCountries = useMemo(() => {
    if (showAllCountries) return filteredCountries;
    const start = (countryPage - 1) * COUNTRIES_PER_PAGE;
    return filteredCountries.slice(start, start + COUNTRIES_PER_PAGE);
  }, [filteredCountries, countryPage, showAllCountries]);

  const allFilteredSelected =
    filteredCountries.length > 0 && filteredCountries.every((c) => selectedCountryIds.includes(c.id));

  const toggleSelectCountry = (id: number) => {
    setSelectedCountryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFilteredCountries = () => {
    const ids = filteredCountries.map((c) => c.id);
    setSelectedCountryIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const deselectAllCountries = () => {
    setSelectedCountryIds([]);
  };

  const handleBulkCountries = async (activate: boolean) => {
    if (selectedCountryIds.length === 0) return;
    const ok = await confirmAction({
      title: tr("{Deactivate} {selectedCountryIds} countries?", { Deactivate: activate ? "Activate" : "Deactivate", selectedCountryIds: selectedCountryIds.length }),
      text: activate
        ? tr("All selected countries will be enabled for shipping at checkout.")
        : tr("All selected countries will be disabled for shipping."),
      confirmButtonText: activate ? tr("Activate Selected") : tr("Deactivate Selected"),
      danger: !activate,
    });
    if (!ok) return;
    setBulkCountryBusy(true);
    try {
      await apiClient.post("/admin/shipping/countries/bulk-status", {
        ids: selectedCountryIds,
        status: activate,
      });
      setSelectedCountryIds([]);
      await notifySuccess(tr("{selectedCountryIds} countries {deactivated}.", { selectedCountryIds: selectedCountryIds.length, deactivated: activate ? "activated" : "deactivated" }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    } finally {
      setBulkCountryBusy(false);
    }
  };

  const openAddCountry = () => {
    setEditingCountry(null);
    setCountryForm({ name: "", code: "", status: true });
    setCountryModalOpen(true);
  };

  const openEditCountry = (c: CountryItem) => {
    setEditingCountry(c);
    setCountryForm({ name: c.name, code: c.code, status: c.status === 1 });
    setCountryModalOpen(true);
  };

  const handleSaveCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!countryForm.name.trim() || !countryForm.code.trim()) return;
    const isEdit = Boolean(editingCountry);
    const ok = await confirmAction({
      title: isEdit ? tr("Update \"{name}\"?", { name: editingCountry?.name }) : tr("Add country \"{name}\"?", { name: countryForm.name.trim() }),
      text: tr("ISO Code: {code} • Status: {Inactive}.", { code: countryForm.code.trim().toUpperCase(), Inactive: countryForm.status ? "Active" : "Inactive" }),
      confirmButtonText: isEdit ? tr("Save Country") : tr("Add Country"),
    });
    if (!ok) return;
    try {
      const payload = {
        name: countryForm.name.trim(),
        code: countryForm.code.trim().toUpperCase(),
        status: countryForm.status,
      };
      if (editingCountry) {
        await apiClient.put(`/admin/shipping/countries/${editingCountry.id}`, payload);
        await notifySuccess(tr("Country updated."));
      } else {
        await apiClient.post("/admin/shipping/countries", payload);
        await notifySuccess(tr("Country added."));
      }
      setCountryModalOpen(false);
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleToggleCountry = async (c: CountryItem) => {
    const next = c.status !== 1;
    const ok = await confirmAction({
      title: `${next ? "Activate" : "Deactivate"} ${c.name} (${c.code})?`,
      text: next ? tr("Customers in this country can select it at checkout.") : tr("This country will be hidden from checkout."),
      confirmButtonText: next ? tr("Activate") : tr("Deactivate"),
      danger: !next,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/shipping/countries/${c.id}/toggle`);
      await notifySuccess(`${c.name} ${next ? "activated" : "deactivated"}.`);
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  // --- Pickup Points handlers ---
  const openAddPickup = () => {
    setEditingPickup(null);
    setPickupForm({ name: "", address: "", phone: "", pick_up_status: true, cash_on_pickup_status: true });
    setPickupModalOpen(true);
  };

  const openEditPickup = (p: PickupPointItem) => {
    setEditingPickup(p);
    setPickupForm({
      name: p.name,
      address: p.address,
      phone: p.phone,
      pick_up_status: p.pick_up_status === 1,
      cash_on_pickup_status: p.cash_on_pickup_status === 1,
    });
    setPickupModalOpen(true);
  };

  const handleSavePickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupForm.name.trim() || !pickupForm.address.trim() || !pickupForm.phone.trim()) return;
    const isEdit = Boolean(editingPickup);
    const ok = await confirmAction({
      title: isEdit ? tr("Update \"{name}\"?", { name: editingPickup?.name }) : tr("Add pickup hub \"{name}\"?", { name: pickupForm.name.trim() }),
      text: `${pickupForm.address.trim()} • ${pickupForm.pick_up_status ? "Active" : "Inactive"}.`,
      confirmButtonText: isEdit ? tr("Save Hub") : tr("Add Hub"),
    });
    if (!ok) return;
    try {
      if (editingPickup) {
        await apiClient.put(`/admin/shipping/pickup-points/${editingPickup.id}`, pickupForm);
        await notifySuccess(tr("Pickup point updated."));
      } else {
        await apiClient.post("/admin/shipping/pickup-points", pickupForm);
        await notifySuccess(tr("Pickup point created."));
      }
      setPickupModalOpen(false);
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleTogglePickup = async (p: PickupPointItem) => {
    const next = p.pick_up_status !== 1;
    const ok = await confirmAction({
      title: `${next ? "Enable" : "Disable"} "${p.name}"?`,
      text: next ? tr("Customers will be able to select this hub for self-pickup.") : tr("This hub will be hidden at checkout."),
      confirmButtonText: next ? tr("Enable Hub") : tr("Disable Hub"),
      danger: !next,
    });
    if (!ok) return;
    try {
      await apiClient.post(`/admin/shipping/pickup-points/${p.id}/toggle`);
      await notifySuccess(tr("Pickup hub \"{name}\" {disabled}.", { name: p.name, disabled: next ? "enabled" : "disabled" }));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  const handleDeletePickup = async (p: PickupPointItem) => {
    const ok = await confirmAction({
      title: tr("Delete \"{name}\"?", { name: p.name }),
      text: tr("This pickup hub will be permanently removed."),
      confirmButtonText: tr("Delete Hub"),
      danger: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/admin/shipping/pickup-points/${p.id}`);
      await notifySuccess(tr("Pickup point deleted."));
      refreshShipping();
    } catch (err) {
      await notifyError(getApiErrorMessage(err));
    }
  };

  if (isLoading || !data) return <TableSkeleton rows={6} cols={4} />;

  // Derived metrics for per-tab KPIs
  const providers = data.ksa_providers || [];
  const zones = data.zones || [];
  const carriers = data.carriers || [];
  const countries = data.countries || [];
  const pickupPoints = data.pickup_points || [];

  const activeProvidersCount = providers.filter((p) => p.active).length;
  const sandboxProvidersCount = providers.filter((p) => p.supports_sandbox && p.sandbox).length;
  const configuredProvidersCount = providers.filter((p) =>
    Object.values(p.credentials || {}).some((v) => String(v || "").trim().length > 0)
  ).length;

  const activeZonesCount = zones.filter((z) => z.status === 1).length;
  const inactiveZonesCount = zones.length - activeZonesCount;
  const avgZoneRate =
    zones.length > 0 ? (zones.reduce((acc, z) => acc + Number(z.rate || 0), 0) / zones.length).toFixed(2) : "0.00";

  const activeCarriersCount = carriers.filter((c) => c.status === 1).length;
  const weightCarriersCount = carriers.filter(
    (c) => c.free_shipping !== 1 && (c.billing_type || "weight_based") === "weight_based"
  ).length;
  const freeCarriersCount = carriers.filter((c) => c.free_shipping === 1).length;

  const activeCountriesCount = countries.filter((c) => c.status === 1).length;
  const inactiveCountriesCount = countries.length - activeCountriesCount;

  const activePickupCount = pickupPoints.filter((p) => p.pick_up_status === 1).length;
  const inactivePickupCount = pickupPoints.length - activePickupCount;
  const copPickupCount = pickupPoints.filter((p) => p.cash_on_pickup_status === 1).length;

  const activeStrategyObj = STRATEGY_CARDS.find((s) => s.key === data.shipping_type) || STRATEGY_CARDS[1];
  const headerMeta = TAB_HEADER_META[activeTab];

  // Tab-specific KPI cards (no identical repeated stats across tabs!)
  const tabKpis: Array<{ label: string; value: string | number; hint: string; tone: string; bg: string; border: string }> =
    activeTab === "providers"
      ? [
          { label: tr("Active Providers"), value: `${activeProvidersCount} / ${providers.length}`, hint: tr("Enabled courier APIs"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Configured APIs"), value: configuredProvidersCount, hint: tr("Credentials saved"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
          { label: tr("Sandbox Mode"), value: sandboxProvidersCount, hint: tr("Providers in test mode"), tone: "#d97706", bg: "rgba(217, 119, 6, 0.08)", border: "rgba(217, 119, 6, 0.26)" },
          { label: tr("Active Zones"), value: `${activeZonesCount} / ${zones.length}`, hint: tr("Ready for dispatch"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
        ]
      : activeTab === "configuration"
      ? [
          { label: tr("Active Rule"), value: activeStrategyObj.title.replace(" Shipping", ""), hint: tr("Enforced at checkout"), tone: activeStrategyObj.color, bg: activeStrategyObj.bg, border: activeStrategyObj.border },
          { label: tr("Flat Rate Fee"), value: `৳${Number(data.flat_rate_shipping_cost || 0).toFixed(2)}`, hint: tr("Per-order fixed rate"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Admin Seller Fee"), value: `৳${Number(data.shipping_cost_admin || 0).toFixed(2)}`, hint: tr("In-house seller rate"), tone: "#d97706", bg: "rgba(217, 119, 6, 0.08)", border: "rgba(217, 119, 6, 0.26)" },
          { label: tr("Address Fields"), value: `${[fieldCountry, hasState, fieldCity, fieldArea, fieldPostalCode].filter(Boolean).length} + Street`, hint: [fieldCountry, hasState, fieldCity, fieldArea, fieldPostalCode].some(Boolean) ? tr("Custom form fields") : tr("Address Bar Only mode"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
        ]
      : activeTab === "zones"
      ? [
          { label: tr("Total Zones"), value: zones.length, hint: tr("Configured regions"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
          { label: tr("Active Zones"), value: activeZonesCount, hint: tr("Visible at checkout"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Inactive Zones"), value: inactiveZonesCount, hint: tr("Paused regions"), tone: "#e11d48", bg: "rgba(225, 29, 72, 0.07)", border: "rgba(225, 29, 72, 0.24)" },
          { label: tr("Avg Default Rate"), value: `৳${avgZoneRate}`, hint: tr("Across carrier slabs"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
        ]
      : activeTab === "carriers"
      ? [
          { label: tr("Total Carriers"), value: carriers.length, hint: tr("Courier partners"), tone: "#4f46e5", bg: "rgba(79, 70, 229, 0.07)", border: "rgba(79, 70, 229, 0.24)" },
          { label: tr("Active Carriers"), value: activeCarriersCount, hint: tr("Available at checkout"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Weight-Based"), value: weightCarriersCount, hint: tr("Product kg slabs"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
          { label: tr("Free Shipping"), value: freeCarriersCount, hint: tr("Zero-fee carriers"), tone: "#d97706", bg: "rgba(217, 119, 6, 0.08)", border: "rgba(217, 119, 6, 0.26)" },
        ]
      : activeTab === "countries"
      ? [
          { label: tr("Total Countries"), value: countries.length, hint: tr("In directory"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
          { label: tr("Enabled"), value: activeCountriesCount, hint: tr("Shippable destinations"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Disabled"), value: inactiveCountriesCount, hint: tr("Hidden from checkout"), tone: "#64748b", bg: "rgba(100, 116, 139, 0.08)", border: "rgba(100, 116, 139, 0.24)" },
          { label: tr("Selected Rows"), value: selectedCountryIds.length, hint: tr("Ready for bulk action"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
        ]
      : activeTab === "locations"
      ? [
          { label: tr("Active Countries"), value: locationsSummary?.totals.active_countries ?? activeCountriesCount, hint: tr("Managed markets"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Divisions / States"), value: (locationsSummary?.totals.states ?? 0).toLocaleString(intlLocale()), hint: tr("Across active countries"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
          { label: tr("Districts / Cities"), value: (locationsSummary?.totals.cities ?? 0).toLocaleString(intlLocale()), hint: tr("With delivery pricing"), tone: "#7c3aed", bg: "rgba(124, 58, 237, 0.07)", border: "rgba(124, 58, 237, 0.24)" },
          { label: tr("Areas / Thanas"), value: (locationsSummary?.totals.areas ?? 0).toLocaleString(intlLocale()), hint: tr("Fine-grained zones"), tone: "#d97706", bg: "rgba(217, 119, 6, 0.08)", border: "rgba(217, 119, 6, 0.26)" },
        ]
      : [
          { label: tr("Total Pickup Hubs"), value: pickupPoints.length, hint: tr("Configured locations"), tone: "#ea580c", bg: "rgba(234, 88, 12, 0.07)", border: "rgba(234, 88, 12, 0.24)" },
          { label: tr("Active Hubs"), value: activePickupCount, hint: tr("Open for self-pickup"), tone: "#059669", bg: "rgba(5, 150, 105, 0.07)", border: "rgba(5, 150, 105, 0.24)" },
          { label: tr("Inactive Hubs"), value: inactivePickupCount, hint: tr("Temporarily closed"), tone: "#e11d48", bg: "rgba(225, 29, 72, 0.07)", border: "rgba(225, 29, 72, 0.24)" },
          { label: tr("Cash on Pickup"), value: copPickupCount, hint: tr("Pay-at-counter hubs"), tone: "#0284c7", bg: "rgba(2, 132, 199, 0.07)", border: "rgba(2, 132, 199, 0.24)" },
        ];

  const headerBadge =
    activeTab === "providers"
      ? `${activeProvidersCount} Active`
      : activeTab === "configuration"
      ? activeStrategyObj.title
      : activeTab === "zones"
      ? zones.length
      : activeTab === "carriers"
      ? carriers.length
      : activeTab === "countries"
      ? `${activeCountriesCount} Active`
      : activeTab === "locations"
      ? `${locationsSummary?.totals.active_countries ?? activeCountriesCount} Active Markets`
      : pickupPoints.length;

  return (
    <div className="space-y-5 pb-10">
      <AdminPageHeader
        title={headerMeta.title}
        subtitle={headerMeta.subtitle}
        badge={headerBadge}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "carriers" && (
              <button
                type="button"
                onClick={openAddCarrier}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Carrier")}</button>
            )}
            {activeTab === "countries" && (
              <button
                type="button"
                onClick={openAddCountry}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Country")}</button>
            )}
            {activeTab === "pickup" && (
              <button
                type="button"
                onClick={openAddPickup}
                className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Pickup Hub")}</button>
            )}
            <button
              type="button"
              onClick={() => refreshShipping()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--admin-line)] bg-[var(--admin-card)] px-3.5 text-xs font-bold text-[var(--admin-ink)] transition hover:border-[var(--admin-ink)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tr("Refresh")}</button>
            <Link
              href="/checkout"
              target="_blank"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-sky-50 px-3.5 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {tr("Preview Checkout")}</Link>
          </div>
        }
      />

      <AdminTabPanel tabKey={activeTab} className="space-y-6">
      {/* Per-Tab Ambient-Glow KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tabKpis.map((kpi) => (
          <KpiCard key={kpi.label} {...kpi} />
        ))}
      </div>

      {/* TAB 1: SHIPPING PROVIDERS */}
      {activeTab === "providers" && (
        <div className="grid gap-5 lg:grid-cols-2">
          {providers.map((provider) => (
            <ProviderCard
              key={provider.key}
              provider={provider}
              onToggle={handleToggleProvider}
              onSave={handleSaveProvider}
            />
          ))}

          {/* Quick Delivery Zones Card */}
          <div className="admin-card admin-follow flex flex-col overflow-hidden rounded-2xl border border-indigo-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
            <div
              className="flex items-center justify-between gap-3 border-b border-indigo-100/80 px-5 py-4"
              style={{
                background:
                  "linear-gradient(135deg, rgba(79, 70, 229, 0.11) 0%, rgba(2, 132, 199, 0.03) 65%, transparent 100%)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-indigo-600 to-sky-500" />
                <div>
                  <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Delivery Zones Quick Toggle")}</h3>
                  <p className="text-[11px] text-[var(--admin-muted)]">{tr("Inactive zones are automatically hidden at checkout")}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleTabSelect("zones")}
                className="rounded-xl bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                {tr("Manage Zones")}</button>
            </div>
            <div className="max-h-80 divide-y divide-[var(--admin-line)] overflow-y-auto pt-1">
              {zones.map((z) => (
                <div key={z.id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <span className="font-bold text-[var(--admin-ink)]">{z.name}</span>
                  <div className="flex items-center gap-4">
                    <span className="font-mono font-semibold text-[var(--admin-muted)] tabular-nums">
                      {z.rate_formatted}
                    </span>
                    <ToggleSwitch checked={z.status === 1} onChange={() => handleToggleZone(z)} label={tr("Toggle {name}", { name: z.name })} />
                  </div>
                </div>
              ))}
              {zones.length === 0 && (
                <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                  {tr("No delivery zones configured yet. Click Manage Zones to add one.")}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MERGED NOVICE-FRIENDLY METHOD & CONFIGURATION */}
      {activeTab === "configuration" && (
        <div className="space-y-5">
          {/* Step 1: Visual Shipping Method Picker */}
          <div className="admin-card admin-follow overflow-hidden rounded-2xl border border-indigo-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100/80 px-5 py-4"
              style={{
                background:
                  "linear-gradient(135deg, rgba(79, 70, 229, 0.11) 0%, rgba(124, 58, 237, 0.03) 65%, transparent 100%)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-black text-white">
                  1
                </span>
                <div>
                  <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Step 1 — Choose Active Shipping Method")}</h2>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {tr("Select how checkout calculates delivery fees. Only the selected rule will be applied.")}</p>
                </div>
              </div>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-700">
                {tr("Currently Active:")}{" "}{activeStrategyObj.title}
              </span>
            </div>

            <div className="grid gap-3.5 p-5 pt-5 sm:grid-cols-2 lg:grid-cols-3">
              {STRATEGY_CARDS.map((card) => {
                const Icon = card.icon;
                const isSelected = selectedStrategy === card.key;
                const isLive = data.shipping_type === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => setSelectedStrategy(card.key)}
                    className="admin-follow flex flex-col items-start rounded-2xl border-2 p-4 text-start transition cursor-pointer"
                    style={{
                      background: isSelected
                        ? `linear-gradient(145deg, ${card.bg} 0%, var(--admin-card) 78%)`
                        : "var(--admin-card)",
                      borderColor: isSelected ? card.color : "var(--admin-line)",
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs"
                        style={{ backgroundColor: card.color }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isLive && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {tr("Live")}</span>
                        )}
                        {isSelected && <CheckCircle2 className="h-5 w-5" style={{ color: card.color }} />}
                      </div>
                    </div>
                    <h3 className="mt-3 text-sm font-black text-[var(--admin-ink)]">{card.title}</h3>
                    <span className="mt-0.5 text-[11px] font-bold" style={{ color: card.color }}>
                      {card.bestFor}
                    </span>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--admin-muted)]">{card.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Dynamic Settings ONLY for the Selected Shipping Method */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="admin-card admin-follow overflow-hidden rounded-2xl border border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-7">
              <div
                className="flex items-center gap-2.5 border-b border-emerald-100/80 px-5 py-4"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)",
                }}
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-black text-white">
                  2
                </span>
                <div>
                  <h3 className="text-sm font-black text-[var(--admin-ink)]">
                    {tr("Step 2 — Configure")}{" "}{STRATEGY_CARDS.find((s) => s.key === selectedStrategy)?.title}
                  </h3>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {tr("Showing only the settings needed for your selected shipping method.")}</p>
                </div>
              </div>

              <div className="space-y-4 p-5 pt-5">
                {selectedStrategy === "flat_rate" && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[var(--admin-ink)]">
                        {tr("Flat Rate Shipping Cost (BDT)")}</label>
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {tr("Per Order")}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                      {tr("Every customer order will be charged this exact fixed delivery fee regardless of weight or item count.")}</p>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={flatRateCost}
                      onChange={(e) => setFlatRateCost(e.target.value)}
                      placeholder="60.00"
                      className="mt-2.5"
                    />
                  </div>
                )}

                {selectedStrategy === "seller_wise_shipping" && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[var(--admin-ink)]">
                        {tr("In-House / Admin Seller Shipping Cost (BDT)")}</label>
                      <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {tr("Per Seller")}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                      {tr("Applied to your own in-house products and as the fallback rate when a vendor has not set their own rate.")}</p>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={adminSellerCost}
                      onChange={(e) => setAdminSellerCost(e.target.value)}
                      placeholder="80.00"
                      className="mt-2.5"
                    />
                  </div>
                )}

                {selectedStrategy === "product_wise_shipping" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                    <div>
                      <div className="text-xs font-extrabold text-rose-950">
                        {tr("Calculated Directly From Each Product's Shipping Cost")}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-rose-900/80">
                        {tr("No global rate is needed here. Checkout automatically sums each product's shipping cost set in")}{" "}
                        <strong>{tr("Products → Edit Product → Shipping")}</strong> {tr("(products marked Free Shipping charge ৳0).")}</p>
                    </div>
                    <Link
                      href="/admin/products"
                      className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      {tr("Manage Products")}</Link>
                  </div>
                )}

                {selectedStrategy === "area_wise_shipping" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/40 p-4">
                    <div>
                      <div className="text-xs font-extrabold text-sky-950">
                        {tr("Calculated By Customer's Selected Delivery Area / City")}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-sky-900/80">
                        {tr("Checkout charges the selected")}{" "}<strong>{tr("Area")}</strong> {tr("fee first (if set), otherwise falls back to the")}{" "}
                        <strong>{tr("City / District")}</strong> {tr("fee for any activated country.")}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleTabSelect("locations")}
                        className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
                      >
                        {tr("Manage Divisions, Districts & Area Rates")}</button>
                      <button
                        type="button"
                        onClick={() => handleTabSelect("countries")}
                        className="rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-sky-700 hover:bg-sky-50 cursor-pointer"
                      >
                        {tr("Shipping Countries (")}{activeCountriesCount})
                      </button>
                    </div>
                  </div>
                )}

                {selectedStrategy === "carrier_wise_shipping" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-300 bg-violet-50/50 p-4">
                    <div>
                      <div className="text-xs font-extrabold text-violet-950">
                        {tr("Carrier Weight (kg) & Zone Pricing Matrix (")}{activeCarriersCount} {tr("active carrier")}{activeCarriersCount === 1 ? "" : "s"}, {activeZonesCount} {tr("active zone")}{activeZonesCount === 1 ? "" : "s"})
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-violet-900/80">
                        {tr("Checkout calculates total cart weight (kg) or subtotal and applies the matching carrier slab for the customer's delivery zone.")}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleTabSelect("carriers")}
                        className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-700 cursor-pointer"
                      >
                        {tr("Configure Weight Slabs")}</button>
                      <button
                        type="button"
                        onClick={() => handleTabSelect("zones")}
                        className="rounded-xl border border-violet-300 bg-white px-3.5 py-2 text-xs font-bold text-violet-700 hover:bg-violet-50 cursor-pointer"
                      >
                        {tr("Manage Zones")}</button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    disabled={savingMethodConfig}
                    onClick={handleSaveMethodAndConfig}
                    className="admin-accent-btn inline-flex h-11 items-center gap-2 rounded-xl px-6 text-xs font-black uppercase tracking-wider shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    {savingMethodConfig ? tr("Saving...") : tr("Save Method & Settings")}
                  </button>
                </div>
              </div>
            </div>

            {/* Customizable Checkout Address Fields Card */}
            <div className="admin-card admin-follow overflow-hidden rounded-2xl border border-sky-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)] lg:col-span-5">
              <div
                className="flex items-center gap-2.5 border-b border-sky-100/80 px-5 py-4"
                style={{
                  background:
                    "linear-gradient(135deg, rgba(2, 132, 199, 0.11) 0%, rgba(14, 165, 233, 0.03) 65%, transparent 100%)",
                }}
              >
                <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-500 to-blue-600" />
                <div>
                  <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Checkout Address Form Fields")}</h3>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {tr("Toggle any combination — or turn all OFF for a minimal Address Bar Only checkout.")}</p>
                </div>
              </div>

              <div className="space-y-4 p-5 pt-5">
                {/* One-click Novice Presets */}
                <div>
                  <div className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--admin-muted)]">
                    {tr("Quick Presets")}</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyAddressFieldPreset("address_only")}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        !fieldCountry && !hasState && !fieldCity && !fieldArea && !fieldPostalCode
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-sky-400"
                      }`}
                    >
                      {tr("Address Bar Only")}</button>
                    <button
                      type="button"
                      onClick={() => applyAddressFieldPreset("division_only")}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        !fieldCountry && hasState && !fieldCity && !fieldArea && !fieldPostalCode
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-sky-400"
                      }`}
                    >
                      {tr("Division Only")}</button>
                    <button
                      type="button"
                      onClick={() => applyAddressFieldPreset("division_district")}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        fieldCountry && hasState && fieldCity && !fieldArea && !fieldPostalCode
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-sky-400"
                      }`}
                    >
                      {tr("Division + District")}</button>
                    <button
                      type="button"
                      onClick={() => applyAddressFieldPreset("full")}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        fieldCountry && hasState && fieldCity && fieldArea && fieldPostalCode
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-[var(--admin-line)] bg-[var(--admin-bg)] text-[var(--admin-ink)] hover:border-sky-400"
                      }`}
                    >
                      {tr("Full Hierarchy")}</button>
                  </div>
                </div>

                {/* 5 Independent Field Toggles */}
                <div className="space-y-2">
                  {[
                    {
                      label: tr("Country"),
                      hint: tr("Let buyers pick from activated countries (defaults to Bangladesh if OFF)."),
                      checked: fieldCountry,
                      onChange: setFieldCountry,
                    },
                    {
                      label: tr("State / Division"),
                      hint: tr("e.g. Dhaka, Chattogram, Sylhet, or international states/provinces."),
                      checked: hasState,
                      onChange: setHasState,
                    },
                    {
                      label: tr("City / District"),
                      hint: tr("Loads under selected Division (or directly under Country if Division is OFF)."),
                      checked: fieldCity,
                      onChange: setFieldCity,
                    },
                    {
                      label: tr("Area / Thana"),
                      hint: tr("Sub-city zone (e.g. Gulshan, Uttara, Mirpur) for granular delivery pricing."),
                      checked: fieldArea,
                      onChange: setFieldArea,
                    },
                    {
                      label: tr("Postal / ZIP Code"),
                      hint: tr("Optional numeric postal or ZIP code field on the address form."),
                      checked: fieldPostalCode,
                      onChange: setFieldPostalCode,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--admin-ink)]">{item.label}</div>
                        <div className="text-[11px] text-[var(--admin-muted)]">{item.hint}</div>
                      </div>
                      <ToggleSwitch checked={item.checked} onChange={item.onChange} label={tr("Show {label}", { label: item.label })} />
                    </div>
                  ))}
                </div>

                {/* Live Flow Preview */}
                <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                    {tr("Live Checkout Address Flow Preview")}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--admin-ink)]">
                    {fieldCountry && (
                      <>
                        <span className="rounded-lg bg-white px-2.5 py-1 shadow-2xs ring-1 ring-sky-200">{tr("Country")}</span>
                        <span className="text-sky-600">→</span>
                      </>
                    )}
                    {hasState && (
                      <>
                        <span className="rounded-lg bg-sky-600 px-2.5 py-1 text-white shadow-2xs">{tr("Division / State")}</span>
                        <span className="text-sky-600">→</span>
                      </>
                    )}
                    {fieldCity && (
                      <>
                        <span className="rounded-lg bg-white px-2.5 py-1 shadow-2xs ring-1 ring-sky-200">
                          {tr("District / City")}</span>
                        <span className="text-sky-600">→</span>
                      </>
                    )}
                    {fieldArea && (
                      <>
                        <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-white shadow-2xs">{tr("Area / Thana")}</span>
                        <span className="text-sky-600">→</span>
                      </>
                    )}
                    {fieldPostalCode && (
                      <>
                        <span className="rounded-lg bg-white px-2.5 py-1 shadow-2xs ring-1 ring-sky-200">
                          {tr("Postal Code")}</span>
                        <span className="text-sky-600">→</span>
                      </>
                    )}
                    <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white shadow-2xs">
                      {tr("Street Address (Always On)")}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleTabSelect("locations")}
                    className="text-xs font-bold text-sky-700 hover:underline cursor-pointer"
                  >
                    {tr("Manage Divisions, Cities & Areas →")}</button>
                  <button
                    type="button"
                    disabled={savingAddressFields}
                    onClick={handleSaveAddressFieldsOnly}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingAddressFields ? tr("Saving...") : tr("Save Address Fields")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SHIPPING ZONES */}
      {activeTab === "zones" && (
        <div className="admin-card admin-table-card admin-follow overflow-hidden rounded-2xl border border-emerald-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100/80 px-5 py-4"
            style={{
              background:
                "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, rgba(13, 148, 136, 0.03) 65%, transparent 100%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-emerald-500 to-teal-500" />
              <div>
                <h2 className="text-sm font-black text-[var(--admin-ink)]">{tr("Delivery Zones (")}{zones.length})</h2>
                <p className="text-xs text-[var(--admin-muted)]">{tr("Add, rename, toggle, or remove regional delivery zones.")}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-5 pt-5">
            <form onSubmit={handleCreateZone} className="flex flex-wrap gap-2.5">
              <Input
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder={tr("New zone name (e.g. Dhaka Metro, Outside Dhaka, International)")}
                className="flex-1 min-w-[220px]"
              />
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                {tr("Add Zone")}</Button>
            </form>

            <div className="overflow-x-auto rounded-xl border border-[var(--admin-line)]">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[11px] font-bold uppercase text-[var(--admin-muted)]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tr("Zone Name")}</th>
                    <th className="px-4 py-3 text-start">{tr("Default Carrier Rate")}</th>
                    <th className="px-4 py-3 text-start">{tr("Status")}</th>
                    <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-line)]">
                  {zones.map((z) => (
                    <tr key={z.id} className="admin-row">
                      <td className="px-4 py-3 font-bold text-[var(--admin-ink)]">{z.name}</td>
                      <td className="px-4 py-3 font-mono text-[var(--admin-muted)]">{z.rate_formatted}</td>
                      <td className="px-4 py-3">
                        <ToggleSwitch checked={z.status === 1} onChange={() => handleToggleZone(z)} label={tr("Toggle {name}", { name: z.name })} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditZone(z)}
                            title={tr("Edit zone")}
                            aria-label={tr("Edit {name}", { name: z.name })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteZone(z)}
                            title={tr("Delete zone")}
                            aria-label={tr("Delete {name}", { name: z.name })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {zones.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-xs text-[var(--admin-muted)]">
                        {tr("No shipping zones configured yet.")}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ENRICHED SHIPPING CARRIERS (WEIGHT & PRICE SLABS) */}
      {activeTab === "carriers" && (
        <div className="admin-card admin-table-card admin-follow overflow-hidden rounded-2xl border border-violet-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100/80 px-5 py-4"
            style={{
              background:
                "linear-gradient(135deg, rgba(124, 58, 237, 0.11) 0%, rgba(79, 70, 229, 0.03) 65%, transparent 100%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-violet-600 to-indigo-500" />
              <div>
                <h2 className="text-sm font-black text-[var(--admin-ink)]">
                  {tr("Shipping Carriers & Weight Pricing Matrix (")}{carriers.length})
                </h2>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Define product weight (kg) or order-price slabs per delivery zone for exact checkout calculation.")}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openAddCarrier}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr("Add Carrier")}</button>
          </div>

          <div className="space-y-3 p-5 pt-5">
            {carriers.map((c) => {
              const isWeight = (c.billing_type || "weight_based") === "weight_based";
              const unit = isWeight ? "kg" : "BDT";
              const carrierLogo = resolveCarrierLogo(c.name, c.logo_url);
              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4 transition hover:border-violet-300"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      {carrierLogo ? (
                        <img
                          src={carrierLogo}
                          alt={c.name}
                          className="h-11 w-11 shrink-0 rounded-xl border border-[var(--admin-line)] bg-white object-contain p-0.5 shadow-2xs"
                        />
                      ) : (
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                          <Truck className="h-5 w-5" />
                        </span>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-[var(--admin-ink)]">{c.name}</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {tr("SLA:")}{" "}{c.transit_time || tr("1-3 Days")}
                          </span>
                          {c.free_shipping === 1 ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                              {tr("Free Shipping")}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700">
                              <Scale className="h-3 w-3" />
                              {isWeight ? tr("Weight Based (kg)") : tr("Price Based")}
                            </span>
                          )}
                        </div>
                        {c.free_shipping !== 1 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {(c.ranges || []).length > 0 ? (
                              (c.ranges || []).map((r, i) => (
                                <span
                                  key={i}
                                  className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--admin-muted)]"
                                >
                                  {r.delimiter1}–{r.delimiter2} {unit}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-amber-700">
                                {tr("No slabs configured yet — click Edit to add weight rates.")}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <ToggleSwitch checked={c.status === 1} onChange={() => handleToggleCarrier(c)} label={tr("Toggle {name}", { name: c.name })} />
                      <button
                        type="button"
                        onClick={() => openEditCarrier(c)}
                        title={tr("Edit carrier & weight slabs")}
                        aria-label={tr("Edit {name}", { name: c.name })}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {tr("Edit")}</button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCarrier(c)}
                        title={tr("Delete carrier")}
                        aria-label={tr("Delete {name}", { name: c.name })}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {carriers.length === 0 && (
              <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                {tr("No carriers created yet. Click")}{" "}<strong>{tr("Add Carrier")}</strong> {tr("to configure weight-based shipping rates.")}</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SHIPPING COUNTRIES (SELECT ALL, DESELECT ALL, ADD/EDIT, BULK — SMOOTH PAGINATED) */}
      {activeTab === "countries" && (
        <div
          data-no-stretch="true"
          className="admin-card admin-table-card overflow-hidden rounded-2xl border border-sky-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]"
        >
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100/80 px-5 py-4"
            style={{
              background:
                "linear-gradient(135deg, rgba(2, 132, 199, 0.11) 0%, rgba(14, 165, 233, 0.03) 65%, transparent 100%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-500 to-blue-600" />
              <div>
                <h2 className="text-sm font-black text-[var(--admin-ink)]">
                  {tr("Shipping Countries (")}{activeCountriesCount} {tr("active of")}{" "}{countries.length})
                </h2>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Select countries in bulk to activate or deactivate, or add/edit ISO country details.")}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                <input
                  type="text"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder={tr("Search country or ISO...")}
                  className="h-9 w-full rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] ps-8 pe-3 text-xs outline-none focus:border-[var(--admin-ink)]"
                />
              </div>
              <div className="inline-flex rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-0.5 text-[11px] font-bold">
                {(["all", "active", "inactive"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCountryFilter(f)}
                    className={`rounded-lg px-2.5 py-1 capitalize transition cursor-pointer ${
                      countryFilter === f
                        ? "bg-[var(--admin-ink)] text-white"
                        : "text-[var(--admin-muted)] hover:text-[var(--admin-ink)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Selection & Bulk Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllFilteredCountries}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)] hover:border-sky-500 cursor-pointer"
              >
                <CheckSquare className="h-3.5 w-3.5 text-sky-600" />
                {tr("Select All (")}{filteredCountries.length})
              </button>
              <button
                type="button"
                onClick={deselectAllCountries}
                disabled={selectedCountryIds.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-muted)] hover:text-[var(--admin-ink)] disabled:opacity-40 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                {tr("Deselect All")}</button>
              {selectedCountryIds.length > 0 && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-800">
                  {selectedCountryIds.length} selected
                </span>
              )}
            </div>

            {selectedCountryIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkCountryBusy}
                  onClick={() => handleBulkCountries(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {tr("Activate Selected")}</button>
                <button
                  type="button"
                  disabled={bulkCountryBusy}
                  onClick={() => handleBulkCountries(false)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {tr("Deactivate Selected")}</button>
              </div>
            )}
          </div>

          <div className="max-h-[480px] overflow-y-auto">
            <table className="w-full text-start text-xs">
              <thead className="sticky top-0 z-10 border-b border-[var(--admin-line)] bg-[var(--admin-card)] text-[11px] font-bold uppercase text-[var(--admin-muted)]">
                <tr>
                  <th className="w-10 px-4 py-3 text-start">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={(e) => (e.target.checked ? selectAllFilteredCountries() : deselectAllCountries())}
                      aria-label={tr("Select all visible countries")}
                      className="h-4 w-4 rounded cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3 text-start">ISO</th>
                  <th className="px-3 py-3 text-start">{tr("Country Name")}</th>
                  <th className="px-3 py-3 text-start">{tr("Status")}</th>
                  <th className="px-4 py-3 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-line)]">
                {visibleCountries.map((c) => {
                  const checked = selectedCountryIds.includes(c.id);
                  return (
                    <tr key={c.id} className="admin-row">
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectCountry(c.id)}
                          aria-label={tr("Select {name}", { name: c.name })}
                          className="h-4 w-4 rounded cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-700">
                          {c.code}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-[var(--admin-ink)]">
                        {c.name}
                        {c.code === "BD" && (
                          <span className="ms-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {tr("Primary Market")}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <ToggleSwitch
                          checked={c.status === 1}
                          onChange={() => handleToggleCountry(c)}
                          label={tr("Toggle {name}", { name: c.name })}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-end">
                        <button
                          type="button"
                          onClick={() => openEditCountry(c)}
                          title={tr("Edit country")}
                          aria-label={tr("Edit {name}", { name: c.name })}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {visibleCountries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[var(--admin-muted)]">
                      {tr("No countries match your search or filter.")}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Smooth Pagination Footer */}
          {filteredCountries.length > COUNTRIES_PER_PAGE && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--admin-line)] bg-[var(--admin-bg)]/40 px-5 py-3 text-xs">
              <div className="text-[var(--admin-muted)]">
                {tr("Showing")}{" "}
                <strong className="text-[var(--admin-ink)]">
                  {showAllCountries ? filteredCountries.length : visibleCountries.length}
                </strong>{" "}
                of <strong className="text-[var(--admin-ink)]">{filteredCountries.length}</strong> countries
                {!showAllCountries && tr(" (Page {countryPage} of {totalCountryPages})", { countryPage: countryPage, totalCountryPages: totalCountryPages })}
              </div>
              <div className="flex items-center gap-2">
                {!showAllCountries && (
                  <>
                    <button
                      type="button"
                      disabled={countryPage <= 1}
                      onClick={() => setCountryPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-1.5 font-bold text-[var(--admin-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      {tr("Previous")}</button>
                    <button
                      type="button"
                      disabled={countryPage >= totalCountryPages}
                      onClick={() => setCountryPage((p) => Math.min(totalCountryPages, p + 1))}
                      className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 py-1.5 font-bold text-[var(--admin-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      {tr("Next")}</button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllCountries((v) => !v)}
                  className="rounded-lg bg-sky-50 px-3 py-1.5 font-bold text-sky-700 hover:bg-sky-100 cursor-pointer"
                >
                  {showAllCountries ? tr("Paginate (30/page)") : tr("Show All")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: LOCATIONS & AREA DELIVERY RATES */}
      {activeTab === "locations" && (
        <AdminShippingLocationsTab onNavigateCountries={() => handleTabSelect("countries")} />
      )}

      {/* TAB 7: WAREHOUSE PICKUP POINTS (EDIT + ON/OFF TOGGLE) */}
      {activeTab === "pickup" && (
        <div className="admin-card admin-table-card admin-follow overflow-hidden rounded-2xl border border-orange-200/70 bg-[var(--admin-card)] shadow-[var(--admin-shadow)]">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100/80 px-5 py-4"
            style={{
              background:
                "linear-gradient(135deg, rgba(234, 88, 12, 0.11) 0%, rgba(245, 158, 11, 0.03) 65%, transparent 100%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-orange-500 to-amber-500" />
              <div>
                <h2 className="text-sm font-black text-[var(--admin-ink)]">
                  {tr("Warehouse Pickup Points (")}{pickupPoints.length})
                </h2>
                <p className="text-xs text-[var(--admin-muted)]">
                  {tr("Enable or pause hubs anytime, edit hub details, or configure Cash on Pickup.")}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openAddPickup}
              className="admin-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr("Add Pickup Hub")}</button>
          </div>

          <div className="space-y-3 p-5 pt-5">
            {pickupPoints.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/40 p-4 text-xs transition hover:border-orange-300"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                    <Warehouse className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-[var(--admin-ink)]">{p.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          p.pick_up_status === 1
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {p.pick_up_status === 1 ? tr("Active") : tr("Inactive")}
                      </span>
                      {p.cash_on_pickup_status === 1 && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                          {tr("Cash on Pickup")}</span>
                      )}
                    </div>
                    <div className="mt-1 text-[var(--admin-muted)]">
                      {p.address} • <span className="font-mono font-semibold text-[var(--admin-ink)]">{p.phone}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <ToggleSwitch
                    checked={p.pick_up_status === 1}
                    onChange={() => handleTogglePickup(p)}
                    label={tr("Toggle {name}", { name: p.name })}
                  />
                  <button
                    type="button"
                    onClick={() => openEditPickup(p)}
                    title={tr("Edit pickup hub")}
                    aria-label={tr("Edit {name}", { name: p.name })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {tr("Edit")}</button>
                  <button
                    type="button"
                    onClick={() => handleDeletePickup(p)}
                    title={tr("Delete pickup hub")}
                    aria-label={tr("Delete {name}", { name: p.name })}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {pickupPoints.length === 0 && (
              <p className="py-10 text-center text-xs text-[var(--admin-muted)]">
                {tr("No warehouse pickup hubs configured yet. Click")}{" "}<strong>{tr("Add Pickup Hub")}</strong> {tr("to create one.")}</p>
            )}
          </div>
        </div>
      )}

      {/* Per-Tab Configuration Guidelines */}
      <section className="admin-card admin-follow rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] p-5 shadow-[var(--admin-shadow)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--admin-accent-soft)] text-[var(--admin-accent-strong)]">
            <Info className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Configuration Guidelines")}</h3>
            <p className="text-xs text-[var(--admin-muted)]">{headerMeta.subtitle}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {headerMeta.guidelines.map((g) => (
            <div key={g.title} className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 p-3.5">
              <div className="text-xs font-bold text-[var(--admin-ink)]">{g.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--admin-muted)]">{g.text}</p>
            </div>
          ))}
        </div>
      </section>
      </AdminTabPanel>

      {/* MODAL 1: EDIT ZONE */}
      {editingZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="admin-card admin-follow w-full max-w-md overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b border-emerald-100/80 px-5 py-4"
              style={{ background: "linear-gradient(135deg, rgba(5, 150, 105, 0.11) 0%, transparent 100%)" }}
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-1.5 rounded-full bg-emerald-600" />
                <h3 className="text-sm font-black text-[var(--admin-ink)]">{tr("Edit Shipping Zone")}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingZone(null)}
                className="rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateZone} className="space-y-4 p-5 pt-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Zone Name")}</label>
                <Input required value={editZoneName} onChange={(e) => setEditZoneName(e.target.value)} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] px-3.5 py-2.5">
                <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Active Zone")}</span>
                <ToggleSwitch checked={editZoneActive} onChange={setEditZoneActive} label={tr("Active Zone")} />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingZone(null)}
                  className="admin-cancel-btn inline-flex h-10 items-center rounded-xl px-4 text-xs font-bold cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-bold cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {tr("Save Changes")}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT CARRIER WITH LOGO & SCROLLABLE WEIGHT/ZONE MATRIX */}
      {carrierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" data-sg-modal-exit="fade">
          <div
            role="dialog"
            aria-modal="true"
            data-no-stretch="true"
            className="admin-card flex max-h-[92vh] w-[95vw] max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b border-violet-100/80 px-5 py-4"
              style={{ background: "linear-gradient(135deg, rgba(124, 58, 237, 0.12) 0%, transparent 100%)" }}
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-1.5 rounded-full bg-violet-600" />
                <h3 className="text-sm font-black text-[var(--admin-ink)]">
                  {editingCarrierId ? tr("Edit Carrier & Weight Pricing Matrix") : tr("Add Shipping Carrier")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCarrierModalOpen(false)}
                className="rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCarrier} className="flex-1 space-y-4 overflow-y-auto p-5 pt-5">
              {/* Carrier Logo + Name + Transit SLA */}
              <div className="grid gap-4 sm:grid-cols-12">
                <div className="flex items-center gap-3 sm:col-span-4">
                  {resolveCarrierLogo(carrierForm.name, carrierForm.logo_url) ? (
                    <img
                      src={resolveCarrierLogo(carrierForm.name, carrierForm.logo_url) || ""}
                      alt={carrierForm.name || tr("Carrier logo")}
                      className="h-14 w-14 shrink-0 rounded-xl border border-[var(--admin-line)] bg-white object-contain p-1 shadow-2xs"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-[var(--admin-line)] bg-[var(--admin-bg)] text-violet-600">
                      <Truck className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1.5">
                    <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Carrier Logo")}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ImagePickButton
                        label={tr("Upload")}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 text-[11px] font-bold text-violet-700 hover:bg-violet-100 cursor-pointer"
                        onSelect={(file) => setCarrierForm((p) => ({ ...p, logo: file.id, logo_url: file.url }))}
                      />
                      {carrierForm.logo_url && (
                        <button
                          type="button"
                          onClick={() => setCarrierForm((p) => ({ ...p, logo: null, logo_url: null }))}
                          className="rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          {tr("Remove")}</button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Carrier Name")}</label>
                  <Input
                    required
                    value={carrierForm.name}
                    onChange={(e) => setCarrierForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder={tr("e.g. Pathao Express / Steadfast / DHL")}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Transit SLA")}</label>
                  <Input
                    required
                    value={carrierForm.transit_time}
                    onChange={(e) => setCarrierForm((p) => ({ ...p, transit_time: e.target.value }))}
                    placeholder={tr("e.g. 1-3 Days")}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-bg)]/50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-[var(--admin-ink)]">{tr("Free Shipping Carrier")}</div>
                  <div className="text-[11px] text-[var(--admin-muted)]">
                    {tr("Turn ON for 0 shipping cost, or OFF to configure weight/price slabs below.")}</div>
                </div>
                <ToggleSwitch
                  checked={carrierForm.free_shipping}
                  onChange={(v) => setCarrierForm((p) => ({ ...p, free_shipping: v }))}
                  label={tr("Free Shipping Carrier")}
                />
              </div>

              {!carrierForm.free_shipping && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-[var(--admin-ink)]">{tr("Billing Basis:")}</label>
                      <select
                        value={carrierForm.billing_type}
                        onChange={(e) =>
                          setCarrierForm((p) => ({
                            ...p,
                            billing_type: e.target.value === "price_based" ? "price_based" : "weight_based",
                          }))
                        }
                        className="h-9 rounded-xl border border-[var(--admin-line)] bg-[var(--admin-card)] px-3 text-xs font-bold text-[var(--admin-ink)]"
                      >
                        <option value="weight_based">{tr("Product Weight Based (kg)")}</option>
                        <option value="price_based">{tr("Order Price Based (BDT)")}</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={addRangeRow}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-violet-50 px-3 text-xs font-bold text-violet-700 hover:bg-violet-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {tr("Add Slab")}</button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--admin-muted)]">
                    <span>{tr("Scroll sideways with the mouse wheel to see every zone column.")}</span>
                  </div>
                  <div
                    ref={slabScrollRef}
                    className="w-full overflow-x-auto rounded-xl border border-[var(--admin-line)] pb-1 [scrollbar-width:thin] [scrollbar-color:var(--admin-muted)_transparent]"
                  >
                    <table className="min-w-max w-full text-start text-xs">
                      <thead className="border-b border-[var(--admin-line)] bg-[var(--admin-bg)]/70 text-[10px] font-bold uppercase text-[var(--admin-muted)]">
                        <tr>
                          <th className="whitespace-nowrap px-3 py-2.5 text-start">
                            {tr("Min (")}{carrierForm.billing_type === "weight_based" ? "kg" : "BDT"})
                          </th>
                          <th className="whitespace-nowrap px-3 py-2.5 text-start">
                            {tr("Max (")}{carrierForm.billing_type === "weight_based" ? "kg" : "BDT"})
                          </th>
                          {zones.map((z) => (
                            <th key={z.id} className="min-w-[140px] max-w-[180px] px-3 py-2.5 text-start leading-snug">
                              {z.name} (৳)
                            </th>
                          ))}
                          <th className="w-10 px-2 py-2.5" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--admin-line)]">
                        {carrierForm.ranges.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.delimiter1}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setCarrierForm((p) => {
                                    const copy = [...p.ranges];
                                    copy[idx] = { ...copy[idx], delimiter1: val };
                                    return { ...p, ranges: copy };
                                  });
                                }}
                                className="h-8 w-20 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 text-xs font-mono"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.delimiter2}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setCarrierForm((p) => {
                                    const copy = [...p.ranges];
                                    copy[idx] = { ...copy[idx], delimiter2: val };
                                    return { ...p, ranges: copy };
                                  });
                                }}
                                className="h-8 w-20 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 text-xs font-mono"
                              />
                            </td>
                            {zones.map((z) => (
                              <td key={z.id} className="px-2 py-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={row.prices?.[String(z.id)] ?? 0}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setCarrierForm((p) => {
                                      const copy = [...p.ranges];
                                      copy[idx] = {
                                        ...copy[idx],
                                        prices: { ...copy[idx].prices, [String(z.id)]: val },
                                      };
                                      return { ...p, ranges: copy };
                                    });
                                  }}
                                  className="h-8 w-24 rounded-lg border border-[var(--admin-line)] bg-[var(--admin-card)] px-2 text-xs font-mono"
                                />
                              </td>
                            ))}
                            <td className="px-2 py-2 text-center">
                              {carrierForm.ranges.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeRangeRow(idx)}
                                  className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  aria-label={tr("Remove slab")}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCarrierModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-10 items-center rounded-xl px-4 text-xs font-bold cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  disabled={savingCarrier}
                  className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingCarrier ? tr("Saving...") : editingCarrierId ? tr("Update Carrier") : tr("Create Carrier")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ADD / EDIT COUNTRY */}
      {countryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="admin-card admin-follow w-full max-w-md overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b border-sky-100/80 px-5 py-4"
              style={{ background: "linear-gradient(135deg, rgba(2, 132, 199, 0.11) 0%, transparent 100%)" }}
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-1.5 rounded-full bg-sky-600" />
                <h3 className="text-sm font-black text-[var(--admin-ink)]">
                  {editingCountry ? tr("Edit Country") : tr("Add Shipping Country")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCountryModalOpen(false)}
                className="rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCountry} className="space-y-4 p-5 pt-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Country Name")}</label>
                <Input
                  required
                  value={countryForm.name}
                  onChange={(e) => setCountryForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={tr("e.g. Bangladesh")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("ISO Code (2 letters)")}</label>
                <Input
                  required
                  minLength={2}
                  maxLength={2}
                  value={countryForm.code}
                  onChange={(e) =>
                    setCountryForm((p) => ({
                      ...p,
                      code: e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase(),
                    }))
                  }
                  placeholder={tr("e.g. BD")}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] px-3.5 py-2.5">
                <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Active for Shipping")}</span>
                <ToggleSwitch
                  checked={countryForm.status}
                  onChange={(v) => setCountryForm((p) => ({ ...p, status: v }))}
                  label={tr("Active for Shipping")}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCountryModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-10 items-center rounded-xl px-4 text-xs font-bold cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-bold cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {editingCountry ? tr("Save Country") : tr("Add Country")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ADD / EDIT PICKUP POINT */}
      {pickupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="admin-card admin-follow w-full max-w-md overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)] shadow-2xl"
          >
            <div
              className="flex items-center justify-between border-b border-orange-100/80 px-5 py-4"
              style={{ background: "linear-gradient(135deg, rgba(234, 88, 12, 0.11) 0%, transparent 100%)" }}
            >
              <div className="flex items-center gap-2">
                <span className="h-5 w-1.5 rounded-full bg-orange-600" />
                <h3 className="text-sm font-black text-[var(--admin-ink)]">
                  {editingPickup ? tr("Edit Pickup Point") : tr("Add Warehouse Pickup Hub")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPickupModalOpen(false)}
                className="rounded-lg p-1 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSavePickup} className="space-y-4 p-5 pt-5">
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Hub Name")}</label>
                <Input
                  required
                  value={pickupForm.name}
                  onChange={(e) => setPickupForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={tr("e.g. Dhaka Central Pickup Hub")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Full Address")}</label>
                <Input
                  required
                  value={pickupForm.address}
                  onChange={(e) => setPickupForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder={tr("House, Road, Area, City")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--admin-ink)]">{tr("Contact Phone")}</label>
                <Input
                  required
                  value={pickupForm.phone}
                  onChange={(e) => setPickupForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder={tr("+880 1XXX-XXXXXX")}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Hub Active (Visible at Checkout)")}</span>
                  <ToggleSwitch
                    checked={pickupForm.pick_up_status}
                    onChange={(v) => setPickupForm((p) => ({ ...p, pick_up_status: v }))}
                    label={tr("Hub Active")}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[var(--admin-line)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--admin-ink)]">{tr("Allow Cash on Pickup")}</span>
                  <ToggleSwitch
                    checked={pickupForm.cash_on_pickup_status}
                    onChange={(v) => setPickupForm((p) => ({ ...p, cash_on_pickup_status: v }))}
                    label={tr("Allow Cash on Pickup")}
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPickupModalOpen(false)}
                  className="admin-cancel-btn inline-flex h-10 items-center rounded-xl px-4 text-xs font-bold cursor-pointer"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="admin-accent-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-xs font-bold cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {editingPickup ? tr("Save Hub") : tr("Add Hub")}
                </button>
              </div>
            </form>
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
