"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  GitCompareArrows,
  Heart,
  Minus,
  Moon,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import type { ApiResponse, CartPayload, ProductCardItem } from "@/types";
import type { ProductCardImageStyle, ProductCardTheme } from "./ProductCard3D";
import { tr } from "@/lib/i18n";

export interface Demo3DProduct {
  id: string;
  productId?: number;
  minQty?: number;
  brand: string;
  name: string;
  price: number;
  stock: number;
  image: string;
  cutoutImage: string;
  href?: string;
}

const EMPTY_CART_ITEMS: CartPayload["items"] = [];

export const DEMO_3D_PRODUCTS: Demo3DProduct[] = [];

interface RealShowcaseItem {
  key: string;
  productId?: number;
  minQty: number;
  brand: string;
  name: string;
  slug?: string;
  image: string;
  price: number;
  comparePrice?: number | null;
  formattedPrice?: string;
  formattedComparePrice?: string;
  discountBadge?: string | null;
  stock: number;
  rating?: number;
}

function Real3DShowcaseCard({
  item,
  theme,
  qty,
  wishlisted,
  compared,
  busy,
  onAdd,
  onQtyChange,
  onToggleWishlist,
  onToggleCompare,
  currencySymbol,
}: {
  item: RealShowcaseItem;
  theme: ProductCardTheme;
  qty: number;
  wishlisted: boolean;
  compared: boolean;
  busy: boolean;
  onAdd: () => void;
  onQtyChange: (nextQty: number) => void;
  onToggleWishlist: () => void;
  onToggleCompare: () => void;
  currencySymbol: string;
}) {
  const prefersReduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  const isDark = theme === "dark";

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 14; // max +/- 7deg
    const rx = (0.5 - py) * 14;
    setTilt({ rx, ry, gx: px * 100, gy: py * 100, hovered: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  const productHref = item.slug ? `/product/${item.slug}` : "/search";
  const displayPrice =
    item.formattedPrice || `${currencySymbol}${Number(item.price || 0).toLocaleString()}`;

  return (
    <div style={{ perspective: 1100 }} className="h-full">
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: prefersReduced
            ? undefined
            : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(0)`,
          transformStyle: "preserve-3d",
          transition: tilt.hovered
            ? "transform 110ms cubic-bezier(0.23,1,0.32,1), box-shadow 220ms ease"
            : "transform 480ms cubic-bezier(0.23,1,0.32,1), box-shadow 300ms ease",
        }}
        className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border p-3.5 ${
          isDark
            ? "border-white/10 bg-[#141726]/95 text-white shadow-[0_22px_50px_-18px_rgba(0,0,0,0.75)] hover:border-indigo-400/40"
            : "border-slate-200/90 bg-white text-slate-950 shadow-[0_18px_40px_-18px_rgba(15,23,42,0.16)] hover:border-slate-300"
        }`}
      >
        {/* Dynamic Specular Sheen */}
        {!prefersReduced && (
          <div
            className="pointer-events-none absolute inset-0 rounded-3xl transition-opacity duration-300"
            style={{
              opacity: tilt.hovered ? 1 : 0,
              background: isDark
                ? `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(129,140,248,0.20), transparent 65%)`
                : `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(99,102,241,0.12), transparent 65%)`,
            }}
          />
        )}

        {/* Real Product Photography Pedestal */}
        <div
          className={`relative aspect-[4/4] w-full overflow-hidden rounded-2xl ${
            isDark
              ? "bg-gradient-to-b from-white/[0.06] to-white/[0.02] ring-1 ring-white/10"
              : "bg-slate-50 ring-1 ring-slate-200/70"
          }`}
        >
          <Link href={productHref} className="block h-full w-full">
            {item.image ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={item.image}
                alt={item.name}
                loading="lazy"
                style={{
                  transform: tilt.hovered && !prefersReduced ? "scale(1.07) translateY(-4px)" : "scale(1)",
                }}
                className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <ShoppingBag className="h-10 w-10 opacity-40" />
              </div>
            )}
          </Link>

          {/* Discount / Featured Badge */}
          {item.discountBadge && (
            <span className="pointer-events-none absolute start-2.5 top-2.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm">
              {item.discountBadge}
            </span>
          )}

          {/* Wishlist & Compare Floating Pills */}
          <div className="absolute end-2.5 top-2.5 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleWishlist();
              }}
              aria-label={tr("Toggle wishlist")}
              className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-[0.93] cursor-pointer ${
                wishlisted
                  ? "border-rose-500 bg-rose-500 text-white"
                  : isDark
                    ? "border-white/15 bg-slate-950/65 text-white/90 hover:border-white/40 hover:bg-slate-900"
                    : "border-slate-200 bg-white/90 text-slate-700 hover:border-slate-900 hover:text-slate-950"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${wishlisted ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleCompare();
              }}
              aria-label={tr("Toggle compare")}
              className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-[0.93] cursor-pointer ${
                compared
                  ? "border-indigo-500 bg-indigo-500 text-white"
                  : isDark
                    ? "border-white/15 bg-slate-950/65 text-white/90 hover:border-white/40 hover:bg-slate-900"
                    : "border-slate-200 bg-white/90 text-slate-700 hover:border-slate-900 hover:text-slate-950"
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Product Metadata & Live Cart Controls */}
        <div className="relative z-10 mt-3.5 flex flex-1 flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate text-[11px] font-bold uppercase tracking-wider ${
                  isDark ? "text-indigo-300/90" : "text-indigo-600"
                }`}
              >
                {item.brand}
              </span>
              {typeof item.rating === "number" && item.rating > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-400">
                  <Star className="h-3 w-3 fill-current" />
                  <span>{item.rating.toFixed(1)}</span>
                </span>
              )}
            </div>

            <Link
              href={productHref}
              className={`mt-1 line-clamp-2 block text-sm font-extrabold leading-snug transition hover:underline ${
                isDark ? "text-white" : "text-slate-950"
              }`}
            >
              {item.name}
            </Link>

            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  item.stock > 0 ? "bg-emerald-400" : "bg-rose-400"
                }`}
              />
              <span className={isDark ? "text-emerald-300/90" : "text-emerald-700"}>
                {item.stock > 0
                  ? tr("In stock ({n})", { n: item.stock })
                  : tr("Out of stock")}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex items-baseline gap-2">
              <span className={`text-lg font-black tabular-nums ${isDark ? "text-white" : "text-slate-950"}`}>
                {displayPrice}
              </span>
              {item.comparePrice && item.comparePrice > item.price && (
                <span className={`text-xs font-semibold line-through tabular-nums ${isDark ? "text-slate-400" : "text-slate-400"}`}>
                  {item.formattedComparePrice || `${currencySymbol}${Number(item.comparePrice).toLocaleString()}`}
                </span>
              )}
            </div>

            {qty > 0 ? (
              <div
                className={`flex h-10 items-center justify-between rounded-xl border px-1.5 ${
                  isDark
                    ? "border-white/15 bg-white/10 text-white"
                    : "border-slate-900 bg-slate-950 text-white"
                }`}
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onQtyChange(qty - 1)}
                  aria-label={tr("Decrease quantity")}
                  className="flex h-7 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-black tabular-nums">{qty}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onQtyChange(qty + 1)}
                  aria-label={tr("Increase quantity")}
                  className="flex h-7 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy || item.stock <= 0}
                onClick={onAdd}
                className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-50 cursor-pointer ${
                  isDark
                    ? "bg-white text-slate-950 hover:bg-slate-100"
                    : "bg-slate-950 text-white hover:bg-slate-800"
                }`}
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{tr("Add to cart")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProductCard3DDemoProps {
  products?: Demo3DProduct[];
  catalogProducts?: ProductCardItem[];
  defaultTheme?: ProductCardTheme;
  defaultImageStyle?: ProductCardImageStyle;
  badge?: string;
  title?: string;
  subtitle?: string;
  limit?: number;
  showThemeToggle?: boolean;
  ctaLabel?: string;
  ctaUrl?: string;
}

export function ProductCard3DDemo({
  catalogProducts = [],
  defaultTheme = "dark",
  badge = tr("CURATED FLAGSHIP PICKS"),
  title = tr("3D Product Showcase"),
  subtitle = tr("Interactive real-catalog showcase — hover any product to inspect in 3D depth"),
  limit = 5,
  showThemeToggle = true,
  ctaLabel = tr("Explore Full Catalog"),
  ctaUrl = "/search",
}: ProductCard3DDemoProps) {
  const [theme, setTheme] = useState<ProductCardTheme>(defaultTheme);
  const [fetchedCatalog, setFetchedCatalog] = useState<ProductCardItem[]>([]);
  const [wishlistedIds, setWishlistedIds] = useState<number[]>([]);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [optimisticQty, setOptimisticQty] = useState<Record<number, number | undefined>>({});
  const prefersReduced = useReducedMotion();

  const { user, bootstrap } = useApp();
  const currencySymbol = bootstrap?.currency?.symbol || "৳";
  const addItem = useCartStore((s) => s.addItem);
  const updateItem = useCartStore((s) => s.updateItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const cart = useCartStore((s) => s.cart);
  const cartItems = cart?.items ?? EMPTY_CART_ITEMS;

  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);

  useEffect(() => {
    setTheme(defaultTheme);
  }, [defaultTheme]);

  useEffect(() => {
    if (catalogProducts.length >= limit) return;
    let cancelled = false;
    apiClient
      .get<ApiResponse<{ data?: ProductCardItem[] } | ProductCardItem[]>>("/products", {
        params: { per_page: Math.max(12, limit) },
      })
      .then((res) => {
        if (cancelled || !res.data.success) return;
        const payload = res.data.data;
        const list = Array.isArray(payload) ? payload : payload?.data ?? [];
        if (list.length > 0) setFetchedCatalog(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [catalogProducts.length, limit]);

  const showcaseItems = useMemo<RealShowcaseItem[]>(() => {
    const seen = new Set<number>();
    const combined: ProductCardItem[] = [];
    for (const p of [...catalogProducts, ...fetchedCatalog]) {
      if (!p || typeof p.id !== "number" || seen.has(p.id)) continue;
      seen.add(p.id);
      combined.push(p);
      if (combined.length >= limit) break;
    }

    return combined.map((p) => {
      const price = Number(p.price ?? 0);
      const compare = p.has_discount && p.old_price && p.old_price > price ? Number(p.old_price) : null;
      const pct =
        p.discount_pct && p.discount_pct > 0
          ? Math.round(p.discount_pct)
          : compare
            ? Math.round(((compare - price) / compare) * 100)
            : 0;
      const stockCount =
        typeof p.total_qty === "number"
          ? p.total_qty
          : p.in_stock === false
            ? 0
            : 25;
      return {
        key: String(p.id),
        productId: p.id,
        minQty: Math.max(1, Number(p.min_qty || 1)),
        brand: p.brand?.name || tr("Official Store"),
        name: p.name,
        slug: p.slug,
        image: p.thumbnail || "",
        price,
        comparePrice: compare,
        formattedPrice: p.price_formatted || undefined,
        formattedComparePrice: p.old_price_formatted || undefined,
        discountBadge: pct > 0 ? `-${pct}%` : null,
        stock: stockCount,
        rating: typeof p.rating === "number" ? p.rating : undefined,
      };
    });
  }, [catalogProducts, fetchedCatalog, limit]);

  const getCartInfo = (productId?: number) => {
    if (!productId) return { qty: 0, cartId: undefined as number | undefined };
    const found = cartItems.find((ci) => ci.product_id === productId);
    const optimistic = optimisticQty[productId];
    return {
      qty: optimistic !== undefined ? optimistic : found?.quantity ?? 0,
      cartId: found?.id,
    };
  };

  const handleAdd = async (item: RealShowcaseItem) => {
    if (!item.productId) return;
    setBusyProductId(item.productId);
    setOptimisticQty((prev) => ({ ...prev, [item.productId!]: item.minQty }));
    try {
      await addItem(item.productId, item.minQty);
    } finally {
      setOptimisticQty((prev) => ({ ...prev, [item.productId!]: undefined }));
      setBusyProductId(null);
    }
  };

  const handleQtyChange = async (item: RealShowcaseItem, nextQty: number) => {
    if (!item.productId) return;
    const { cartId } = getCartInfo(item.productId);
    setBusyProductId(item.productId);
    setOptimisticQty((prev) => ({ ...prev, [item.productId!]: Math.max(0, nextQty) }));
    try {
      if (nextQty <= 0 && cartId) {
        await removeItem(cartId);
      } else if (cartId) {
        await updateItem(cartId, nextQty);
      } else if (nextQty > 0) {
        await addItem(item.productId, nextQty);
      }
    } finally {
      setOptimisticQty((prev) => ({ ...prev, [item.productId!]: undefined }));
      setBusyProductId(null);
    }
  };

  const handleWishlist = async (productId?: number) => {
    if (!productId) return;
    if (!user) {
      setWishlistedIds((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
      return;
    }
    const added = await toggleWishlist(productId, Boolean(user));
    setWishlistedIds((prev) =>
      added
        ? prev.includes(productId)
          ? prev
          : [...prev, productId]
        : prev.filter((id) => id !== productId)
    );
  };

  if (showcaseItems.length === 0) return null;
  const isDark = theme === "dark";

  return (
    <section
      aria-label={title}
      className={`relative overflow-hidden py-14 sm:py-16 transition-colors duration-300 ${
        isDark
          ? "bg-[#090B12] text-white"
          : "border-y border-slate-200/80 bg-gradient-to-b from-slate-50 to-white text-slate-950"
      }`}
    >
      {/* Subtle Ambient Studio Glow */}
      {isDark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.18),transparent_70%)]"
        />
      )}

      <div className="sg-container relative z-10">
        {/* Header Bar */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            {badge && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest ${
                  isDark
                    ? "border border-indigo-400/25 bg-indigo-500/15 text-indigo-300"
                    : "border border-indigo-200 bg-indigo-50 text-indigo-700"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {badge}
              </span>
            )}
            <h2 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
            {subtitle && (
              <p className={`mt-1 text-xs sm:text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {showThemeToggle && (
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-bold transition active:scale-[0.97] cursor-pointer ${
                  isDark
                    ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-400"
                }`}
              >
                {isDark ? <Moon className="h-3.5 w-3.5 text-indigo-300" /> : <Sun className="h-3.5 w-3.5 text-amber-500" />}
                <span>{isDark ? tr("Dark stage") : tr("Light stage")}</span>
              </button>
            )}

            {ctaLabel && (
              <Link
                href={ctaUrl || "/search"}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold transition active:scale-[0.97] ${
                  isDark
                    ? "bg-white text-slate-950 hover:bg-slate-100"
                    : "bg-slate-950 text-white hover:bg-slate-800"
                }`}
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            )}
          </div>
        </div>

        {/* Real 3D Product Grid */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 18 }}
          whileInView={prefersReduced ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
          className={`grid gap-4 sm:grid-cols-2 md:grid-cols-3 ${
            showcaseItems.length <= 4 ? "lg:grid-cols-4" : "lg:grid-cols-5"
          }`}
        >
          {showcaseItems.map((item) => {
            const { qty } = getCartInfo(item.productId);
            const wishlisted = Boolean(item.productId && wishlistedIds.includes(item.productId));
            const compared = Boolean(item.productId && compareIds.includes(item.productId));
            return (
              <Real3DShowcaseCard
                key={item.key}
                item={item}
                theme={theme}
                qty={qty}
                wishlisted={wishlisted}
                compared={compared}
                busy={busyProductId === item.productId}
                onAdd={() => void handleAdd(item)}
                onQtyChange={(n) => void handleQtyChange(item, n)}
                onToggleWishlist={() => void handleWishlist(item.productId)}
                onToggleCompare={() => item.productId && void toggleCompare(item.productId)}
                currencySymbol={currencySymbol}
              />
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
