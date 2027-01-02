import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "@/i18n/en.json";
import bn from "@/i18n/bn.json";
import ar from "@/i18n/ar.json";
import { catalogs, htmlLanguage, languageName, normalizeLocale } from "@/lib/i18n";

const FRONTEND_ROOT = path.resolve(__dirname, "../..");

describe("Phase 2 — i18n, Saudi cleanup, automotive removal & AI generalization", () => {
  it("uses ISO locale files (en.json, bn.json, ar.json) with full key parity and removes sa.json/bd.json", () => {
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "src/i18n/en.json"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "src/i18n/bn.json"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "src/i18n/ar.json"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "src/i18n/sa.json"))).toBe(false);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "src/i18n/bd.json"))).toBe(false);

    const enKeys = Object.keys(en).sort();
    const bnKeys = Object.keys(bn).sort();
    const arKeys = Object.keys(ar).sort();

    expect(bnKeys).toEqual(enKeys);
    expect(arKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(6000);
  });

  it("maps ISO and legacy DB locale codes cleanly for EN, BN, and AR", () => {
    expect(htmlLanguage("en")).toBe("en");
    expect(htmlLanguage("bn")).toBe("bn");
    expect(htmlLanguage("bd")).toBe("bn");
    expect(htmlLanguage("ar")).toBe("ar");
    expect(htmlLanguage("sa")).toBe("ar");

    expect(normalizeLocale("bn")).toBe("bd");
    expect(normalizeLocale("ar")).toBe("sa");

    expect(languageName("en")).toBe("English");
    expect(languageName("bn")).toBe("বাংলা");
    expect(languageName("ar")).toBe("العربية");

    expect(catalogs.bn).toBe(catalogs.bd);
    expect(catalogs.ar).toBe(catalogs.sa);
  });

  it("does not retain removed vehicle or garage frontend files", () => {
    const removedFiles = [
      "src/app/(admin)/admin/vehicles/page.tsx",
      "src/components/forms/product-editor/VehicleFitmentEditor.tsx",
      "src/components/ai/AiGarageCard.tsx",
    ];

    for (const rel of removedFiles) {
      expect(fs.existsSync(path.join(FRONTEND_ROOT, rel)), `${rel} should be deleted`).toBe(false);
    }
  });

  it("AiAssistantWorkspace, AiAssistantDrawer, and not-found page use general eCommerce copy without garage or automotive references", () => {
    const workspaceSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/components/ai/AiAssistantWorkspace.tsx"),
      "utf8"
    );
    const drawerSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/components/ai/AiAssistantDrawer.tsx"),
      "utf8"
    );
    const notFoundSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/not-found.tsx"),
      "utf8"
    );

    expect(workspaceSrc).not.toContain("AiGarageCard");
    expect(workspaceSrc).not.toContain("verified_catalog_oem_match");
    expect(workspaceSrc).not.toContain("potential_oem_numbers");
    expect(workspaceSrc).not.toContain("for my vehicle");
    expect(workspaceSrc).not.toContain("/garages");
    expect(workspaceSrc).not.toContain("AI Spare Parts Assistant");
    expect(workspaceSrc).not.toContain("Find Garages");
    expect(workspaceSrc).toContain("AI Shopping Assistant is Currently Unavailable");
    expect(workspaceSrc).toContain("Visual Product Identification Estimate");
    expect(workspaceSrc).toContain("Browser Voice Dictation (Speech-to-Text)");

    expect(drawerSrc).not.toContain("AI Spare Parts Assistant");
    expect(drawerSrc).not.toContain("AI Parts Assistant");
    expect(drawerSrc).toContain("AI Shopping Assistant");

    expect(notFoundSrc).not.toContain("spare part");
    expect(notFoundSrc).not.toContain("Search Parts");
    expect(notFoundSrc).toContain("Search Products");
  });

  it("Admin AI pages use dynamic cost currency and render empty states when unseeded", () => {
    const aiDashSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/page.tsx"),
      "utf8"
    );
    const aiCostsSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/costs/page.tsx"),
      "utf8"
    );
    const aiUsageSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/usage/page.tsx"),
      "utf8"
    );
    const aiProvidersSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/providers/page.tsx"),
      "utf8"
    );
    const aiFeaturesSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/features/page.tsx"),
      "utf8"
    );
    const aiPromptsSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/ai/prompts/page.tsx"),
      "utf8"
    );

    expect(aiDashSrc).not.toContain("SAR/USD costs");
    expect(aiDashSrc).not.toContain("`SAR ${k.month_cost_sar");
    expect(aiDashSrc).toContain("cost_currency_code");

    expect(aiCostsSrc).not.toContain("SAR / USD Rate");
    expect(aiCostsSrc).toContain("ai_cost_currency_code");

    expect(aiUsageSrc).not.toContain("Estimated Daily Spend (SAR)");
    expect(aiUsageSrc).toContain("cost_local");

    expect(aiProvidersSrc).toContain("No AI providers configured yet");
    expect(aiFeaturesSrc).toContain("No AI feature routing profiles initialized yet");
    expect(aiPromptsSrc).toContain("No AI prompt templates initialized yet");
  });

  it("i18n catalogs contain zero residual vehicle fitment or KSA delivery keys", () => {
    for (const dict of [en, bn, ar]) {
      for (const [k, v] of Object.entries(dict)) {
        const combined = `${k} ${v}`;
        expect(combined).not.toMatch(/vehicle fitment|find garages|spare parts assistant|local_ksa|zatca/i);
      }
    }
  });

  it("business registration and payment/shipping admin pages have no forced Saudi hardcoding", () => {
    const registerSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(storefront)/business/register/page.tsx"),
      "utf8"
    );
    const shippingSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(admin)/admin/shipping/page.tsx"),
      "utf8"
    );

    expect(registerSrc).not.toContain('country: "Saudi Arabia"');
    expect(registerSrc).not.toContain("local_ksa");
    expect(shippingSrc).not.toContain("local_ksa");
    expect(shippingSrc).not.toContain("KSA Shipping");
  });

  it("HomepageTemplateLayouts uses verified project-owned local hero assets without broken coverr CDN video", () => {
    const heroSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/components/storefront/HomepageTemplateLayouts.tsx"),
      "utf8"
    );

    expect(heroSrc).not.toContain("cdn.coverr.co");
    expect(heroSrc).toContain("/images/homepage/promo-flash.jpg");
    expect(heroSrc).toContain("/images/homepage/promo-flash.svg");
    expect(heroSrc).toContain("/images/homepage/promo-home.jpg");

    expect(fs.existsSync(path.join(FRONTEND_ROOT, "public/images/homepage/promo-flash.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "public/images/homepage/promo-flash.svg"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "public/images/homepage/promo-home.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(FRONTEND_ROOT, "public/images/homepage/hero-home.svg"))).toBe(true);
  });

  it("ProductDetailClient avoids hardcoded KSA dispatch and does not fabricate delivery days when est_shipping_days is null/0", () => {
    const pdpSrc = fs.readFileSync(
      path.join(FRONTEND_ROOT, "src/app/(storefront)/product/[slug]/ProductDetailClient.tsx"),
      "utf8"
    );

    expect(pdpSrc).not.toContain("Express KSA Dispatch");
    expect(pdpSrc).not.toContain("est_shipping_days || 2");
    expect(pdpSrc).toContain("Express Dispatch ({est_shipping_days} Business Days)");
    expect(pdpSrc).toContain("Shipping time confirmed at checkout");
  });
});
