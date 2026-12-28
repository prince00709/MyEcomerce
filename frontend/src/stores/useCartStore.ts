"use client";

import { create } from "zustand";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import { useAppStore } from "@/stores/useAppStore";
import {
  triggerFlyOutOfCart,
  triggerFlyToCart,
  type CartFlyMeta,
} from "@/lib/cart-fly-animation";
import type { ApiResponse, CartPayload } from "@/types";
import { tr } from "@/lib/i18n";

interface CartStoreState {
  cart: CartPayload | null;
  isLoading: boolean;
  isMutating: boolean;
  isDrawerOpen: boolean;
  lastAddedProductId: number | null;
  openDrawer: () => void;
  closeDrawer: () => void;
  fetchCart: () => Promise<void>;
  addItem: (
    productId: number,
    quantity?: number,
    variant?: string,
    openAfter?: boolean,
    flyMeta?: CartFlyMeta
  ) => Promise<boolean>;
  updateItem: (cartItemId: number, quantity: number) => Promise<boolean>;
  removeItem: (cartItemId: number, flyMeta?: CartFlyMeta) => Promise<boolean>;
  clearCart: () => Promise<boolean>;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => Promise<boolean>;
  getProductCartItem: (productId: number) => CartPayload["items"][number] | undefined;
}

export const useCartStore = create<CartStoreState>((set, get) => ({
  cart: null,
  isLoading: false,
  isMutating: false,
  isDrawerOpen: false,
  lastAddedProductId: null,

  openDrawer: () => {
    if (useAppStore.getState().isAdminAccount) {
      notify.warning(tr("Admin accounts cannot use the shopping cart. Sign in as a customer to shop."));
      return;
    }
    set({ isDrawerOpen: true });
  },
  closeDrawer: () => set({ isDrawerOpen: false }),

  fetchCart: async () => {
    if (useAppStore.getState().isAdminAccount) {
      set({ cart: null, isLoading: false });
      return;
    }
    set({ isLoading: true });
    try {
      const res = await apiClient.get<ApiResponse<CartPayload>>("/cart");
      if (res.data.success) {
        set({ cart: res.data.data });
      }
    } catch {
      // handled silently on bootstrap
    } finally {
      set({ isLoading: false });
    }
  },

  addItem: async (productId, quantity = 1, variant = "", openAfter = true, flyMeta) => {
    if (useAppStore.getState().isAdminAccount) {
      notify.warning(tr("Admin accounts cannot add products to cart. Please sign in with a customer account."));
      return false;
    }
    // Launch the parabolic fly-to-cart animation immediately on click for 0ms perceived latency
    const flyStart = typeof performance !== "undefined" ? performance.now() : 0;
    const flyDuration = triggerFlyToCart(flyMeta);

    set({ isMutating: true });
    try {
      const res = await apiClient.post<ApiResponse<CartPayload>>("/cart/items", {
        product_id: productId,
        quantity,
        variant,
      });
      if (res.data.success) {
        set({ cart: res.data.data, lastAddedProductId: productId });
        if (typeof window !== "undefined") {
          window.setTimeout(() => {
            if (get().lastAddedProductId === productId) {
              set({ lastAddedProductId: null });
            }
          }, 1800);
        }
        notify.success(res.data.message || tr("Added to cart"));

        if (openAfter) {
          const elapsed =
            typeof performance !== "undefined" ? performance.now() - flyStart : flyDuration;
          const remaining = Math.max(0, flyDuration - elapsed);
          if (remaining > 40 && typeof window !== "undefined") {
            window.setTimeout(() => {
              set({ isDrawerOpen: true });
            }, remaining);
          } else {
            set({ isDrawerOpen: true });
          }
        }
        return true;
      }
      return false;
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not add item to cart")));
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  updateItem: async (cartItemId, quantity) => {
    if (useAppStore.getState().isAdminAccount) {
      notify.warning(tr("Admin accounts cannot modify the shopping cart."));
      return false;
    }
    set({ isMutating: true });
    try {
      const res = await apiClient.patch<ApiResponse<CartPayload>>(`/cart/items/${cartItemId}`, {
        quantity,
      });
      if (res.data.success) {
        set({ cart: res.data.data });
        notify.success(res.data.message || tr("Cart quantity updated"));
        return true;
      }
      return false;
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not update quantity")));
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  removeItem: async (cartItemId, flyMeta) => {
    // Capture item thumbnail before deletion so the reverse fly-out animation always shows the real product
    const existing = get().cart?.items.find((i) => i.id === cartItemId);
    triggerFlyOutOfCart({
      image: flyMeta?.image || existing?.thumbnail,
      sourceEl: flyMeta?.sourceEl,
      sourceRect: flyMeta?.sourceRect,
    });

    set({ isMutating: true });
    try {
      const res = await apiClient.delete<ApiResponse<CartPayload>>(`/cart/items/${cartItemId}`);
      if (res.data.success) {
        set({ cart: res.data.data });
        notify.info(res.data.message || tr("Item removed from cart"));
        return true;
      }
      return false;
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not remove item")));
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  clearCart: async () => {
    const firstImg = get().cart?.items?.[0]?.thumbnail;
    if (firstImg) {
      triggerFlyOutOfCart({ image: firstImg });
    }

    set({ isMutating: true });
    try {
      const res = await apiClient.delete<ApiResponse<CartPayload>>("/cart/clear");
      if (res.data.success) {
        set({ cart: res.data.data });
        notify.info(res.data.message || tr("Cart cleared"));
        return true;
      }
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  applyCoupon: async (code) => {
    if (useAppStore.getState().isAdminAccount) {
      notify.warning(tr("Admin accounts cannot apply checkout coupons."));
      return false;
    }
    set({ isMutating: true });
    try {
      const res = await apiClient.post<ApiResponse<CartPayload>>("/cart/coupon", { code });
      if (res.data.success) {
        set({ cart: res.data.data });
        notify.success(res.data.message || tr("Coupon applied"));
        return true;
      }
      return false;
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Invalid coupon code")));
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  removeCoupon: async () => {
    set({ isMutating: true });
    try {
      const res = await apiClient.delete<ApiResponse<CartPayload>>("/cart/coupon");
      if (res.data.success) {
        set({ cart: res.data.data });
        notify.info(tr("Coupon removed"));
        return true;
      }
      return false;
    } finally {
      set({ isMutating: false });
    }
  },

  getProductCartItem: (productId) => {
    return get().cart?.items.find((i) => i.product_id === productId);
  },
}));
