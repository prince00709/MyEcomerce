"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, Landmark, MapPin, ShieldCheck, Truck } from "lucide-react";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { baseCurrencySymbol } from "@/lib/currency";
import { notify } from "@/lib/toast";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { CheckoutSkeleton } from "@/components/skeletons";
import { Button, EmptyState, Input, Select, Textarea } from "@/components/ui/primitives";
import type { ApiResponse, CartPayload } from "@/types";
import { tr } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n";

interface PaymentMethodOption {
  code: string;
  name?: string;
  label?: string;
  description?: string;
  type?: string;
  sandbox?: boolean;
  badges?: string[];
  bank_details?: {
    bank_name: string;
    beneficiary: string;
    iban: string;
    account_number?: string;
  };
}

interface ShippingProviderOption {
  code: string;
  name: string;
  sandbox?: boolean;
}

interface ActiveZoneOption {
  id: number;
  name: string;
  rate: number;
  rate_formatted: string;
}

interface CheckoutAddressFieldsConfig {
  country: boolean;
  state: boolean;
  city: boolean;
  area: boolean;
  postal_code: boolean;
}

interface CheckoutSummaryData {
  cart: CartPayload;
  addresses: Array<{
    id: number;
    address: string;
    city_name?: string;
    state_name?: string;
    country_name?: string;
    postal_code?: string;
    phone?: string;
    set_default: boolean;
  }>;
  countries?: Array<{ id: number; name: string; code?: string }>;
  default_country_id?: number | null;
  payment_methods: PaymentMethodOption[];
  shipping_providers?: ShippingProviderOption[];
  active_zones?: ActiveZoneOption[];
  shipping_type?: string;
  flat_rate_shipping_cost?: number;
  shipping_cost_admin?: number;
  has_state?: boolean;
  checkout_address_fields?: CheckoutAddressFieldsConfig;
  guest_checkout_enabled: boolean;
}

