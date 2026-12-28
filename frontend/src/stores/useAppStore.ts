"use client";

import { create } from "zustand";
import { apiClient, getApiErrorMessage } from "@/lib/api-client";
import { notify } from "@/lib/toast";
import type { ApiResponse, SelectedVehicle } from "@/types";
import { tr } from "@/lib/i18n";

interface AppStoreState {
  compareIds: number[];
  wishlistCount: number;
  selectedVehicle: SelectedVehicle | null;
  mobileMenuOpen: boolean;
  isAdminAccount: boolean;
  setInitialCounts: (compareIds: number[], wishlistCount: number, vehicle: SelectedVehicle | null) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setSelectedVehicle: (vehicle: SelectedVehicle | null) => void;
  setIsAdminAccount: (isAdmin: boolean) => void;
  toggleCompare: (productId: number) => Promise<void>;
  clearCompare: () => void;
  toggleWishlist: (productId: number, isLoggedIn: boolean) => Promise<boolean>;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  compareIds: [],
  wishlistCount: 0,
  selectedVehicle: null,
  mobileMenuOpen: false,
  isAdminAccount: false,

  setInitialCounts: (compareIds, wishlistCount, selectedVehicle) =>
    set({ compareIds, wishlistCount, selectedVehicle }),

  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),

  setSelectedVehicle: (selectedVehicle) => set({ selectedVehicle }),

  setIsAdminAccount: (isAdminAccount) => set({ isAdminAccount }),

  toggleCompare: async (productId) => {
    try {
      const res = await apiClient.post<ApiResponse<{ added: boolean; ids: number[]; count: number }>>(
        "/compare/toggle",
        { product_id: productId }
      );
      if (res.data.success) {
        set({ compareIds: res.data.data.ids });
        notify.info(res.data.message);
      }
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not update comparison list")));
    }
  },

  clearCompare: () => set({ compareIds: [] }),

  toggleWishlist: async (productId, isLoggedIn) => {
    if (get().isAdminAccount) {
      notify.warning(tr("Admin accounts cannot add products to wishlist. Please sign in with a customer account."));
      return false;
    }
    if (!isLoggedIn) {
      notify.warning(tr("Please sign in to save items to your wishlist."));
      return false;
    }
    try {
      const res = await apiClient.post<ApiResponse<{ in_wishlist: boolean; count: number }>>(
        "/customer/wishlist/toggle",
        { product_id: productId }
      );
      if (res.data.success) {
        set({ wishlistCount: res.data.data.count });
        notify.success(res.data.message);
        return res.data.data.in_wishlist;
      }
      return false;
    } catch (err) {
      notify.error(getApiErrorMessage(err, tr("Could not update wishlist")));
      return false;
    }
  },
}));
