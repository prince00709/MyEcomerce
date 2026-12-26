"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Heart } from "lucide-react";
import { AddToCartButton } from "./AddToCartButton";
import { tr, formatLocaleNumber } from "@/lib/i18n";

export type ProductCardImageStyle = "pop-out" | "floating";
export type ProductCardTheme = "light" | "dark";

export interface ProductCardProps {
  /** Full product photo used in "floating" style (and fallback for pop-out) */
  image: string;
  /** Transparent PNG/SVG cutout used in "pop-out" style */
  cutoutImage?: string;
  brand: string;
  name: string;
  /** Price in BDT (e.g. 142000 -> ৳142,000) */
  price: number;
  /** Available inventory count */
  stock: number;
  /** Image presentation mode (default: "pop-out") */
  imageStyle?: ProductCardImageStyle;
  /** Visual surface theme (default: "dark") */
  theme?: ProductCardTheme;
  /** Optional product detail route */
  href?: string;
  /** Optional controlled cart quantity */
  quantity?: number;
  isMutating?: boolean;
  onQuantityChange?: (nextQuantity: number) => void;
  /** Optional controlled wishlist state */
  wishlisted?: boolean;
  onToggleWishlist?: () => void;
  /** Optional controlled compare state */
  compared?: boolean;
  onToggleCompare?: () => void;
}

function formatBdt(amount: number): string {
  return `৳${formatLocaleNumber(Math.max(0, Math.round(amount)), { maximumFractionDigits: 0 })}`;
}

