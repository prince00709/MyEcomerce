import React from "react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { SideCartDrawer } from "@/components/layout/SideCartDrawer";
import { CartFlyOverlay } from "@/components/layout/CartFlyOverlay";
import { AiAssistantDrawer } from "@/components/ai/AiAssistantDrawer";
import { CookieConsentBanner } from "@/components/storefront/CookieConsentBanner";
import { WelcomePopup } from "@/components/storefront/WelcomePopup";
import { StorefrontAssets } from "@/components/storefront/StorefrontAssets";
import { ThirdPartyScripts } from "@/components/storefront/ThirdPartyScripts";

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="storefront-root flex min-h-screen flex-col">
      <StorefrontAssets />
      <ThirdPartyScripts />
      <StorefrontHeader />
      <SideCartDrawer />
      <CartFlyOverlay />
      <main className="flex-1">{children}</main>
      <AiAssistantDrawer />
      <StorefrontFooter />
      <CookieConsentBanner />
      <WelcomePopup />
    </div>
  );
}
