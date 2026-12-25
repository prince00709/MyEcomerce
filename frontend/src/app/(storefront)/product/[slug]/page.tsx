import type { Metadata } from "next";
import { serverFetchApi } from "@/lib/server-api";
import { buildPageMetadata, globalSeoFromBootstrap, stripHtml, type GlobalSeo } from "@/lib/seo";
import type { BootstrapData } from "@/types";
import ProductDetailClient from "./ProductDetailClient";

interface ProductSeoPayload {
  product?: {
    name?: string;
    slug?: string;
    thumbnail?: string;
    photos?: string[];
    description?: string | null;
    meta_title?: string;
    meta_description?: string;
    meta_keywords?: string;
    meta_image?: string | null;
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = `/product/${slug}`;
  const [bootstrap, payload] = await Promise.all([
    serverFetchApi<BootstrapData>("/bootstrap", { revalidate: 120 }),
    serverFetchApi<ProductSeoPayload>(`/products/${encodeURIComponent(slug)}`, { revalidate: 120 }),
  ]);
  const global: GlobalSeo = globalSeoFromBootstrap(bootstrap);
  const product = payload?.product;
  if (!product) {
    return buildPageMetadata({ path, noindex: true }, global);
  }

  const description =
    (product.meta_description || "").trim() ||
    stripHtml(product.description || "").slice(0, 300) ||
    "Product details, pricing and availability.";

  return buildPageMetadata(
    {
      title: product.meta_title || product.name,
      description,
      keywords: product.meta_keywords,
      image: product.meta_image || product.thumbnail || product.photos?.[0],
      path,
    },
    global
  );
}

export default function ProductPage() {
  return <ProductDetailClient />;
}
