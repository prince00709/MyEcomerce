"use client";

import React, { useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  Cpu,
  Gift,
  Lock,
  Megaphone,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { tr } from "@/lib/i18n";

export interface FlyChapterInput {
  tag?: string;
  title?: string;
  desc?: string;
  cta?: string;
  href?: string;
  image?: string;
  accent?: string;
}

interface FlyChapter {
  num: string;
  total: string;
  tag: string;
  title: string;
  desc: string;
  cta: string;
  href: string;
  image: string;
  accent: string;
}

const FLY_CHAPTERS: FlyChapter[] = [
  {
    num: "01",
    total: "03",
    get tag() { return tr("FLAGSHIP AUDIO & TECH"); },
    get title() { return tr("Studio-Grade Sound & Pro Devices"); },
    get desc() { return tr("Sony WH-1000XM5, Apple iPhone 16 Pro Max, Samsung Galaxy S25 Ultra and Bose Ultra — authentic warranty-sealed tech delivered fast."); },
    get cta() { return tr("Shop Electronics"); },
    href: "/category/electronics-audio",
    image: "/images/homepage/promo-flash.jpg",
    accent: "#7C3AED",
  },
  {
    num: "02",
    total: "03",
    get tag() { return tr("CURATED FASHION & SNEAKERS"); },
    get title() { return tr("Minimalist Silhouettes & Everyday Motion"); },
    get desc() { return tr("Zara tailored outerwear, Nike Air Zoom Pegasus 41, and Adidas Ultraboost Light — curated seasonal drops ready to ship."); },
    get cta() { return tr("Explore Fashion"); },
    href: "/category/fashion-apparel",
    image: "/images/homepage/promo-brands.jpg",
    accent: "#C9321F",
  },
  {
    num: "03",
    total: "03",
    get tag() { return tr("SMART HOME & LIVING"); },
    get title() { return tr("Elevated Spaces, Effortless Daily Rituals"); },
    get desc() { return tr("Dyson cordless home tech, Philips Hue ambient lighting, and KitchenAid Artisan essentials designed to transform your space."); },
    get cta() { return tr("Shop Home & Living"); },
    href: "/category/home-living",
    image: "/images/homepage/promo-home.jpg",
    accent: "#0EA5E9",
  },
];

function FlyTowardsChapterCard({
  chapter,
  index,
  isLast,
  progress,
  range,
}: {
  chapter: FlyChapter;
  index: number;
  isLast: boolean;
  progress: ReturnType<typeof useSpring>;
  range: [number, number, number, number];
}) {
  const [enterStart, peakStart, peakEnd, exitEnd] = range;

  // Cinematic full-bleed horizontal curtain-wipe reveal (Chapter 01 starts 100% open; subsequent chapters wipe edge-to-edge)
  const clipLeft = useTransform(
    progress,
    index === 0 ? [0, 1] : [enterStart, peakStart],
    index === 0 ? [0, 0] : [100, 0]
  );
  const clipPath = useTransform(clipLeft, (v) => `inset(0% 0% 0% ${v.toFixed(1)}%)`);

  // Full-bleed background image: pure centered zoom (>= 1.04) covering 100% of the entire section
  const imgScale = useTransform(progress, [enterStart, peakStart, exitEnd], [1.16, 1.08, 1.04]);

  // Text block glides up crisply as the curtain opens (last chapter stays 100% bright)
  const textY = useTransform(
    progress,
    index === 0
      ? isLast
        ? [0, 1]
        : [0, 0.1, peakEnd, exitEnd]
      : isLast
        ? [enterStart, peakStart, 1]
        : [enterStart, peakStart, peakEnd, exitEnd],
    index === 0 ? (isLast ? [0, 0] : [0, 0, 0, -24]) : isLast ? [36, 0, 0] : [36, 0, 0, -24]
  );
  const textOpacity = useTransform(
    progress,
    index === 0
      ? isLast
        ? [0, 1]
        : [0, peakEnd, exitEnd]
      : isLast
        ? [enterStart, peakStart, 1]
        : [enterStart, peakStart, peakEnd, exitEnd],
    index === 0 ? (isLast ? [1, 1] : [1, 1, 0]) : isLast ? [0, 1, 1] : [0, 1, 1, 0]
  );

  const pointerEvents = useTransform(progress, (v) =>
    v >= peakStart - 0.06 && v <= peakEnd + 0.06 ? "auto" : "none"
  );

  return (
    <motion.div
      style={{
        clipPath,
        pointerEvents,
        zIndex: 10 + index,
      }}
      className="absolute inset-0 h-full w-full overflow-hidden will-change-transform"
    >
      {/* 100% Full-Section Edge-to-Edge Background Image (Zero black margins) */}
      <motion.img
        src={chapter.image}
        alt={chapter.title}
        style={{ scale: imgScale }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center will-change-transform"
      />
      {/* Subtle left readability scrim only — keeps full-bleed image vibrant across the entire screen */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/15 sm:bg-gradient-to-r sm:from-black/75 sm:via-black/35 sm:to-transparent" />

      {/* Content aligned to storefront container over the full-bleed image */}
      <div className="sg-container relative z-10 flex h-full flex-col justify-end pb-14 pt-24 sm:justify-center sm:py-20">
        <motion.div
          style={{ y: textY, opacity: textOpacity }}
          className="max-w-xl text-white will-change-transform"
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-black tracking-widest text-white shadow-lg"
            style={{ backgroundColor: chapter.accent }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {chapter.num} / {chapter.total}
          </span>

          <div className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-300">
            {chapter.tag}
          </div>
          <h3 className="mt-2.5 text-3xl sm:text-5xl lg:text-6xl font-black leading-[1.05] tracking-tight drop-shadow-md">
            {chapter.title}
          </h3>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-white/90 drop-shadow-xs">
            {chapter.desc}
          </p>
          <div className="mt-7">
            <Link
              href={chapter.href}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-white px-7 py-3 text-xs font-black uppercase tracking-wider text-zinc-950 shadow-xl transition hover:bg-amber-300"
            >
              <span>{chapter.cta}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

/**
 * Sticky Z-Space Fly-Toward-You Section with full-bleed zooming images
 */
export function FlyTowardsYouSection({
  chapters,
}: {
  chapters?: FlyChapterInput[];
} = {}) {
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.45 });
  const barWidth = useTransform(smooth, [0, 1], ["0%", "100%"]);

  const activeChapters: FlyChapter[] =
    Array.isArray(chapters) && chapters.length > 0
      ? chapters.map((c, i) => ({
          num: String(i + 1).padStart(2, "0"),
          total: String(chapters.length).padStart(2, "0"),
          tag: c.tag || tr("FEATURED STORY"),
          title: c.title || tr("Curated Collection"),
          desc: c.desc || "",
          cta: c.cta || tr("Explore"),
          href: c.href || "/search",
          image: c.image || "/images/homepage/promo-flash.jpg",
          accent: c.accent || "#6366F1",
        }))
      : FLY_CHAPTERS;

  const totalCount = activeChapters.length;
  const computeRange = (i: number): [number, number, number, number] => {
    if (totalCount <= 1) return [0, 0.1, 0.9, 1];
    const step = 1 / totalCount;
    const enterStart = i === 0 ? 0 : Math.max(0, i * step - 0.03);
    const peakStart = i === 0 ? 0.06 : Math.min(0.95, enterStart + step * 0.35);
    const peakEnd = i === totalCount - 1 ? 0.98 : Math.min(0.96, (i + 1) * step - 0.04);
    const exitEnd = i === totalCount - 1 ? 1.05 : Math.min(1, peakEnd + 0.09);
    return [enterStart, peakStart, peakEnd, exitEnd];
  };

  if (reduced) {
    return (
      <section className="bg-[#07090F] py-14 text-white">
        <div className="sg-container grid gap-6 md:grid-cols-3">
          {activeChapters.map((c) => (
            <Link key={c.num} href={c.href} className="relative overflow-hidden rounded-3xl border border-white/10 p-6 min-h-[260px] flex flex-col justify-end">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image} alt={c.title} className="absolute inset-0 h-full w-full object-cover opacity-55" />
              <div className="relative z-10">
                <span className="text-xs font-black text-amber-400">{c.tag}</span>
                <h3 className="mt-1 text-lg font-black">{c.title}</h3>
              </div>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={trackRef}
      aria-label={tr("Immersive Full-Bleed Spotlight")}
      style={{ height: `${Math.max(130, totalCount * 86)}vh` }}
      className="relative w-full"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Full-bleed edge-to-edge chapter layers */}
        <div className="relative h-full w-full">
          {activeChapters.map((ch, idx) => (
            <FlyTowardsChapterCard
              key={`${ch.num}-${idx}`}
              index={idx}
              isLast={idx === totalCount - 1}
              chapter={ch}
              progress={smooth}
              range={computeRange(idx)}
            />
          ))}
        </div>

        {/* Floating glass progress indicator over the top of the image (no black bar) */}
        <div className="pointer-events-none absolute inset-x-0 top-6 z-30">
          <div className="sg-container flex items-center justify-between text-white">
            <div className="inline-flex items-center gap-2 rounded-full bg-black/35 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-[0.2em] backdrop-blur-md border border-white/15">
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              <span>{tr("Curated Universe")}</span>
            </div>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/25 backdrop-blur-sm">
              <motion.div className="h-full rounded-full bg-white" style={{ width: barWidth }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface PageDeckSlide {
  badge: string;
  title: string;
  subtitle: string;
  pills: string[];
  features: Array<{ title: string; desc: string }>;
  cta: string;
  href: string;
  bg: string;
  isLight?: boolean;
  icon: "shield" | "ai" | "marketing";
}

const DECK_PAGES: PageDeckSlide[] = [
  {
    get badge() { return tr("01 · TRUSTED, SECURED & AUDITED"); },
    get title() { return tr("Enterprise Security & Audited Trust Badges"); },
    get subtitle() { return tr("Every transaction, seller payout, and delivery handover is protected by audited compliance, encrypted payment rails, and verified authenticity seals."); },
    pills: [
      "256-Bit SSL Encrypted",
      "PCI-DSS Compliant",
      "ISO 27001 Ready",
      "Audited Escrow",
      "6-Digit Delivery OTP",
      "Verified Seller KYC",
    ],
    features: [
      { get title() { return tr("Audited Multi-Vendor Escrow"); }, get desc() { return tr("Funds stay protected until verified doorstep handover."); } },
      { get title() { return tr("100% Authentic Brand Seal"); }, get desc() { return tr("Zero counterfeit tolerance with official warranty checks."); } },
      { get title() { return tr("Encrypted Local & Global Pay"); }, get desc() { return tr("bKash, Nagad, SSLCommerz, Stripe & PayPal certified."); } },
    ],
    get cta() { return tr("Verified Sellers"); },
    href: "/sellers",
    bg: "linear-gradient(135deg, #0D111A 0%, #162235 55%, #0C1821 100%)",
    icon: "shield",
  },
  {
    get badge() { return tr("02 · SEAMLESS ORDER & AI FACILITIES"); },
    get title() { return tr("Seamless Order System Powered by Full-Stack AI"); },
    get subtitle() { return tr("From instant 1-click floating cart and 64-district courier tracking to AI shopping assistants, smart recommendations, and automated support."); },
    pills: [
      "AI Shopping Assistant",
      "Smart Semantic Search",
      "1-Click Floating Cart",
      "Live Courier Tracking",
      "AI Product Insights",
      "Automated RMA & Refunds",
    ],
    features: [
      { get title() { return tr("AI Commerce Copilot"); }, get desc() { return tr("Ask natural questions, compare specs & find exact matches."); } },
      { get title() { return tr("Frictionless Checkout"); }, get desc() { return tr("Multi-currency BDT/USD switching with instant order status."); } },
      { get title() { return tr("Smart Inventory & Routing"); }, get desc() { return tr("Real-time stock sync across Pathao, Steadfast & DHL."); } },
    ],
    get cta() { return tr("Try AI Assistant"); },
    href: "/ai-assistant",
    bg: "linear-gradient(135deg, #1E1338 0%, #3B1248 50%, #7F1D1D 100%)",
    icon: "ai",
  },
  {
    get badge() { return tr("03 · MARKETING & GROWTH FACILITIES"); },
    get title() { return tr("Built-In Marketing, Loyalty & Conversion Engine"); },
    get subtitle() { return tr("Supercharge repeat purchases with flash deal countdowns, dynamic promo codes, club points, affiliate referrals, and Meta catalog automation."); },
    pills: [
      "Flash Deals & Countdowns",
      "Dynamic Promo Coupons",
      "Club Points & Rewards",
      "Affiliate & Referrals",
      "Newsletter Automation",
      "Meta Catalog Sync",
    ],
    features: [
      { get title() { return tr("High-Converting Flash Deals"); }, get desc() { return tr("Scheduled campaign drops with live urgency timers."); } },
      { get title() { return tr("Loyalty & Affiliate Engine"); }, get desc() { return tr("Reward shoppers with club points & referral commissions."); } },
      { get title() { return tr("Omnichannel Retargeting"); }, get desc() { return tr("Automated Meta/Social product feeds & email campaigns."); } },
    ],
    get cta() { return tr("Explore Flash Deals"); },
    href: "/flash-deals",
    bg: "linear-gradient(135deg, #FFFFFF 0%, #F1F5F9 55%, #E2E8F0 100%)",
    isLight: true,
    icon: "marketing",
  },
];

function DeckBadgeIcon({ type, isLight }: { type: PageDeckSlide["icon"]; isLight?: boolean }) {
  const cls = `h-4 w-4 ${isLight ? "text-[#C9321F]" : "text-amber-300"}`;
  if (type === "shield") return <ShieldCheck className={cls} />;
  if (type === "ai") return <Bot className={cls} />;
  return <Megaphone className={cls} />;
}

/**
 * Sticky Stacked Page-Turn Deck ("page bodalanor moto")
 */
export function PageTurnDeckSection() {
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 115, damping: 24, mass: 0.45 });

  // Horizontal 3D Card-Fan / Wallet Swipe Deck transforms
  const p1X = useTransform(smooth, [0, 0.45, 0.92], ["0%", "-6%", "-11%"]);
  const p1Scale = useTransform(smooth, [0, 0.45, 0.92], [1, 0.92, 0.85]);
  const p1Rotate = useTransform(smooth, [0, 0.45, 0.92], [0, -2.2, -4]);
  const p1Opacity = useTransform(smooth, [0, 0.45, 0.88], [1, 0.62, 0.25]);

  const p2X = useTransform(smooth, [0.06, 0.46, 0.94], ["108%", "0%", "-5%"]);
  const p2Scale = useTransform(smooth, [0.06, 0.46, 0.94], [0.94, 1, 0.92]);
  const p2Rotate = useTransform(smooth, [0.06, 0.46, 0.94], [5, 0, -2]);
  const p2Opacity = useTransform(smooth, [0.04, 0.16, 0.94], [0, 1, 0.68]);

  const p3X = useTransform(smooth, [0.5, 0.9], ["108%", "0%"]);
  const p3Scale = useTransform(smooth, [0.5, 0.9], [0.94, 1]);
  const p3Rotate = useTransform(smooth, [0.5, 0.9], [5, 0]);
  const p3Opacity = useTransform(smooth, [0.48, 0.6], [0, 1]);

  const renderPageContent = (slide: PageDeckSlide) => {
    const isLight = Boolean(slide.isLight);
    return (
      <div
        className={`flex h-full w-full flex-col justify-between rounded-[32px] p-6 sm:p-10 shadow-[0_-24px_60px_-15px_rgba(0,0,0,0.45)] border ${
          isLight ? "border-slate-300/80 text-slate-950" : "border-white/15 text-white"
        }`}
        style={{ background: slide.bg }}
      >
        {/* Top Row: Badge + CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] ${
              isLight ? "bg-slate-900/8 text-slate-900" : "bg-white/12 text-white"
            }`}
          >
            <DeckBadgeIcon type={slide.icon} isLight={isLight} />
            {slide.badge}
          </span>
          <Link
            href={slide.href}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 py-2 text-xs font-black uppercase tracking-wider transition ${
              isLight
                ? "bg-[#C9321F] text-white hover:bg-[#a82617]"
                : "bg-white text-zinc-950 hover:bg-amber-300"
            }`}
          >
            <span>{slide.cta}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Middle Row: Asymmetric 2-Column Headline + Verified Pills */}
        <div className="grid gap-6 lg:grid-cols-12 items-center my-auto py-4">
          <div className="lg:col-span-7">
            <h3 className="text-2xl sm:text-4xl lg:text-[42px] font-black leading-[1.08] tracking-tight">
              {slide.title}
            </h3>
            <p
              className={`mt-3 text-sm sm:text-base leading-relaxed max-w-xl ${
                isLight ? "text-slate-600" : "text-white/80"
              }`}
            >
              {slide.subtitle}
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-wrap gap-2">
            {slide.pills.map((pill) => (
              <span
                key={pill}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                  isLight
                    ? "border-slate-300/80 bg-white/90 text-slate-800 shadow-2xs"
                    : "border-white/15 bg-white/10 text-white backdrop-blur-md"
                }`}
              >
                {slide.icon === "shield" ? (
                  <Lock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                ) : slide.icon === "ai" ? (
                  <Cpu className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5 text-[#C9321F] shrink-0" />
                )}
                {tr(pill)}
              </span>
            ))}
          </div>
        </div>

        {/* Bottom Row: 3 Structured Feature Cards */}
        <div className="grid gap-3 sm:grid-cols-3 border-t pt-5 border-current/15">
          {slide.features.map((feat) => (
            <div
              key={feat.title}
              className={`rounded-2xl border p-3.5 ${
                isLight
                  ? "border-slate-200 bg-white/80"
                  : "border-white/12 bg-white/6 backdrop-blur-sm"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                {slide.icon === "shield" ? (
                  <Award className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : slide.icon === "ai" ? (
                  <CheckCircle2 className="h-4 w-4 text-amber-300 shrink-0" />
                ) : (
                  <Gift className="h-4 w-4 text-[#C9321F] shrink-0" />
                )}
                <span>{feat.title}</span>
              </div>
              <p
                className={`mt-1 text-[11px] leading-relaxed ${
                  isLight ? "text-slate-600" : "text-white/70"
                }`}
              >
                {feat.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (reduced) {
    return (
      <section className="sg-container py-12 space-y-6">
        {DECK_PAGES.map((slide) => (
          <div key={slide.badge}>{renderPageContent(slide)}</div>
        ))}
      </section>
    );
  }

  return (
    <section
      ref={trackRef}
      aria-label={tr("Page-Turn Editorial Deck")}
      className="relative h-[250vh] bg-[#F4F5F8]"
    >
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden">
        <div
          className="sg-container relative h-[78vh] max-h-[600px] w-full"
          style={{ perspective: "1400px" }}
        >
          <motion.div
            style={{ x: p1X, scale: p1Scale, rotate: p1Rotate, opacity: p1Opacity }}
            className="absolute inset-0 will-change-transform"
          >
            {renderPageContent(DECK_PAGES[0])}
          </motion.div>

          <motion.div
            style={{ x: p2X, scale: p2Scale, rotate: p2Rotate, opacity: p2Opacity }}
            className="absolute inset-0 will-change-transform"
          >
            {renderPageContent(DECK_PAGES[1])}
          </motion.div>

          <motion.div
            style={{ x: p3X, scale: p3Scale, rotate: p3Rotate, opacity: p3Opacity }}
            className="absolute inset-0 will-change-transform"
          >
            {renderPageContent(DECK_PAGES[2])}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
