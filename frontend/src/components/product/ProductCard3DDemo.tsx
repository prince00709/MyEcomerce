"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Layers, Moon, Sparkles, Sun } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useApp } from "@/providers/AppProviders";
import { useCartStore } from "@/stores/useCartStore";
import { useAppStore } from "@/stores/useAppStore";
import type { ApiResponse, CartPayload, ProductCardItem } from "@/types";
import {
  ProductCard,
  type ProductCardImageStyle,
  type ProductCardTheme,
} from "./ProductCard3D";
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

export const DEMO_3D_PRODUCTS: Demo3DProduct[] = [
  {
    id: "samsung-s25-ultra",
    brand: "Samsung",
    get name() { return tr("Samsung Galaxy S25 Ultra 512GB 5G"); },
    price: 142000,
    stock: 30,
    image:
      "https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=900&q=80",
    cutoutImage: "/images/cutouts/galaxy-s25-ultra.svg",
  },
  {
    id: "bose-qc-ultra",
    brand: "Bose",
    get name() { return tr("Bose QuietComfort Ultra Bluetooth Earbuds"); },
    price: 29900,
    stock: 60,
    image:
      "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80",
    cutoutImage: "/images/cutouts/bose-earbuds.svg",
  },
  {
    id: "sony-wh-1000xm5",
    brand: "Sony",
    get name() { return tr("Sony WH-1000XM5 Wireless Noise Canceling Headphones"); },
    price: 38500,
    stock: 45,
    image:
      "https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80",
    cutoutImage: "/images/cutouts/sony-headphones.svg",
  },
  {
    id: "apple-watch-s10",
    brand: "Apple",
    get name() { return tr("Apple Watch Series 10 GPS 46mm Aluminum"); },
    price: 54000,
    stock: 32,
    image:
      "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80",
    cutoutImage: "/images/cutouts/apple-watch.svg",
  },
  {
    id: "zara-trench-coat",
    brand: "Zara",
    get name() { return tr("Zara Minimalist Cotton Oversized Trench Coat"); },
    price: 9400,
    stock: 42,
    image:
      "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80",
    cutoutImage: "/images/cutouts/trench-coat.svg",
  },
];

interface ProductCard3DDemoProps {
  products?: Demo3DProduct[];
  catalogProducts?: ProductCardItem[];
  defaultTheme?: ProductCardTheme;
  defaultImageStyle?: ProductCardImageStyle;
  title?: string;
}

