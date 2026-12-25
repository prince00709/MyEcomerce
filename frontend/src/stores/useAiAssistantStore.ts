"use client";

import { create } from "zustand";

export interface AiLaunchContext {
  prompt?: string;
  productId?: number;
  productName?: string;
  oemNumber?: string;
  city?: string;
  entrySource?: string;
  vehicle?: {
    make_id?: number | null;
    make_name?: string | null;
    model_id?: number | null;
    model_name?: string | null;
    year?: number | null;
    engine_id?: number | null;
    vin?: string | null;
    label?: string | null;
  };
}

interface AiAssistantState {
  isDrawerOpen: boolean;
  guestToken: string | null;
  pendingContext: AiLaunchContext | null;
  openAssistant: (ctx?: AiLaunchContext) => void;
  closeAssistant: () => void;
  consumePendingContext: () => AiLaunchContext | null;
  setGuestToken: (token: string | null) => void;
}

const GUEST_STORAGE_KEY = "sg_ai_guest_token";

function readStoredGuestToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(GUEST_STORAGE_KEY);
  } catch {
    return null;
  }
}

export const useAiAssistantStore = create<AiAssistantState>((set, get) => ({
  isDrawerOpen: false,
  guestToken: readStoredGuestToken(),
  pendingContext: null,

  openAssistant: (ctx) =>
    set({
      isDrawerOpen: true,
      pendingContext: ctx ?? null,
    }),

  closeAssistant: () => set({ isDrawerOpen: false }),

  consumePendingContext: () => {
    const current = get().pendingContext;
    if (current) {
      set({ pendingContext: null });
    }
    return current;
  },

  setGuestToken: (token) => {
    if (typeof window !== "undefined") {
      try {
        if (token) window.localStorage.setItem(GUEST_STORAGE_KEY, token);
        else window.localStorage.removeItem(GUEST_STORAGE_KEY);
      } catch {
        // ignore storage quota errors
      }
    }
    set({ guestToken: token });
  },
}));