function formatCurrency(amount: number, symbol?: string) {
  const sym = symbol || baseCurrencySymbol() || "৳";
  return `${sym}${Number(amount || 0).toLocaleString(intlLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, bootstrap } = useApp();
  const currencySymbol = bootstrap?.currency?.symbol || baseCurrencySymbol() || "৳";
  const idempotencyKeyRef = React.useRef<string>(
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  );
  const fetchCart = useCartStore((s) => s.fetchCart);
  const isAdminAccount = Boolean(user && ["admin", "staff"].includes(user.user_type));

  useEffect(() => {
    if (isAdminAccount) {
      notify.warning(tr("Admin accounts cannot place storefront orders. Redirecting to Admin Panel."));
      router.replace("/admin/dashboard");
    }
  }, [isAdminAccount, router]);

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [paymentOption, setPaymentOption] = useState("cash_on_delivery");
  const [shippingProvider, setShippingProvider] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [offlineTrxId, setOfflineTrxId] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");
  const [placing, setPlacing] = useState(false);

  // Guest / new shipping address fields
  const [countryId, setCountryId] = useState("");
  const [stateId, setStateId] = useState("");
  const [cityId, setCityId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [guest, setGuest] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    address: "",
    postal_code: "",
  });

  const { data: summary, isLoading } = useQuery({
    queryKey: ["checkout-summary"],
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<CheckoutSummaryData>>("/checkout/summary");
      return r.data.data;
    },
  });

  const addrFields = useMemo<CheckoutAddressFieldsConfig>(() => {
    const cf = summary?.checkout_address_fields;
    return {
      country: cf ? Boolean(cf.country) : true,
      state: cf ? Boolean(cf.state) : summary?.has_state !== false,
      city: cf ? Boolean(cf.city) : true,
      area: cf ? Boolean(cf.area) : false,
      postal_code: cf ? Boolean(cf.postal_code) : true,
    };
  }, [summary]);

  const effectiveCountryId = countryId || (summary?.default_country_id ? String(summary.default_country_id) : "");

  const { data: geoCountries = [] } = useQuery({
    queryKey: ["geo-countries"],
    enabled: !summary?.countries?.length,
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>("/geo/countries");
      return r.data.data || [];
    },
  });

  const countries = summary?.countries?.length ? summary.countries : geoCountries;

  const { data: states = [] } = useQuery({
    queryKey: ["checkout-states", effectiveCountryId],
    enabled: Boolean(effectiveCountryId) && addrFields.state,
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string }>>>(
        `/checkout/locations/states/${effectiveCountryId}`,
      );
      return r.data.data || [];
    },
  });

  const { data: cities = [] } = useQuery({
    queryKey: ["checkout-cities", addrFields.state ? "by-state" : "by-country", addrFields.state ? stateId : effectiveCountryId],
    enabled: (addrFields.city || addrFields.area) && (addrFields.state ? Boolean(stateId) : Boolean(effectiveCountryId)),
    queryFn: async () => {
      const endpoint = addrFields.state
        ? `/checkout/locations/cities/${stateId}`
        : `/checkout/locations/cities-by-country/${effectiveCountryId}`;
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string; cost: number }>>>(endpoint);
      return r.data.data || [];
    },
  });

  const { data: areas = [] } = useQuery({
    queryKey: ["checkout-areas", cityId],
    enabled: addrFields.area && Boolean(cityId),
    queryFn: async () => {
      const r = await apiClient.get<ApiResponse<Array<{ id: number; name: string; cost: number }>>>(
        `/checkout/locations/areas/${cityId}`,
      );
      return r.data.data || [];
    },
  });

  useEffect(() => {
    if (!summary) return;
    const def = summary.addresses.find((a) => a.set_default) || summary.addresses[0];
    if (def && !selectedAddressId) setSelectedAddressId(def.id);
    if (!countryId && summary.default_country_id) {
      setCountryId(String(summary.default_country_id));
    }
    if (summary.payment_methods.length > 0 && !summary.payment_methods.some((m) => m.code === paymentOption)) {
      setPaymentOption(summary.payment_methods[0].code);
    }
    if ((summary.shipping_providers || []).length > 0 && !shippingProvider) {
      setShippingProvider(summary.shipping_providers![0].code);
    }
    if ((summary.active_zones || []).length > 0 && !selectedZoneId) {
      setSelectedZoneId(summary.active_zones![0].id);
    }
  }, [summary, selectedAddressId, countryId, paymentOption, shippingProvider, selectedZoneId]);

  const activePaymentMethod = useMemo(
    () => (summary?.payment_methods || []).find((m) => m.code === paymentOption),
    [summary, paymentOption],
  );

  // Live dynamic shipping estimate synced with admin shipping_type strategy
  const computedShipping = useMemo(() => {
    if (!summary) return 0;
    const strategy = summary.shipping_type || "product_wise_shipping";
    if (strategy === "flat_rate") return Number(summary.flat_rate_shipping_cost || 0);
    if (strategy === "seller_wise_shipping") {
      const sellerCount = Math.max(new Set(summary.cart.items.map((i) => i.owner_id)).size, 1);
      return Number(summary.shipping_cost_admin || 0) * sellerCount;
    }
    if (strategy === "area_wise_shipping") {
      const selectedArea = areas.find((a) => String(a.id) === areaId);
      if (selectedArea && Number(selectedArea.cost || 0) > 0) {
        return Number(selectedArea.cost);
      }
      const selectedCity = cities.find((c) => String(c.id) === cityId);
      return Number(selectedCity?.cost || 0);
    }
    if (strategy === "carrier_wise_shipping") {
      const selectedZone = (summary.active_zones || []).find((z) => z.id === selectedZoneId);
      return Number(selectedZone?.rate || 0);
    }
    return Number(summary.cart.summary.shipping || 0);
  }, [summary, cities, cityId, areas, areaId, selectedZoneId]);

  const computedGrandTotal = useMemo(() => {
    if (!summary) return 0;
    const s = summary.cart.summary as unknown as Record<string, unknown>;
    const taxAdded =
      s.tax_added !== undefined
        ? Number(s.tax_added || 0)
        : s.tax_included
          ? 0
          : Number(s.tax || 0);
    const shippingTax = Number(s.shipping_tax || 0);
    return Math.max(
      0,
      Number(s.subtotal || 0) + taxAdded + computedShipping + shippingTax - Number(s.discount || 0),
    );
  }, [summary, computedShipping]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlacing(true);
    try {
      const payload: Record<string, unknown> = {
        payment_option: paymentOption,
        shipping_provider: shippingProvider || undefined,
        zone_id: selectedZoneId || undefined,
        offline_trx_id: offlineTrxId.trim() || undefined,
        additional_info: additionalInfo,
        idempotency_key: idempotencyKeyRef.current,
      };
      if (selectedAddressId) {
        payload.address_id = selectedAddressId;
      } else {
        payload.shipping_address = {
          ...guest,
          postal_code: addrFields.postal_code ? guest.postal_code : "",
          country_id: effectiveCountryId ? Number(effectiveCountryId) : null,
          state_id: addrFields.state && stateId ? Number(stateId) : null,
          city_id: (addrFields.city || addrFields.area) && cityId ? Number(cityId) : null,
          area_id: addrFields.area && areaId ? Number(areaId) : null,
          country: countries.find((c) => String(c.id) === effectiveCountryId)?.name || "Bangladesh",
          state: addrFields.state ? states.find((s) => String(s.id) === stateId)?.name || "" : "",
          city: addrFields.city || addrFields.area ? cities.find((c) => String(c.id) === cityId)?.name || "" : "",
          area: addrFields.area ? areas.find((a) => String(a.id) === areaId)?.name || "" : "",
        };
      }

      const res = await apiClient.post<
        ApiResponse<{
          combined_order_id: number;
          order_codes?: string[];
          orders?: Array<{ id: number; code: string }>;
          grand_total_formatted: string;
          payment_option?: string;
          payment_redirect_url?: string | null;
        }>
      >("/checkout/place-order", payload);

      if (res.data.success) {
        await fetchCart();
        const redirectUrl = res.data.data.payment_redirect_url;
        if (redirectUrl) {
          notify.success(res.data.message);
          window.location.assign(redirectUrl);
          return;
        }
        notify.success(res.data.message);
        const orderCodes =
          res.data.data.order_codes ??
          (res.data.data.orders || []).map((o) => o.code).filter(Boolean);
        const codes = orderCodes.join(",");
        router.push(
          `/checkout/order-confirmed?id=${res.data.data.combined_order_id}&codes=${encodeURIComponent(codes)}&total=${encodeURIComponent(res.data.data.grand_total_formatted)}`,
        );
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err));
    } finally {
      setPlacing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="sg-container py-10">
        <CheckoutSkeleton />
      </div>
    );
  }

  if (!summary || summary.cart.items.length === 0) {
    return (
      <div className="sg-container py-12">
        <EmptyState
          title={tr("Your cart is empty")}
          action={
            <Link href="/search">
              <Button>{tr("Browse Products")}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const isAreaWise = summary.shipping_type === "area_wise_shipping";
  const providers = summary.shipping_providers || [];
  const zones = summary.active_zones || [];

  return (
    <div className="bg-[var(--sg-surface)] py-10">
      <div className="sg-container">
        <h1 className="mb-6 text-2xl font-extrabold text-[var(--sg-black)]">
          {tr("Secure Checkout")}
        </h1>

        <form onSubmit={handlePlaceOrder} className="grid gap-6 lg:grid-cols-12">
          {/* Left: Shipping Address, KSA Delivery Provider & Payment Method */}
          <div className="lg:col-span-8 space-y-6">
            {/* Shipping Address */}
            <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-base font-extrabold text-[var(--sg-black)]">
                <MapPin className="h-5 w-5 text-[var(--sg-red)]" />
                <span>{tr("Shipping Address")}</span>
              </div>

              {summary.addresses.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {summary.addresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.id)}
                      className={`rounded-xl border p-4 text-start transition cursor-pointer ${
                        selectedAddressId === addr.id
                          ? "border-[var(--sg-red)] bg-[var(--sg-red)]/5"
                          : "border-[var(--sg-border)] hover:border-[var(--sg-red)]"
                      }`}
                    >
                      <div className="text-sm font-bold text-[var(--sg-ink)]">{addr.address}</div>
                      <div className="mt-1 text-xs text-[var(--sg-muted)]">
                        {[addr.city_name, addr.state_name, addr.country_name].filter(Boolean).join(", ")}
                      </div>
                      {addr.phone && <div className="mt-1 text-xs font-mono">{addr.phone}</div>}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSelectedAddressId(null)}
                    className={`rounded-xl border border-dashed p-4 text-center text-xs font-bold cursor-pointer ${
                      selectedAddressId === null
                        ? "border-[var(--sg-red)] text-[var(--sg-red)]"
                        : "border-[var(--sg-border)] text-[var(--sg-muted)]"
                    }`}
                  >
                    + {tr("Use a Different Shipping Address")}
                  </button>
                </div>
              )}

              {selectedAddressId === null && (
                <div className="grid gap-4 sm:grid-cols-2 pt-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">{tr("Full Name *")}</label>
                    <Input required value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">{tr("Phone *")}</label>
                    <Input
                      required
                      dir="ltr"
                      value={guest.phone}
                      onChange={(e) => setGuest({ ...guest, phone: e.target.value })}
                      placeholder={tr("+880 1XXX-XXXXXX")}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold">{tr("Email")}</label>
                    <Input type="email" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} />
                  </div>
                  {addrFields.country && (
                    <div>
                      <label className="mb-1 block text-xs font-bold">{tr("Country *")}</label>
                      <Select
                        required
                        value={countryId}
                        onChange={(e) => {
                          setCountryId(e.target.value);
                          setStateId("");
                          setCityId("");
                          setAreaId("");
                        }}
                      >
                        <option value="">{tr("Select Country")}</option>
                        {countries.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {addrFields.state && (
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr("Division / State *")}
                      </label>
                      <Select
                        required
                        value={stateId}
                        disabled={!effectiveCountryId}
                        onChange={(e) => {
                          setStateId(e.target.value);
                          setCityId("");
                          setAreaId("");
                        }}
                      >
                        <option value="">{tr("Select Division / State")}</option>
                        {states.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {(addrFields.city || addrFields.area) && (
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr("City / District")}
                        {addrFields.city ? " *" : ""}
                      </label>
                      <Select
                        required={addrFields.city}
                        value={cityId}
                        disabled={addrFields.state ? !stateId : !effectiveCountryId}
                        onChange={(e) => {
                          setCityId(e.target.value);
                          setAreaId("");
                        }}
                      >
                        <option value="">{tr("Select City / District")}</option>
                        {cities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {isAreaWise && Number(c.cost || 0) > 0 ? ` (৳${Number(c.cost).toFixed(0)})` : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {addrFields.area && (
                    <div>
                      <label className="mb-1 block text-xs font-bold">
                        {tr("Area / Thana")}
                      </label>
                      <Select value={areaId} disabled={!cityId} onChange={(e) => setAreaId(e.target.value)}>
                        <option value="">
                          {!cityId
                            ? tr("Select City First")
                            : areas.length === 0
                              ? tr("Standard City Delivery")
                              : tr("Select Area / Thana")}
                        </option>
                        {areas.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                            {isAreaWise && Number(a.cost || 0) > 0 ? ` (৳${Number(a.cost).toFixed(0)})` : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  {addrFields.postal_code && (
                    <div>
                      <label className="mb-1 block text-xs font-bold">{tr("Postal Code")}</label>
                      <Input value={guest.postal_code} onChange={(e) => setGuest({ ...guest, postal_code: e.target.value })} />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold">{tr("Street Address *")}</label>
                    <Input
                      required
                      value={guest.address}
                      onChange={(e) => setGuest({ ...guest, address: e.target.value })}
                      placeholder={
                        tr("House, Road, Block / Full delivery address...")
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* KSA Shipping Provider & Delivery Zone */}
            {(providers.length > 0 || zones.length > 0) && (
              <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base font-extrabold text-[var(--sg-black)]">
                    <Truck className="h-5 w-5 text-[var(--sg-red)]" />
                    <span>{tr("Shipping Provider & Delivery Zone")}</span>
                  </div>
                  {summary.shipping_type && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {summary.shipping_type.replace(/_/g, " ")}
                    </span>
                  )}
                </div>

                {providers.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {providers.map((p) => {
                      const active = shippingProvider === p.code;
                      return (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => setShippingProvider(p.code)}
                          className={`flex items-start justify-between gap-2 rounded-xl border p-3.5 text-start transition cursor-pointer ${
                            active
                              ? "border-[var(--sg-red)] bg-[var(--sg-red)]/5"
                              : "border-[var(--sg-border)] hover:border-[var(--sg-red)]"
                          }`}
                        >
                          <div>
                            <div className="text-xs font-extrabold text-[var(--sg-black)]">{p.name}</div>
                            {p.sandbox && (
                              <span className="mt-1 inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                                {tr("Sandbox")}</span>
                            )}
                          </div>
                          {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--sg-red)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {zones.length > 0 && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[var(--sg-ink)]">
                      {tr("Delivery Zone (Bangladesh / International)")}
                    </label>
                    <Select
                      value={selectedZoneId ? String(selectedZoneId) : ""}
                      onChange={(e) => setSelectedZoneId(e.target.value ? Number(e.target.value) : null)}
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} {z.rate > 0 ? `(${z.rate_formatted})` : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            )}

            {/* Payment Method */}
            <div className="rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-base font-extrabold text-[var(--sg-black)]">
                <CreditCard className="h-5 w-5 text-[var(--sg-red)]" />
                <span>{tr("Payment Method")}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {summary.payment_methods.map((method) => {
                  const selected = paymentOption === method.code;
                  const title = method.name || method.label || method.code.replace(/_/g, " ");
                  return (
                    <button
                      key={method.code}
                      type="button"
                      onClick={() => setPaymentOption(method.code)}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-4 text-start transition cursor-pointer ${
                        selected
                          ? "border-[var(--sg-red)] bg-[var(--sg-red)]/5"
                          : "border-[var(--sg-border)] hover:border-[var(--sg-red)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--sg-ink)]">{title}</div>
                        {method.description && (
                          <div className="mt-1 text-[11px] leading-snug text-[var(--sg-muted)]">{method.description}</div>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {(method.badges || []).map((b) => (
                            <span
                              key={b}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600"
                            >
                              {b}
                            </span>
                          ))}
                          {method.sandbox && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                              {tr("Sandbox")}</span>
                          )}
                        </div>
                      </div>
                      {selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--sg-red)]" />}
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Saudi Bank Transfer Instructions */}
              {activePaymentMethod?.code === "bank_transfer" && activePaymentMethod.bank_details && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-extrabold text-blue-900">
                    <Landmark className="h-4 w-4 text-blue-700" />
                    <span>{tr("Bank Transfer Details (BEFTN / SWIFT)")}</span>
                  </div>
                  <div className="grid gap-1 sm:grid-cols-2 text-blue-950">
                    <div>
                      <span className="font-semibold text-blue-700">{tr("Bank:")}</span> {activePaymentMethod.bank_details.bank_name}
                    </div>
                    <div>
                      <span className="font-semibold text-blue-700">{tr("Beneficiary:")}</span>{" "}
                      {activePaymentMethod.bank_details.beneficiary}
                    </div>
                    <div className="sm:col-span-2 font-mono font-bold">
                      <span className="font-sans font-semibold text-blue-700">{tr("IBAN:")}</span>{" "}
                      {activePaymentMethod.bank_details.iban}
                    </div>
                    {activePaymentMethod.bank_details.account_number && (
                      <div className="sm:col-span-2 font-mono">
                        <span className="font-sans font-semibold text-blue-700">{tr("Account No:")}</span>{" "}
                        {activePaymentMethod.bank_details.account_number}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(paymentOption === "bank_transfer" || paymentOption === "offline_payment") && (
                <div>
                  <label className="mb-1 block text-xs font-bold">
                    {tr("Bank Transfer / Transaction Reference (Optional)")}
                  </label>
                  <Input
                    value={offlineTrxId}
                    onChange={(e) => setOfflineTrxId(e.target.value)}
                    placeholder={tr("e.g. TXN-2026-88412")}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold">
                  {tr("Order Notes / Optional VIN")}
                </label>
                <Textarea
                  rows={2}
                  value={additionalInfo}
                  onChange={(e) => setAdditionalInfo(e.target.value)}
                  placeholder={tr("Optional delivery notes or VIN verification...")}
                />
              </div>
            </div>
          </div>

          {/* Right: Summary */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-[var(--sg-border)] bg-white p-6 space-y-4">
              <h2 className="text-base font-extrabold text-[var(--sg-black)]">
                {tr("Items ({count})", { count: summary.cart.count })}
              </h2>
              <div className="max-h-60 space-y-2.5 overflow-y-auto border-b border-[var(--sg-border)] pb-3">
                {summary.cart.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--sg-ink)]">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="shrink-0 font-bold">{item.line_total_formatted}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--sg-muted)]">{tr("Subtotal")}</span>
                  <span className="font-bold">{summary.cart.summary.subtotal_formatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--sg-muted)]">
                    {tr("Tax")}
                    {(summary.cart.summary as unknown as { tax_included?: boolean }).tax_included
                      ? ` (${tr("included")})`
                      : ""}
                  </span>
                  <span className="font-bold">{summary.cart.summary.tax_formatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--sg-muted)]">{tr("Shipping")}</span>
                  <span className="font-bold">
                    {computedShipping > 0 ? formatCurrency(computedShipping, currencySymbol) : tr("Free")}
                  </span>
                </div>
                {summary.cart.summary.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{tr("Discount")}</span>
                    <span className="font-bold">-{summary.cart.summary.discount_formatted}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--sg-border)] pt-3 text-base font-extrabold">
                  <span>{tr("Total Due")}</span>
                  <span className="text-[var(--sg-red)]">{formatCurrency(computedGrandTotal, currencySymbol)}</span>
                </div>
              </div>

              <Button type="submit" disabled={placing} size="lg" className="w-full">
                <ShieldCheck className="h-4 w-4" />
                {placing
                  ? tr("Placing Order...")
                  : tr("Place Order Now")}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
