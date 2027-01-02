import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const appDir = path.resolve(__dirname, "..", "app");

describe("Task 1.10 — Removed Demo Routes Verification", () => {
  it("confirms /admin/modal-demo and /3d-cards demo routes no longer exist", () => {
    const modalDemoPage = path.join(appDir, "(admin)", "admin", "modal-demo", "page.tsx");
    const cards3dPage = path.join(appDir, "(storefront)", "3d-cards", "page.tsx");

    expect(fs.existsSync(modalDemoPage)).toBe(false);
    expect(fs.existsSync(cards3dPage)).toBe(false);
  });

  it("confirms core production admin and storefront routes remain intact", () => {
    const requiredPages = [
      path.join(appDir, "(admin)", "admin", "dashboard", "page.tsx"),
      path.join(appDir, "(admin)", "admin", "security", "page.tsx"),
      path.join(appDir, "(auth)", "login", "page.tsx"),
      path.join(appDir, "(storefront)", "checkout", "page.tsx"),
    ];

    for (const pageFile of requiredPages) {
      expect(fs.existsSync(pageFile)).toBe(true);
    }
  });
});
