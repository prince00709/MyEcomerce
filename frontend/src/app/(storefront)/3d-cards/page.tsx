import type { Metadata } from "next";
import { ProductCard3DDemo } from "@/components/product/ProductCard3DDemo";

export const metadata: Metadata = {
  title: "3D Product Cards | MarketHub",
  description: "Interactive 3D pop-out and 3D floating product cards with Light and Dark themes.",
};

export default function ThreeDCardsPage() {
  return (
    <main className="min-h-screen">
      <ProductCard3DDemo
        defaultTheme="dark"
        defaultImageStyle="pop-out"
        title="3D Product Showcase"
      />
    </main>
  );
}
