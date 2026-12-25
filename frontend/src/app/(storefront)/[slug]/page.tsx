import type { Metadata } from "next";
import { serverFetchApi } from "@/lib/server-api";
import { buildPageMetadata, globalSeoFromBootstrap, stripHtml, type GlobalSeo } from "@/lib/seo";
import type { BootstrapData } from "@/types";
import CmsPageClient from "./CmsPageClient";

interface CmsPageSeoPayload {
  title?: string;
  slug?: string;
  meta_title?: string;
  meta_description?: string | null;
  keywords?: string | null;
  meta_image?: string | null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const path = `/${slug}`;
  const [bootstrap, page] = await Promise.all([
    serverFetchApi<BootstrapData>("/bootstrap", { revalidate: 120 }),
    serverFetchApi<CmsPageSeoPayload>(`/pages/${encodeURIComponent(slug)}`, { revalidate: 120 }),
  ]);
  const global: GlobalSeo = globalSeoFromBootstrap(bootstrap);
  if (!page) {
    return buildPageMetadata({ path, noindex: true }, global);
  }

  return buildPageMetadata(
    {
      title: page.meta_title || page.title || global.title,
      description: stripHtml(page.meta_description) || global.description,
      keywords: page.keywords,
      image: page.meta_image,
      path,
    },
    global
  );
}

export default function DynamicCmsPage() {
  return <CmsPageClient />;
}
