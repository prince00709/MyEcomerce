"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useApp } from "@/providers/AppProviders";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    FB?: {
      init: (options: Record<string, unknown>) => void;
      XFBML?: { parse: (element?: HTMLElement) => void };
    };
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbAsyncInit?: () => void;
  }
}

/**
 * Loads the Facebook Pixel, Facebook Messenger chat and Google Analytics (gtag)
 * scripts configured from the admin Facebook / Google tabs.
 */
export function ThirdPartyScripts() {
  const { bootstrap } = useApp();
  const pathname = usePathname() || "/";
  const integrations = bootstrap?.integrations;

  const pixelId = integrations?.facebook_pixel || null;
  const chatPageId = integrations?.facebook_chat || null;
  const gaId = integrations?.google_analytics || null;

  const initedPixelRef = useRef<string | null>(null);
  const configuredGaRef = useRef<string | null>(null);

  // Google Analytics: load gtag.js once and configure the property.
  useEffect(() => {
    if (!gaId || typeof window === "undefined") return;
    if (!document.getElementById("sg-ga-script")) {
      const script = document.createElement("script");
      script.id = "sg-ga-script";
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      document.head.appendChild(script);
    }
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
      window.gtag = function gtag() {
        // gtag expects the arguments object in dataLayer.
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
    }
    if (configuredGaRef.current !== gaId) {
      window.gtag("js", new Date());
      window.gtag("config", gaId, { send_page_view: false });
      configuredGaRef.current = gaId;
    }
  }, [gaId]);

  // Google Analytics: SPA page_view on every route change.
  useEffect(() => {
    if (!gaId || typeof window === "undefined" || !window.gtag) return;
    window.gtag("event", "page_view", {
      page_path: pathname,
      page_location: window.location.href,
    });
  }, [gaId, pathname]);

  // Meta / Facebook Pixel: load fbevents.js, init once and track PageView per route.
  useEffect(() => {
    if (!pixelId || typeof window === "undefined") return;
    if (!window.fbq) {
      const fbq: ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string } =
        function (...args: unknown[]) {
          (fbq.queue = fbq.queue || []).push(args);
        };
      fbq.queue = [];
      fbq.loaded = true;
      fbq.version = "2.0";
      window.fbq = fbq;
      const script = document.createElement("script");
      script.id = "sg-meta-pixel";
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      document.head.appendChild(script);
    }
    if (initedPixelRef.current !== pixelId) {
      window.fbq("init", pixelId);
      initedPixelRef.current = pixelId;
    }
    window.fbq("track", "PageView");
  }, [pixelId, pathname]);

  // Facebook Messenger customer chat plugin.
  useEffect(() => {
    if (!chatPageId || typeof window === "undefined") return;

    const root = document.createElement("div");
    root.id = "fb-root";
    document.body.appendChild(root);

    const chat = document.createElement("div");
    chat.id = "fb-customer-chat";
    chat.className = "fb-customerchat";
    chat.setAttribute("page_id", chatPageId);
    chat.setAttribute("attribution", "biz_inbox");
    document.body.appendChild(chat);

    window.fbAsyncInit = function () {
      if (window.FB) {
        window.FB.init({ xfbml: true, version: "v19.0" });
      }
    };

    const existing = document.getElementById("sg-fb-chat-script");
    if (!existing) {
      const script = document.createElement("script");
      script.id = "sg-fb-chat-script";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.src = "https://connect.facebook.net/en_US/sdk/xfbml.customerchat.js";
      document.body.appendChild(script);
    } else if (window.FB) {
      window.FB.init({ xfbml: true, version: "v19.0" });
    }

    return () => {
      root.remove();
      chat.remove();
    };
  }, [chatPageId]);

  return null;
}