export function ProductCard({
  image,
  cutoutImage,
  brand,
  name,
  price,
  stock,
  imageStyle = "pop-out",
  theme = "dark",
  href,
  quantity: controlledQty,
  isMutating = false,
  onQuantityChange,
  wishlisted: controlledWishlisted,
  onToggleWishlist,
  compared: controlledCompared,
  onToggleCompare,
}: ProductCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [internalQty, setInternalQty] = useState(0);
  const [internalWishlisted, setInternalWishlisted] = useState(false);
  const [internalCompared, setInternalCompared] = useState(false);
  const [tiltDisabled, setTiltDisabled] = useState(false);

  const qty = controlledQty !== undefined ? controlledQty : internalQty;
  const wishlisted = controlledWishlisted !== undefined ? controlledWishlisted : internalWishlisted;
  const compared = controlledCompared !== undefined ? controlledCompared : internalCompared;

  const isDark = theme === "dark";
  const isPopOut = imageStyle === "pop-out";
  const inStock = stock > 0;

  // Disable 3D tilt on touch/coarse pointer devices and when reduced motion is preferred
  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarseMedia = window.matchMedia("(hover: none), (pointer: coarse)");
    const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

    const sync = () => {
      const disabled = coarseMedia.matches || motionMedia.matches;
      setTiltDisabled(disabled);
      if (disabled && cardRef.current) {
        cardRef.current.style.transform = "none";
      }
    };

    sync();
    coarseMedia.addEventListener("change", sync);
    motionMedia.addEventListener("change", sync);
    return () => {
      coarseMedia.removeEventListener("change", sync);
      motionMedia.removeEventListener("change", sync);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const updateQty = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(Math.max(1, stock), next));
      if (onQuantityChange) {
        onQuantityChange(clamped);
      } else {
        setInternalQty(clamped);
      }
    },
    [onQuantityChange, stock]
  );

  const handleToggleWishlist = useCallback(() => {
    if (onToggleWishlist) {
      onToggleWishlist();
    } else {
      setInternalWishlisted((prev) => !prev);
    }
  }, [onToggleWishlist]);

  const handleToggleCompare = useCallback(() => {
    if (onToggleCompare) {
      onToggleCompare();
    } else {
      setInternalCompared((prev) => !prev);
    }
  }, [onToggleCompare]);

  // Zero-re-render DOM-direct 3D tilt via requestAnimationFrame (buttons never drop clicks!)
  const handlePointerMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (tiltDisabled || !cardRef.current) return;
      const target = e.target as HTMLElement | null;
      // Pause tilt subtly when hovering directly over interactive buttons so clicks are rock-solid
      if (target?.closest("button")) return;

      const rect = cardRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const MAX_DEG = 8;
      const ry = Math.max(-MAX_DEG, Math.min(MAX_DEG, nx * MAX_DEG));
      const rx = Math.max(-MAX_DEG, Math.min(MAX_DEG, -ny * MAX_DEG));

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        if (cardRef.current) {
          cardRef.current.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        }
        if (mediaRef.current) {
          mediaRef.current.style.transform = "translateZ(56px) translateY(-4px)";
        }
      });
    },
    [tiltDisabled]
  );

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (cardRef.current) {
        cardRef.current.style.transform = "rotateX(0deg) rotateY(0deg)";
      }
      if (mediaRef.current) {
        mediaRef.current.style.transform = tiltDisabled ? "none" : "translateZ(40px)";
      }
    });
  }, [tiltDisabled]);

  const cardSurfaceStyle: React.CSSProperties = isDark
    ? {
        background: "linear-gradient(165deg, #21283F 0%, #141827 52%, #0D1019 100%)",
        boxShadow:
          "0 20px 42px -14px rgba(0, 0, 0, 0.68), 0 6px 16px -6px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
        borderColor: "rgba(255, 255, 255, 0.10)",
      }
    : {
        background: "linear-gradient(180deg, #FFFFFF 0%, #FAFBFD 100%)",
        boxShadow:
          "0 18px 36px -16px rgba(15, 23, 42, 0.15), 0 4px 12px -4px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 1)",
        borderColor: "rgba(15, 23, 42, 0.07)",
      };

  const titleNode = (
    <h3
      className={`line-clamp-2 min-h-[2.65rem] text-[15px] font-bold leading-[1.32] tracking-[-0.015em] transition-colors duration-400 ${
        isDark ? "text-white" : "text-[#111318]"
      }`}
    >
      {name}
    </h3>
  );

  return (
    <div
      className={`h-full font-[var(--font-jakarta),'Plus_Jakarta_Sans',sans-serif] transition-[padding] duration-400 ease-out ${
        isPopOut ? "pt-12 sm:pt-14" : "pt-0"
      }`}
      style={{ perspective: "1100px" }}
    >
      <article
        ref={cardRef}
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
        className="relative flex h-full flex-col rounded-[28px] border overflow-visible will-change-transform select-none"
        style={{
          ...cardSurfaceStyle,
          transformStyle: "preserve-3d",
          transition:
            "transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), background 0.4s ease, box-shadow 0.4s ease, border-color 0.4s ease",
        }}
      >
        {/* Top-edge subtle highlight sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-5 top-0 h-px rounded-full transition-opacity duration-400"
          style={{
            background: isDark
              ? "linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)"
              : "linear-gradient(90deg, transparent, rgba(255,255,255,0.95), transparent)",
          }}
        />

        {/* Top-right Wishlist & Compare buttons (44x44px, frontmost Z layer, rock-solid clicks) */}
        <div
          className="absolute right-3 top-3 z-50 flex flex-col gap-2 pointer-events-auto"
          style={{
            transform: tiltDisabled ? "none" : "translateZ(88px)",
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleToggleWishlist();
            }}
            aria-label={wishlisted ? tr("Remove {name} from wishlist", { name: name }) : tr("Add {name} to wishlist", { name: name })}
            aria-pressed={wishlisted}
            className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 cursor-pointer active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9321F] ${
              wishlisted
                ? "border-[#C9321F] bg-[#C9321F] text-white shadow-[0_6px_16px_rgba(201,50,31,0.45)]"
                : isDark
                  ? "border-white/15 bg-[#121625]/85 text-white/95 hover:border-white/40 hover:bg-[#1B2138]"
                  : "border-slate-900/10 bg-white/95 text-[#181B22] shadow-sm hover:border-slate-900/25 hover:bg-white"
            }`}
          >
            <Heart className={`h-[18px] w-[18px] ${wishlisted ? "fill-current" : ""}`} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleToggleCompare();
            }}
            aria-label={compared ? tr("Remove {name} from compare", { name: name }) : tr("Add {name} to compare", { name: name })}
            aria-pressed={compared}
            className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 cursor-pointer active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9321F] ${
              compared
                ? "border-[#C9321F] bg-[#C9321F] text-white shadow-[0_6px_16px_rgba(201,50,31,0.45)]"
                : isDark
                  ? "border-white/15 bg-[#121625]/85 text-white/95 hover:border-white/40 hover:bg-[#1B2138]"
                  : "border-slate-900/10 bg-white/95 text-[#181B22] shadow-sm hover:border-slate-900/25 hover:bg-white"
            }`}
          >
            <ArrowLeftRight className="h-[17px] w-[17px]" />
          </button>
        </div>

        {/* Media Stage (Front 3D Layer — pointer-events-none so buttons are never intercepted) */}
        <div
          ref={mediaRef}
          className={`pointer-events-none relative px-3.5 transition-all duration-400 ${
            isPopOut ? "pt-0 pb-2" : "pt-3.5 pb-1"
          }`}
          style={{
            transformStyle: "preserve-3d",
            transform: tiltDisabled ? "none" : "translateZ(40px)",
            transition: "transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), padding 0.4s ease",
          }}
        >
          {isPopOut ? (
            <div className="relative flex h-[176px] sm:h-[196px] items-end justify-center overflow-visible">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-400"
                style={{
                  background: isDark
                    ? "radial-gradient(circle, rgba(139, 92, 246, 0.42) 0%, rgba(99, 102, 241, 0.16) 46%, transparent 72%)"
                    : "radial-gradient(circle, rgba(139, 92, 246, 0.28) 0%, rgba(167, 139, 250, 0.12) 48%, transparent 74%)",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-1/2 h-5 w-32 -translate-x-1/2 rounded-full blur-md"
                style={{
                  background: isDark ? "rgba(0, 0, 0, 0.72)" : "rgba(15, 23, 42, 0.24)",
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={cutoutImage || image}
                alt={name}
                loading="lazy"
                draggable={false}
                className="relative z-10 -mt-14 sm:-mt-16 max-h-[224px] sm:max-h-[246px] w-auto max-w-[92%] object-contain"
                style={{
                  filter: isDark
                    ? "drop-shadow(0 22px 24px rgba(0, 0, 0, 0.62))"
                    : "drop-shadow(0 20px 22px rgba(15, 23, 42, 0.26))",
                }}
              />
            </div>
          ) : (
            <div
              className="relative aspect-[4/3.6] w-full overflow-hidden rounded-[18px] transition-all duration-400"
              style={{
                boxShadow: isDark
                  ? "0 20px 36px -12px rgba(0, 0, 0, 0.75), 0 6px 14px -4px rgba(0, 0, 0, 0.5)"
                  : "0 18px 32px -12px rgba(15, 23, 42, 0.25), 0 6px 12px -4px rgba(15, 23, 42, 0.12)",
                backgroundColor: isDark ? "#171C2C" : "#E8ECF4",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt={name}
                loading="lazy"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Content Body (Middle 3D Layer) */}
        <div
          className="relative z-30 flex flex-1 flex-col px-4 pb-4 pt-3 sm:px-5 sm:pb-5"
          style={{
            transform: tiltDisabled ? "none" : "translateZ(24px)",
          }}
        >
          <p
            className={`text-xs font-medium tracking-[0.01em] transition-colors duration-400 ${
              isDark ? "text-[#9CA5BD]" : "text-[#5B6475]"
            }`}
          >
            {brand}
          </p>

          <div className="mt-1">
            {href ? (
              <Link
                href={href}
                className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9321F]"
              >
                {titleNode}
              </Link>
            ) : (
              titleNode
            )}
          </div>

          <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                inStock
                  ? isDark
                    ? "bg-emerald-400"
                    : "bg-emerald-600"
                  : isDark
                    ? "bg-rose-400"
                    : "bg-red-600"
              }`}
            />
            <span
              className={
                inStock
                  ? isDark
                    ? "text-emerald-300"
                    : "text-emerald-700"
                  : isDark
                    ? "text-rose-300"
                    : "text-red-700"
              }
            >
              {inStock ? tr("In stock ({stock})", { stock: stock }) : tr("Out of stock")}
            </span>
          </div>

          {/* Price + Dynamic Bottom-Aligned CTA */}
          <div className="mt-auto pt-3.5">
            <p
              className={`text-[22px] sm:text-[24px] font-extrabold leading-none tracking-[-0.02em] tabular-nums transition-colors duration-400 ${
                isDark ? "text-white" : "text-[#111318]"
              }`}
            >
              {formatBdt(price)}
            </p>

            <div className="mt-3.5">
              <AddToCartButton
                quantity={qty}
                maxQty={stock}
                inStock={inStock}
                isLoading={isMutating}
                label={tr("Add to cart")}
                outOfStockLabel={tr("Out of stock")}
                surface={isDark ? "dark" : "light"}
                showIcon={false}
                productName={name}
                onAdd={() => updateQty(1)}
                onIncrement={() => updateQty(qty + 1)}
                onDecrement={() => updateQty(qty - 1)}
              />
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

export { ProductCard as ProductCard3D };
