import type { Metadata } from "next";
import { serverFetchApi } from "@/lib/server-api";
import { buildPageMetadata, globalSeoFromBootstrap, stripHtml, type GlobalSeo } from "@/lib/seo";
import type { BootstrapData } from "@/types";
import CategoryPageClient from "./CategoryPageClient";

interface CategorySeoPayload {
  id?: number;
  name?: string;
  slug?: string;
  banner?: string | null;
  cover_image?: string | null;
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  meta_image?: string | null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = `/category/${slug}`;
  const [bootstrap, category] = await Promise.all([
    serverFetchApi<BootstrapData>("/bootstrap", { revalidate: 120 }),
    serverFetchApi<CategorySeoPayload>(`/categories/${encodeURIComponent(slug)}`, { revalidate: 120 }),
  ]);
  const global: GlobalSeo = globalSeoFromBootstrap(bootstrap);
  if (!category) {
    return buildPageMetadata({ path, noindex: true }, global);
  }

  const name = (category.name || "").trim();
  const description =
    stripHtml(category.meta_description) ||
    (name ? `Browse ${name} products, prices and offers from verified sellers.` : "") ||
    global.description;

  return buildPageMetadata(
    {
      title: category.meta_title || name || global.title,
      description,
      keywords: category.meta_keywords,
      image: category.meta_image || category.banner || category.cover_image,
      path,
    },
    global
  );
}

export default function CategoryDetailPage() {
  return <CategoryPageClient />;
}
