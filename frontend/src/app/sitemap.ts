import type { MetadataRoute } from "next";
import { serverFetchApi } from "@/lib/server-api";
import type { BrandItem, CategoryItem, ProductCardItem } from "@/types";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/search",
    "/categories",
    "/brands",
    "/flash-deals",
    "/todays-deal",
    "/sellers",
    "/blogs",
    "/business/register",
    "/quick-order",
    "/rfq",
    "/track-your-order",
    "/contact",
    "/about-us",
    "/faq",
    "/terms",
    "/privacy-policy",
    "/return-policy",
  ].map((path) => ({
    url: `${siteUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1.0 : 0.7,
  }));

  const [categories, brands, productsRes] = await Promise.all([
    serverFetchApi<CategoryItem[]>("/categories", { revalidate: 3600 }),
    serverFetchApi<BrandItem[]>("/brands", { revalidate: 3600 }),
    serverFetchApi<ProductCardItem[]>("/products/search?per_page=100", { revalidate: 3600 }),
  ]);

  const categoryRoutes: MetadataRoute.Sitemap = (categories || []).map((c) => ({
    url: `${siteUrl}/category/${c.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const brandRoutes: MetadataRoute.Sitemap = (brands || []).map((b) => ({
    url: `${siteUrl}/brand/${b.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const productRoutes: MetadataRoute.Sitemap = (productsRes || []).map((p) => ({
    url: `${siteUrl}/product/${p.slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  return [...staticRoutes, ...categoryRoutes, ...brandRoutes, ...productRoutes];
}
