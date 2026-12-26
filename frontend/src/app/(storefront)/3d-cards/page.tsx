import type { Metadata } from "next";
import { ProductCard3DDemo } from "@/components/product/ProductCard3DDemo";
import { tr } from "@/lib/i18n";

export const metadata: Metadata = {
  get title() { return tr("3D Product Cards | MarketHub"); },
  get description() { return tr("Interactive 3D pop-out and 3D floating product cards with Light and Dark themes."); },
};

export default function ThreeDCardsPage() {
  return (
    <main className="min-h-screen">
      <ProductCard3DDemo
        defaultTheme="dark"
        defaultImageStyle="pop-out"
        title={tr("3D Product Showcase")}
      />
    </main>
  );
}
