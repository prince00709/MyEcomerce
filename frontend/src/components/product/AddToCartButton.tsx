"use client";

import React from "react";
import { Loader2, Minus, Plus, ShoppingBag } from "lucide-react";
import { useApp } from "@/providers/AppProviders";
import { tr } from "@/lib/i18n";

export type AddToCartButtonStyle =
  | "3d-raised"
  | "glass-pill"
  | "neon-gradient"
  | "minimal-outline"
  | "dark-luxury";

export type AddToCartButtonRadius = "rounded" | "pill" | "sharp";
export type AddToCartButtonSize = "sm" | "md" | "lg";

export interface AddToCartButtonProps {
  quantity: number;
  maxQty?: number;
  inStock?: boolean;
  isLoading?: boolean;
  label?: string;
  outOfStockLabel?: string;
  surface?: "light" | "dark";
  showIcon?: boolean;
  styleOverride?: AddToCartButtonStyle;
  colorOverride?: string;
  textColorOverride?: string;
  radiusOverride?: AddToCartButtonRadius;
  sizeOverride?: AddToCartButtonSize;
  productName?: string;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
}

const SIZE_CONFIG: Record<
  AddToCartButtonSize,
  { outer: string; stepperBtn: string; icon: string }
> = {
  sm: {
    outer: "min-h-[36px] px-3 text-[11px] gap-1.5",
    stepperBtn: "h-8 w-8",
    icon: "h-3.5 w-3.5",
  },
  md: {
    outer: "min-h-[44px] px-4 text-[13px] gap-2",
    stepperBtn: "h-10 w-10",
    icon: "h-4 w-4",
  },
  lg: {
    outer: "min-h-[52px] px-5 text-[14.5px] gap-2.5",
    stepperBtn: "h-11 w-11",
    icon: "h-4.5 w-4.5",
  },
};

const RADIUS_CLASS: Record<AddToCartButtonRadius, string> = {
  rounded: "rounded-[14px]",
  pill: "rounded-full",
  sharp: "rounded-[6px]",
};

const STEPPER_BTN_RADIUS: Record<AddToCartButtonRadius, string> = {
  rounded: "rounded-[11px]",
  pill: "rounded-full",
  sharp: "rounded-[4px]",
};

