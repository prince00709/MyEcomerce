"use client";

import React, { useEffect, useState } from "react";
import { useApp } from "@/providers/AppProviders";
import {
  COOKIE_CONSENT_EVENT,
  hasNonEssentialConsent,
  readCookieConsent,
} from "@/lib/storefront-preferences";

type ScriptTarget = "header" | "body";

interface InjectedEntry {
  signature: string;
  nodes: HTMLElement[];
}

const injected: Partial<Record<ScriptTarget, InjectedEntry>> = {};
const removalTimers: Partial<Record<ScriptTarget, number>> = {};

function signatureOf(raw: string): string {
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
  }
  return `${raw.length.toString(36)}-${hash.toString(36)}`;
}

function removeInjected(target: ScriptTarget): void {
  const entry = injected[target];
  if (entry) {
    for (const node of entry.nodes) {
      if (node.parentNode) node.parentNode.removeChild(node);
    }
  }
  delete injected[target];
}

function injectCustomScripts(raw: string, target: ScriptTarget): void {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") return;
  const trimmed = raw.trim();
  if (!trimmed) {
    removeInjected(target);
    return;
  }

  const signature = signatureOf(trimmed);
  const current = injected[target];
  if (current && current.signature === signature && current.nodes.some((n) => n.isConnected)) {
    return; // already injected; avoid duplicate execution on re-renders
  }
  removeInjected(target);

  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><head></head><body>${trimmed}</body></html>`,
    "text/html"
  );
  const container = target === "header" ? document.head : document.body;
  const nodes: HTMLElement[] = [];

  for (const child of Array.from(doc.body.childNodes)) {
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const source = child as HTMLElement;

    if (source.tagName === "SCRIPT") {
      const script = document.createElement("script");
      for (const attr of Array.from(source.attributes)) {
        try {
          script.setAttribute(attr.name, attr.value);
        } catch {
          // ignore invalid attribute names from admin markup
        }
      }
      if (!source.hasAttribute("src")) {
        script.textContent = source.textContent || "";
      } else if (!source.hasAttribute("async") && !source.hasAttribute("defer")) {
        // Dynamically inserted external scripts default to async; disable it to keep order.
        script.async = false;
      }
      script.setAttribute("data-sg-custom-script", target);
      script.setAttribute("data-sg-custom-sig", signature);
      container.appendChild(script);
      nodes.push(script);
    } else {
      const clone = source.cloneNode(true) as HTMLElement;
      clone.setAttribute("data-sg-custom-script", target);
      clone.setAttribute("data-sg-custom-sig", signature);
      container.appendChild(clone);
      nodes.push(clone);
    }
  }

  injected[target] = { signature, nodes };
}

function scheduleRemoval(target: ScriptTarget): void {
  if (typeof window === "undefined") return;
  // Grace delay lets React StrictMode remount without removing and re-running scripts.
  const existingTimer = removalTimers[target];
  if (existingTimer !== undefined) window.clearTimeout(existingTimer);
  removalTimers[target] = window.setTimeout(() => {
    delete removalTimers[target];
    if (document.querySelector("[data-sg-storefront-assets]")) return;
    removeInjected(target);
  }, 120);
}

/**
 * Storefront-only customization:
 *  - injects admin custom CSS as a single <style> element
 *  - injects admin header scripts into <head>
 *  - injects admin footer scripts at the end of <body>
 * Scripts are injected once per signature. When the cookie banner is enabled,
 * custom scripts (analytics/marketing tags) wait for non-essential consent.
 */
export function StorefrontAssets() {
  const { bootstrap } = useApp();
  const appearance = bootstrap?.website?.appearance;
  const customCss = (appearance?.custom_css || "").trim();
  const headerScript = (appearance?.header_script || "").trim();
  const footerScript = (appearance?.footer_script || "").trim();
  const consentGated = Boolean(appearance?.show_cookies_agreement);

  const [consentOk, setConsentOk] = useState(!consentGated);

  useEffect(() => {
    if (!consentGated) {
      setConsentOk(true);
      return;
    }
    const sync = () => setConsentOk(hasNonEssentialConsent(readCookieConsent()));
    sync();
    window.addEventListener(COOKIE_CONSENT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [consentGated]);

  useEffect(() => {
    if (!headerScript) {
      removeInjected("header");
      return;
    }
    if (!consentOk) return;
    injectCustomScripts(headerScript, "header");
  }, [headerScript, consentOk]);

  useEffect(() => {
    if (!footerScript) {
      removeInjected("body");
      return;
    }
    if (!consentOk) return;
    injectCustomScripts(footerScript, "body");
  }, [footerScript, consentOk]);

  useEffect(() => {
    return () => {
      scheduleRemoval("header");
      scheduleRemoval("body");
    };
  }, []);

  return (
    <>
      {customCss ? (
        <style id="sg-storefront-custom-css" data-sg-custom-css dangerouslySetInnerHTML={{ __html: customCss }} />
      ) : null}
      <span data-sg-storefront-assets hidden />
    </>
  );
}
