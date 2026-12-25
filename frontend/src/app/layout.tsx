import type { Metadata } from "next";
import Script from "next/script";
import { cookies } from "next/headers";
import { Cairo, Plus_Jakarta_Sans, Tajawal } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/providers/AppProviders";
import { serverFetchApi } from "@/lib/server-api";
import type { BootstrapData } from "@/types";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
  display: "swap",
});

const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-tajawal",
  display: "swap",
});

// Bitdefender injects bis_skin_checked before React hydrates. Strip it so the
// server HTML and the first client render stay identical.
const EXTENSION_ATTR_GUARD = `(function(){
  var ATTR="bis_skin_checked";
  function strip(node){
    if(!node||node.nodeType!==1)return;
    if(node.hasAttribute&&node.hasAttribute(ATTR))node.removeAttribute(ATTR);
    if(!node.querySelectorAll)return;
    var list=node.querySelectorAll("["+ATTR+"]");
    for(var i=0;i<list.length;i++)list[i].removeAttribute(ATTR);
  }
  strip(document.documentElement);
  window.__extGuard=1;
  var proto=Element.prototype;
  var setAttribute=proto.setAttribute;
  var setAttributeNS=proto.setAttributeNS;
  proto.setAttribute=function(name,value){
    if(String(name).toLowerCase()===ATTR)return;
    return setAttribute.call(this,name,value);
  };
  proto.setAttributeNS=function(ns,name,value){
    if(String(name).toLowerCase()===ATTR)return;
    return setAttributeNS.call(this,ns,name,value);
  };
  var observer=new MutationObserver(function(records){
    for(var i=0;i<records.length;i++){
      var record=records[i];
      if(record.type==="attributes"&&record.attributeName===ATTR)record.target.removeAttribute(ATTR);
      if(record.addedNodes){
        for(var j=0;j<record.addedNodes.length;j++)strip(record.addedNodes[j]);
      }
    }
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:[ATTR]});
  window.addEventListener("load",function(){
    setTimeout(function(){
      observer.disconnect();
      proto.setAttribute=setAttribute;
      proto.setAttributeNS=setAttributeNS;
    },8000);
  });
})();`;

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("sg_locale")?.value;
  const bootstrap = await serverFetchApi<BootstrapData>("/bootstrap", {
    locale: localeCookie,
    noStore: Boolean(localeCookie),
    revalidate: 120,
  });
  const title = bootstrap?.site?.meta_title || "MarketHub | Multi-Vendor Online Marketplace";
  const description =
    bootstrap?.site?.meta_description ||
    "Shop Electronics, Fashion, Home & Living, Beauty, and Sports from verified sellers across Bangladesh and worldwide.";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${bootstrap?.site?.name || "MarketHub"}`,
    },
    description,
    openGraph: {
      type: "website",
      siteName: bootstrap?.site?.name || "MarketHub",
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: {
      canonical: "/",
      languages: {
        "ar-SA": "/",
        en: "/",
      },
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("sg_locale")?.value;
  const currencyCookie = cookieStore.get("sg_currency")?.value;
  const rawCookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const initialBootstrap = await serverFetchApi<BootstrapData>("/bootstrap", {
    locale: localeCookie,
    currency: currencyCookie,
    cookie: rawCookieHeader || undefined,
    noStore: Boolean(localeCookie || currencyCookie || rawCookieHeader),
    revalidate: 60,
  });
  const isRtl = initialBootstrap ? initialBootstrap.locale.rtl : localeCookie !== "en";
  const htmlLang = isRtl ? "ar" : initialBootstrap?.locale?.code || localeCookie || "en";

  return (
    <html
      lang={htmlLang}
      dir={isRtl ? "rtl" : "ltr"}
      className={`${jakarta.variable} ${cairo.variable} ${tajawal.variable}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-white text-[var(--sg-ink)] antialiased" suppressHydrationWarning>
        <Script id="extension-attr-guard" strategy="beforeInteractive">
          {EXTENSION_ATTR_GUARD}
        </Script>
        <AppProviders initialBootstrap={initialBootstrap}>{children}</AppProviders>
      </body>
    </html>
  );
}
