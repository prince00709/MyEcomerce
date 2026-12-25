import type { Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ADMIN_PREPAINT_SCRIPT } from "@/config/admin-theme";
import "./admin-portal.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const ADMIN_GLASS_BLUR_CSS = `
.admin-portal[data-admin-style="glass"] .admin-rail-glass,
.admin-portal[data-admin-style="glass"] .admin-card,
.admin-portal[data-admin-style="glass"] .admin-card-dark,
.admin-portal[data-admin-style="glass"] .admin-theme-panel,
.admin-portal[data-admin-style="glass"] .admin-flyout,
.admin-portal[data-admin-style="glass"] .admin-module-tabs-bar,
.admin-portal[data-admin-style="glass"] .admin-module-popover,
.admin-select-popover,
.admin-portal[data-admin-style="glass"] .bg-white,
.admin-portal[data-admin-style="glass"] header input,
.admin-portal[data-admin-style="glass"] header button,
.admin-portal[data-admin-style="glass"] .fixed.inset-0 > div:not(.absolute),
.admin-portal[data-admin-style="glass"] .fixed.inset-0 > aside {
  -webkit-backdrop-filter: blur(30px) saturate(180%) !important;
  backdrop-filter: blur(30px) saturate(180%) !important;
}
.admin-portal[data-admin-style="glass"] .admin-module-subpill {
  -webkit-backdrop-filter: blur(18px) saturate(160%) !important;
  backdrop-filter: blur(18px) saturate(160%) !important;
}
`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: ADMIN_PREPAINT_SCRIPT }} />
      <style data-admin-glass-blur dangerouslySetInnerHTML={{ __html: ADMIN_GLASS_BLUR_CSS }} />
      <div className={`${jakarta.variable} ${geistMono.variable} admin-portal`}>{children}</div>
    </>
  );
}
