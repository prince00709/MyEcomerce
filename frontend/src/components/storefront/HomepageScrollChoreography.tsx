"use client";

import React, { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const VIEWPORT_ONCE = { once: true, amount: 0.14 } as const;

/**
 * Hairline 2px top scroll progress bar driven by Framer Motion useScroll + useSpring
 */
export function ScrollProgressHairline() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[80] h-[2.5px] origin-left bg-[#C9321F]"
      style={{ scaleX }}
    />
  );
}

/**
 * 1A. Word-by-word masked headline reveal for the Bento Hero
 */
export function MaskedWordReveal({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const words = text.split(" ");

  if (reduced) {
    return <h1 className={className}>{text}</h1>;
  }

  return (
    <h1 className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden align-bottom me-[0.26em]"
        >
          <motion.span
            className="inline-block"
            initial={{ y: "110%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{
              duration: 0.62,
              delay: 0.08 + idx * 0.045,
              ease: EASE_OUT,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

/**
 * 1B. Bento Hero scroll-scrubbed parallax container (background image + counter-offset right stack)
 */
export function HeroParallaxStage({
  leftBgImage,
  leftBgAlt,
  leftContent,
  rightContent,
}: {
  leftBgImage: string;
  leftBgAlt: string;
  leftContent: React.ReactNode;
  rightContent: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });

  const bgY = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [0, 48]);
  const bgScale = useTransform(scrollYProgress, [0, 1], reduced ? [1, 1] : [1.04, 1.13]);
  const rightStackY = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [0, -20]);

  return (
    <div ref={stageRef} className="grid gap-4 lg:grid-cols-12">
      {/* Left: Editorial Hero Image Banner */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 24, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: EASE_OUT }}
        className="group lg:col-span-8 relative overflow-hidden rounded-3xl bg-zinc-950 p-7 sm:p-10 text-white min-h-[380px] flex flex-col justify-between"
      >
        <motion.img
          src={leftBgImage}
          alt={leftBgAlt}
          style={{ y: bgY, scale: bgScale }}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 will-change-transform"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950/95 via-zinc-950/75 to-zinc-950/25" />
        {leftContent}
      </motion.div>

      {/* Right: Video Showcase + Image Promo Stack with counter-offset parallax */}
      <motion.div
        initial={reduced ? false : { opacity: 0, x: 36 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.72, delay: 0.14, ease: EASE_OUT }}
        style={{ y: rightStackY }}
        className="lg:col-span-4 grid grid-rows-2 gap-4 will-change-transform"
      >
        {rightContent}
      </motion.div>
    </div>
  );
}

/**
 * 2. Shop by Category: Expanding horizontal clip mask + center-out tile ripple
 */
export function CategoryClipSection({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  if (reduced) return <section>{children}</section>;

  return (
    <motion.section
      initial={{ opacity: 0, clipPath: "inset(0 10% 0 10% round 16px)" }}
      whileInView={{ opacity: 1, clipPath: "inset(0 0% 0 0% round 0px)" }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.76, ease: EASE_OUT }}
    >
      {children}
    </motion.section>
  );
}

export function CategoryRippleTile({
  index,
  total,
  children,
}: {
  index: number;
  total: number;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const center = (total - 1) / 2;
  const distFromCenter = Math.abs(index - center);

  if (reduced) return <>{children}</>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 22, scale: 0.92 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={VIEWPORT_ONCE}
      transition={{
        duration: 0.56,
        delay: distFromCenter * 0.065,
        ease: EASE_OUT,
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * 3A. Section Header with animated left-to-right border-b-2 line draw
 */
export function AnimatedSectionHeader({
  title,
  action,
}: {
  title: string;
  action: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  return (
    <div className="relative mb-4 pb-2.5">
      <div className="flex items-center justify-between gap-3">
        <motion.h2
          initial={reduced ? false : { opacity: 0, x: -20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          className="text-base font-black uppercase tracking-wider text-zinc-950"
        >
          {title}
        </motion.h2>
        <motion.div
          initial={reduced ? false : { opacity: 0, x: 16 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
        >
          {action}
        </motion.div>
      </div>
      <motion.span
        aria-hidden="true"
        initial={reduced ? false : { scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.72, delay: 0.05, ease: EASE_OUT }}
        className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-zinc-950"
      />
    </div>
  );
}

/**
 * 3B. Featured Products: Diagonal wave stagger item (capped <= 0.32s)
 */
export function DiagonalWaveItem({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  const col = index % 5;
  const row = Math.floor(index / 5);
  const delay = Math.min(0.32, (col + row) * 0.055);

  return (
    <motion.div
      initial={{ opacity: 0, y: 36, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.58, delay, ease: EASE_OUT }}
      className="h-full"
    >
      {children}
    </motion.div>
  );
}

/**
 * 4. Trending & Best Sellers: Scroll-linked horizontal momentum drift + gentle scale settle
 */
export function ScrubbedDriftSection({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "start 0.42"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 26,
    mass: 0.5,
  });

  const x = useTransform(smoothProgress, [0, 1], reduced ? [0, 0] : [36, 0]);
  const scale = useTransform(smoothProgress, [0, 1], reduced ? [1, 1] : [0.965, 1]);
  const opacity = useTransform(smoothProgress, [0, 0.45, 1], reduced ? [1, 1, 1] : [0.15, 0.85, 1]);

  return (
    <section ref={ref} className="overflow-x-clip">
      <motion.div style={{ x, scale, opacity }} className="will-change-transform">
        {children}
      </motion.div>
    </section>
  );
}

/**
 * 5. New Arrivals: 3D perspective unfold item (rotateX: 11deg -> 0deg, transformOrigin: top center)
 */
export function PerspectiveUnfoldItem({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  const col = index % 5;
  const delay = col * 0.065;

  return (
    <div style={{ perspective: "1200px" }} className="h-full">
      <motion.div
        initial={{ opacity: 0, rotateX: 11, y: 44 }}
        whileInView={{ opacity: 1, rotateX: 0, y: 0 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.66, delay, ease: EASE_OUT }}
        style={{ transformOrigin: "top center" }}
        className="h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * 6. 3D Product Showcase: Scroll-scrubbed stage elevation (scale 0.95 -> 1, borderRadius 32 -> 0)
 */
export function ShowcaseStageElevation({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "start 0.35"],
  });

  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const scale = useTransform(smooth, [0, 1], reduced ? [1, 1] : [0.95, 1]);
  const borderRadius = useTransform(smooth, [0, 1], reduced ? [0, 0] : [32, 0]);
  const y = useTransform(smooth, [0, 1], reduced ? [0, 0] : [36, 0]);

  return (
    <div ref={ref} className={`overflow-x-clip ${className}`}>
      <motion.div
        style={{ scale, borderRadius, y }}
        className="overflow-hidden will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * 7. Dual Promo Banners: Opposing split-screen convergence driven by scroll progress
 */
export function SplitConvergenceBanners({
  leftCard,
  rightCard,
}: {
  leftCard: React.ReactNode;
  rightCard: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "start 0.55"],
  });

  const smooth = useSpring(scrollYProgress, { stiffness: 130, damping: 24 });
  const leftX = useTransform(smooth, [0, 1], reduced ? [0, 0] : [-56, 0]);
  const rightX = useTransform(smooth, [0, 1], reduced ? [0, 0] : [56, 0]);
  const opacity = useTransform(smooth, [0, 0.5, 1], reduced ? [1, 1, 1] : [0.1, 0.85, 1]);

  return (
    <div ref={ref} className="grid gap-4 md:grid-cols-2 overflow-x-clip">
      <motion.div style={{ x: leftX, opacity }} className="will-change-transform h-full">
        {leftCard}
      </motion.div>
      <motion.div style={{ x: rightX, opacity }} className="will-change-transform h-full">
        {rightCard}
      </motion.div>
    </div>
  );
}

/**
 * 8. Why Shop with MarketHub: Coordinated 3-column elevation (varied y offsets: 44, 24, 44)
 */
export function CoordinatedPillarItem({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  const yOffset = index === 1 ? 24 : 44;
  const delay = index === 1 ? 0.04 : 0.14;

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset, scale: 0.94 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.64, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/**
 * 9. Testimonials: Depth-of-field blur-to-sharp focus reveal staggered left-to-right
 */
export function DepthBlurTestimonialItem({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.97, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.68, delay: index * 0.1, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/**
 * 10. Newsletter Band: Cinematic vertical curtain clip-path reveal leading into footer
 */
export function CurtainClipReveal({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;

  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 28,
        clipPath: "inset(100% 0% 0% 0% round 16px)",
      }}
      whileInView={{
        opacity: 1,
        y: 0,
        clipPath: "inset(0% 0% 0% 0% round 16px)",
      }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.78, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
