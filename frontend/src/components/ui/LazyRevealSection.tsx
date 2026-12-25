"use client";

import React, { useEffect, useRef, useState } from "react";
import { ProductGridSkeleton } from "@/components/skeletons";

/**
 * Smooth IntersectionObserver lazy-load wrapper for below-the-fold sections.
 * Displays a lightweight skeleton placeholder until the section approaches the viewport,
 * then reveals smoothly with composite-only opacity/transform transitions.
 */
export function LazyRevealSection({
  children,
  minHeight = 220,
  skeleton,
  eager = false,
}: {
  children: React.ReactNode;
  minHeight?: number;
  skeleton?: React.ReactNode;
  eager?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(eager);

  useEffect(() => {
    if (eager || visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [eager, visible]);

  return (
    <div ref={ref} style={{ minHeight: visible ? undefined : `${minHeight}px` }}>
      {visible ? (
        <div className="animate-in fade-in duration-300">{children}</div>
      ) : (
        skeleton || (
          <div className="sg-container py-8">
            <ProductGridSkeleton count={4} />
          </div>
        )
      )}
    </div>
  );
}
