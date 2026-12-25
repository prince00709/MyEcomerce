import React from "react";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { SideCartDrawer } from "@/components/layout/SideCartDrawer";
import { CartFlyOverlay } from "@/components/layout/CartFlyOverlay";
import { AiAssistantDrawer } from "@/components/ai/AiAssistantDrawer";

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <StorefrontHeader />
      <SideCartDrawer />
      <CartFlyOverlay />
      <main className="flex-1">{children}</main>
      <AiAssistantDrawer />
      <StorefrontFooter />
    </div>
  );
}
