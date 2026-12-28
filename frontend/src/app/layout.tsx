import type { Metadata } from "next";
import Script from "next/script";
import { cookies } from "next/headers";
import {
  Baloo_2,
  Baloo_Bhaijaan_2,
  Baloo_Da_2,
  Cairo,
  Hind_Siliguri,
  IBM_Plex_Sans_Arabic,
  Manrope,
  Plus_Jakarta_Sans,
  Tajawal,
} from "next/font/google";
import { htmlLanguage, normalizeLocale } from "@/lib/i18n";
import "./globals.css";
import { AppProviders } from "@/providers/AppProviders";
import ModalMotion from "@/components/ui/ModalMotion";
import { GlobalCursor } from "@/components/ui/GlobalCursor";
import { GlobalInteractionEffect } from "@/components/ui/GlobalInteractionEffect";
import GlobalSelectEnhancer from "@/components/ui/GlobalSelectEnhancer";
import { serverFetchApi } from "@/lib/server-api";
import type { BootstrapData } from "@/types";
import { buildRootMetadata, globalSeoFromBootstrap } from "@/lib/seo";
import { baseColorVars } from "@/lib/colors";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-manrope",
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

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bengali",
  display: "swap",
});

const baloo2 = Baloo_2({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo-en",
  display: "swap",
});

const balooDa2 = Baloo_Da_2({
  subsets: ["bengali", "latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo-bd",
  display: "swap",
});

const balooBhaijaan2 = Baloo_Bhaijaan_2({
  subsets: ["arabic", "latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-baloo-ar",
  display: "swap",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-arabic",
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
  const metadata = buildRootMetadata(globalSeoFromBootstrap(bootstrap));
  const favicon = bootstrap?.site?.favicon;
  return favicon
    ? { ...metadata, icons: { icon: favicon, shortcut: favicon, apple: favicon } }
    : metadata;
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
  const locale = normalizeLocale(initialBootstrap?.locale?.code || localeCookie || "en");
  const isRtl =
    locale === "sa" ||
    (locale !== "en" && locale !== "bd" && Boolean(initialBootstrap?.locale?.rtl));
  const htmlLang = htmlLanguage(locale);
  const brandVars = baseColorVars(
    initialBootstrap?.site?.base_color,
    initialBootstrap?.site?.base_hov_color
  );

  return (
    <html
      lang={htmlLang}
      dir={isRtl ? "rtl" : "ltr"}
      className={`${jakarta.variable} ${manrope.variable} ${cairo.variable} ${tajawal.variable} ${hindSiliguri.variable} ${baloo2.variable} ${balooDa2.variable} ${balooBhaijaan2.variable} ${ibmPlexArabic.variable}`}
      data-scroll-behavior="smooth"
      style={brandVars as React.CSSProperties}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-white text-[var(--sg-ink)] antialiased" suppressHydrationWarning>
        <Script id="extension-attr-guard" strategy="beforeInteractive">
          {EXTENSION_ATTR_GUARD}
        </Script>
        <AppProviders initialBootstrap={initialBootstrap}>{children}</AppProviders>
        <ModalMotion />
        <GlobalCursor />
        <GlobalInteractionEffect />
        <GlobalSelectEnhancer />
      </body>
    </html>
  );
}