function hexLuminance(hex: string): number {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return 0;
  const r = parseInt(cleaned.slice(0, 2), 16) || 0;
  const g = parseInt(cleaned.slice(2, 4), 16) || 0;
  const b = parseInt(cleaned.slice(4, 6), 16) || 0;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function outlineLabelColor(text: string, accent: string, darkSurface: boolean): string {
  if (darkSurface) return hexLuminance(text) >= 0.45 ? text : "#FFFFFF";
  if (hexLuminance(text) <= 0.62) return text;
  if (hexLuminance(accent) <= 0.62) return accent;
  return "#17171C";
}

function shiftHex(hex: string, factor = 0.72): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return "#8C1E11";
  const r = Math.max(0, Math.min(255, Math.round(parseInt(cleaned.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(cleaned.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(cleaned.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function AddToCartButton({
  quantity,
  maxQty = 999,
  inStock = true,
  isLoading = false,
  label = tr("Add to cart"),
  outOfStockLabel = tr("Out of stock"),
  surface = "light",
  showIcon = true,
  styleOverride,
  colorOverride,
  textColorOverride,
  radiusOverride,
  sizeOverride,
  productName = "item",
  onAdd,
  onIncrement,
  onDecrement,
}: AddToCartButtonProps) {
  const { bootstrap } = useApp();
  const appearance = (bootstrap?.website?.appearance || {}) as {
    add_to_cart_style?: AddToCartButtonStyle;
    add_to_cart_color?: string;
    add_to_cart_text_color?: string;
    add_to_cart_radius?: AddToCartButtonRadius;
    add_to_cart_size?: AddToCartButtonSize;
  };

  const preset: AddToCartButtonStyle = styleOverride || appearance.add_to_cart_style || "3d-raised";
  const accent = colorOverride || appearance.add_to_cart_color || "#C9321F";
  const textColor = textColorOverride || appearance.add_to_cart_text_color || "#FFFFFF";
  const accentDark = shiftHex(accent, 0.7);
  const accentLight = shiftHex(accent, 1.22);
  const radiusKey: AddToCartButtonRadius = radiusOverride || appearance.add_to_cart_radius || "rounded";
  const sizeKey: AddToCartButtonSize = sizeOverride || appearance.add_to_cart_size || "md";
  const sz = SIZE_CONFIG[sizeKey] || SIZE_CONFIG.md;

  const outerRadius = preset === "glass-pill" ? "rounded-full" : RADIUS_CLASS[radiusKey];
  const innerRadius = preset === "glass-pill" ? "rounded-full" : STEPPER_BTN_RADIUS[radiusKey];
  const isDarkSurface = surface === "dark";

  if (!inStock) {
    return (
      <button
        type="button"
        disabled
        className={`flex w-full items-center justify-center font-bold cursor-not-allowed ${sz.outer} ${outerRadius} ${
          isDarkSurface
            ? "bg-white/10 text-white/45"
            : "border border-[var(--sg-border)] bg-[var(--sg-surface)] text-[var(--sg-muted)]"
        }`}
      >
        {outOfStockLabel}
      </button>
    );
  }

  // Active Quantity Stepper (− 1 +)
  if (quantity > 0) {
    return (
      <div
        role="group"
        aria-label={tr("Quantity for {productName}", { productName: productName })}
        className={`flex w-full items-center justify-between border p-0.5 transition-all duration-200 ${outerRadius}`}
        style={{
          borderColor: `${accent}66`,
          backgroundColor: isDarkSurface ? `${accent}26` : `${accent}12`,
          color: isDarkSurface ? "#FFFFFF" : "#111318",
        }}
      >
        <button
          type="button"
          disabled={isLoading}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDecrement();
          }}
          aria-label={tr("Decrease quantity of {productName}", { productName: productName })}
          className={`flex items-center justify-center transition-all duration-150 active:scale-95 disabled:opacity-50 cursor-pointer ${sz.stepperBtn} ${innerRadius}`}
          style={{
            backgroundColor: preset === "dark-luxury" ? "#111318" : accent,
            color: textColor,
            boxShadow: preset === "3d-raised" ? `0 3px 0 ${accentDark}` : undefined,
          }}
        >
          <Minus className="h-4 w-4 stroke-[2.5]" />
        </button>

        <span aria-live="polite" className="px-2 text-sm font-extrabold tabular-nums">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : quantity}
        </span>

        <button
          type="button"
          disabled={isLoading || quantity >= maxQty}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onIncrement();
          }}
          aria-label={tr("Increase quantity of {productName}", { productName: productName })}
          className={`flex items-center justify-center transition-all duration-150 active:scale-95 disabled:opacity-45 cursor-pointer ${sz.stepperBtn} ${innerRadius}`}
          style={{
            backgroundColor: preset === "dark-luxury" ? "#111318" : accent,
            color: textColor,
            boxShadow: preset === "3d-raised" ? `0 3px 0 ${accentDark}` : undefined,
          }}
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
        </button>
      </div>
    );
  }

  let buttonStyle: React.CSSProperties = {};
  let extraClass = "";

  switch (preset) {
    case "glass-pill":
      buttonStyle = {
        background: `linear-gradient(135deg, ${accent}DD 0%, ${accentDark}F2 100%)`,
        color: textColor,
        boxShadow: `0 10px 24px -8px ${accent}95, inset 0 1.5px 0 rgba(255,255,255,0.45)`,
        borderColor: "rgba(255,255,255,0.32)",
      };
      extraClass = "border backdrop-blur-md hover:brightness-110 active:scale-[0.98]";
      break;

    case "neon-gradient":
      buttonStyle = {
        background: `linear-gradient(110deg, ${accentDark} 0%, ${accent} 48%, ${accentLight} 100%)`,
        color: textColor,
        boxShadow: `0 12px 26px -8px ${accent}A8, inset 0 1px 0 rgba(255,255,255,0.35)`,
      };
      extraClass = "hover:brightness-105 hover:-translate-y-0.5 active:translate-y-0";
      break;

    case "minimal-outline":
      buttonStyle = {
        borderColor: accent,
        color: outlineLabelColor(textColor, accent, isDarkSurface),
        backgroundColor: isDarkSurface ? `${accent}18` : `${accent}0A`,
      };
      extraClass = "border-[1.75px] hover:opacity-90 active:scale-[0.985]";
      break;

    case "dark-luxury":
      buttonStyle = {
        background: "linear-gradient(135deg, #1A1E2B 0%, #090B10 100%)",
        color: textColor,
        borderColor: `${accent}AA`,
        boxShadow: `0 10px 24px -8px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,255,255,0.16)`,
      };
      extraClass = "border hover:brightness-125 active:scale-[0.985]";
      break;

    case "3d-raised":
    default:
      buttonStyle = {
        background: `linear-gradient(180deg, ${accentLight} 0%, ${accent} 18%, ${accent} 100%)`,
        color: textColor,
        boxShadow: `0 4px 0 ${accentDark}, 0 10px 22px -6px ${accent}80, inset 0 1px 0 rgba(255,255,255,0.28)`,
      };
      extraClass = "hover:brightness-95 active:translate-y-[3px] active:shadow-none";
      break;
  }

  return (
    <button
      type="button"
      disabled={isLoading}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onAdd();
      }}
      style={buttonStyle}
      className={`group/btn relative flex w-full items-center justify-center overflow-hidden font-extrabold tracking-[0.015em] transition-all duration-150 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${sz.outer} ${outerRadius} ${extraClass}`}
    >
      {isLoading ? (
        <Loader2 className={`${sz.icon} animate-spin`} />
      ) : (
        <>
          {showIcon && (
            <ShoppingBag className={`${sz.icon} shrink-0 transition-transform duration-200 group-hover/btn:-rotate-6`} />
          )}
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