export function ProductCard3DDemo({
  products = DEMO_3D_PRODUCTS,
  catalogProducts = [],
  defaultTheme = "dark",
  defaultImageStyle = "pop-out",
  title = tr("3D Product Showcase"),
}: ProductCard3DDemoProps) {
  const [theme, setTheme] = useState<ProductCardTheme>(defaultTheme);
  const [imageStyle, setImageStyle] = useState<ProductCardImageStyle>(defaultImageStyle);
  const [fetchedCatalog, setFetchedCatalog] = useState<ProductCardItem[]>([]);
  const [wishlistedIds, setWishlistedIds] = useState<number[]>([]);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [optimisticQty, setOptimisticQty] = useState<Record<number, number | undefined>>({});

  const { user } = useApp();
  const addItem = useCartStore((s) => s.addItem);
  const updateItem = useCartStore((s) => s.updateItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const cart = useCartStore((s) => s.cart);
  const cartItems = cart?.items ?? EMPTY_CART_ITEMS;

  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompare = useAppStore((s) => s.toggleCompare);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);

  useEffect(() => {
    if (catalogProducts.length > 0) return;
    let cancelled = false;
    apiClient
      .get<ApiResponse<{ data?: ProductCardItem[] } | ProductCardItem[]>>("/products", {
        params: { per_page: 24 },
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
  }, [catalogProducts.length]);

  const effectiveCatalog = catalogProducts.length > 0 ? catalogProducts : fetchedCatalog;

  const resolvedProducts = useMemo(() => {
    if (!effectiveCatalog.length) return products;

    const usedIds = new Set<number>();
    return products.map((demo, idx) => {
      const needle = demo.name.toLowerCase();
      const brandNeedle = demo.brand.toLowerCase();
      const matched =
        effectiveCatalog.find((cp) => cp.name.toLowerCase() === needle && !usedIds.has(cp.id)) ||
        effectiveCatalog.find(
          (cp) =>
            (cp.name.toLowerCase().includes(brandNeedle) ||
              cp.brand?.name?.toLowerCase() === brandNeedle) &&
            !usedIds.has(cp.id)
        ) ||
        effectiveCatalog.find((cp) => !usedIds.has(cp.id)) ||
        effectiveCatalog[idx % effectiveCatalog.length];

      if (!matched) return demo;
      usedIds.add(matched.id);
      return {
        ...demo,
        productId: matched.id,
        minQty: Math.max(1, matched.min_qty ?? 1),
        href: `/product/${matched.slug}`,
        stock: Math.max(1, matched.total_qty ?? demo.stock),
      };
    });
  }, [products, effectiveCatalog]);

  const isDark = theme === "dark";
  const isFloating = imageStyle === "floating";
  const reducedMotion = useReducedMotion();

  return (
    <section
      aria-label={title}
      className="min-h-screen w-full flex flex-col justify-center py-12 sm:py-16 font-[var(--font-jakarta),'Plus_Jakarta_Sans',sans-serif] transition-colors duration-400"
      style={{
        backgroundColor: isDark ? "#08090D" : "#ECEEF3",
      }}
    >
      <div className="sg-container">
        {/* Header + Two Accessible Toggle Switches */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2
            className={`text-xl sm:text-2xl font-extrabold tracking-[-0.02em] transition-colors duration-400 ${
              isDark ? "text-white" : "text-[#111318]"
            }`}
          >
            {title}
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={!isDark}
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-bold transition-all duration-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9321F] ${
                isDark
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/12"
                  : "border-slate-900/12 bg-white text-[#111318] shadow-xs hover:bg-slate-50"
              }`}
            >
              {isDark ? (
                <Moon className="h-4 w-4 text-violet-300" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              <span>{isDark ? tr("Dark mode") : tr("Light mode")}</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-300 ${
                  !isDark ? "bg-[#C9321F]" : "bg-white/20"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-300 ${
                    !isDark ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isFloating}
              onClick={() =>
                setImageStyle((s) => (s === "pop-out" ? "floating" : "pop-out"))
              }
              className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-bold transition-all duration-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9321F] ${
                isDark
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/12"
                  : "border-slate-900/12 bg-white text-[#111318] shadow-xs hover:bg-slate-50"
              }`}
            >
              {isFloating ? (
                <Layers className="h-4 w-4 text-[#C9321F]" />
              ) : (
                <Sparkles className="h-4 w-4 text-violet-400" />
              )}
              <span>{isFloating ? tr("3D floating") : tr("3D pop-out")}</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-300 ${
                  isFloating ? "bg-[#C9321F]" : isDark ? "bg-white/20" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-300 ${
                    isFloating ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* 5 columns on desktop, 2 columns on mobile; equal card heights */}
        <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-5 items-stretch">
          {resolvedProducts.map((item, idx) => {
            const realId = item.productId;
            const liveCartItem = realId
              ? cartItems.find((ci) => ci.product_id === realId)
              : undefined;
            const displayedQty = realId
              ? optimisticQty[realId] !== undefined
                ? optimisticQty[realId]!
                : liveCartItem?.quantity ?? 0
              : undefined;

            return (
              <motion.div
                key={item.id}
                initial={reducedMotion ? false : { opacity: 0, y: 48, scale: 0.94 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.64,
                  delay: idx * 0.075,
                  ease: [0.23, 1, 0.32, 1],
                }}
                className="h-full"
              >
                <ProductCard
                  image={item.image}
                  cutoutImage={item.cutoutImage}
                  brand={item.brand}
                  name={item.name}
                  price={item.price}
                  stock={item.stock}
                  imageStyle={imageStyle}
                  theme={theme}
                  href={item.href}
                  isMutating={realId !== undefined && busyProductId === realId}
                  quantity={displayedQty}
                  onQuantityChange={async (nextQty) => {
                    let targetId = realId;
                    let minQ = item.minQty ?? 1;

                    // On-demand fallback: if catalogProducts wasn't loaded yet, resolve a real DB product immediately
                    if (!targetId) {
                      try {
                        const res = await apiClient.get<
                          ApiResponse<{ data?: ProductCardItem[] } | ProductCardItem[]>
                        >("/products", { params: { per_page: 24 } });
                        const payload = res.data.data;
                        const list = Array.isArray(payload) ? payload : payload?.data ?? [];
                        if (list.length > 0) {
                          setFetchedCatalog(list);
                          const pick =
                            list.find((p) =>
                              p.name.toLowerCase().includes(item.brand.toLowerCase())
                            ) || list[idx % list.length];
                          targetId = pick.id;
                          minQ = Math.max(1, pick.min_qty ?? 1);
                        }
                      } catch {
                        // handled below
                      }
                    }

                    if (!targetId) return;
                    const existingItem = cartItems.find((ci) => ci.product_id === targetId);
                    setBusyProductId(targetId);
                    try {
                      if (!existingItem && nextQty > 0) {
                        const addQty = Math.max(nextQty, minQ);
                        setOptimisticQty((prev) => ({ ...prev, [targetId!]: addQty }));
                        const ok = await addItem(targetId, addQty, "", true, {
                          image: item.image,
                        });
                        if (!ok) {
                          setOptimisticQty((prev) => ({ ...prev, [targetId!]: undefined }));
                        }
                      } else if (existingItem && nextQty < minQ) {
                        setOptimisticQty((prev) => ({ ...prev, [targetId!]: 0 }));
                        await removeItem(existingItem.id, { image: item.image });
                      } else if (existingItem && nextQty > 0) {
                        setOptimisticQty((prev) => ({ ...prev, [targetId!]: nextQty }));
                        await updateItem(existingItem.id, nextQty);
                      }
                    } finally {
                      setOptimisticQty((prev) => ({ ...prev, [targetId!]: undefined }));
                      setBusyProductId(null);
                    }
                  }}
                  wishlisted={realId ? wishlistedIds.includes(realId) : undefined}
                  onToggleWishlist={
                    realId
                      ? () => {
                          void toggleWishlist(realId, Boolean(user)).then((inWishlist) => {
                            if (user) {
                              setWishlistedIds((prev) =>
                                inWishlist
                                  ? Array.from(new Set([...prev, realId]))
                                  : prev.filter((id) => id !== realId)
                              );
                            }
                          });
                        }
                      : undefined
                  }
                  compared={realId ? compareIds.includes(realId) : undefined}
                  onToggleCompare={realId ? () => void toggleCompare(realId) : undefined}
                />
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
