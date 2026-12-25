"use client";

export interface CartFlyMeta {
  image?: string;
  sourceEl?: HTMLElement | null;
  sourceRect?: DOMRect | null;
  accentColor?: string;
}

export interface CartFlyEvent {
  id: string;
  direction: "in" | "out";
  image: string;
  startX: number;
  startY: number;
  startSize: number;
  controlX: number;
  controlY: number;
  endX: number;
  endY: number;
  endSize: number;
  durationMs: number;
  accentColor: string;
}

type Listener = (event: CartFlyEvent) => void;
const listeners = new Set<Listener>();

export function subscribeCartFly(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(event: CartFlyEvent) {
  listeners.forEach((fn) => fn(event));
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Find the currently visible header cart button */
export function findVisibleCartTarget(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-cart-target="true"]')
  );
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0) {
      return el;
    }
  }
  return null;
}

function pulseCartTarget(className: "cart-target-bump" | "cart-target-eject") {
  const target = findVisibleCartTarget();
  if (!target) return;
  target.classList.remove("cart-target-bump", "cart-target-eject");
  // Force reflow so rapid consecutive adds/removes replay cleanly
  void target.offsetWidth;
  target.classList.add(className);
  window.setTimeout(() => {
    target.classList.remove(className);
  }, 560);
}

/** Resolve the best product image + bounding rect from an explicit element or active click target */
function resolveOrigin(meta?: CartFlyMeta): { rect: DOMRect | null; image: string } {
  let image = meta?.image || "";
  if (meta?.sourceRect) {
    return { rect: meta.sourceRect, image };
  }

  const baseEl =
    meta?.sourceEl ||
    (typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null);

  if (baseEl) {
    // If baseEl itself is an image or explicitly tagged as product image
    if (baseEl.tagName === "IMG") {
      const img = baseEl as HTMLImageElement;
      return {
        rect: img.getBoundingClientRect(),
        image: image || img.currentSrc || img.src || "",
      };
    }

    // Look for a product card / container around the clicked button
    const container =
      baseEl.closest<HTMLElement>("[data-product-card='true']") ||
      baseEl.closest<HTMLElement>("article") ||
      baseEl.parentElement?.parentElement;

    if (container) {
      const taggedImg = container.querySelector<HTMLImageElement>(
        'img[data-product-image="true"], img'
      );
      if (taggedImg) {
        const r = taggedImg.getBoundingClientRect();
        if (r.width > 12 && r.height > 12) {
          return {
            rect: r,
            image: image || taggedImg.currentSrc || taggedImg.src || "",
          };
        }
      }
    }

    const fallbackRect = baseEl.getBoundingClientRect();
    if (fallbackRect.width > 0 && fallbackRect.height > 0) {
      return { rect: fallbackRect, image };
    }
  }

  return { rect: null, image };
}

/**
 * Launch a product thumbnail along a curved parabolic arc from the card into the Cart icon.
 * Returns the landing duration in ms (0 when reduced-motion is enabled).
 */
export function triggerFlyToCart(meta?: CartFlyMeta): number {
  if (typeof window === "undefined" || prefersReducedMotion()) return 0;

  const targetEl = findVisibleCartTarget();
  const targetRect = targetEl?.getBoundingClientRect();

  const endX = targetRect
    ? targetRect.left + targetRect.width / 2
    : window.innerWidth - 54;
  const endY = targetRect ? targetRect.top + targetRect.height / 2 : 36;

  const { rect: originRect, image } = resolveOrigin(meta);

  const startX = originRect
    ? originRect.left + originRect.width / 2
    : window.innerWidth / 2;
  const startY = originRect
    ? originRect.top + originRect.height / 2
    : window.innerHeight * 0.55;

  const startSize = originRect
    ? Math.max(60, Math.min(96, Math.min(originRect.width, originRect.height) * 0.52))
    : 76;

  const dx = endX - startX;
  const dy = endY - startY;
  const distance = Math.hypot(dx, dy);
  const durationMs = Math.round(Math.max(540, Math.min(760, 460 + distance * 0.22)));

  // High parabolic arc peak above the straight line
  const arcLift = Math.max(115, Math.min(220, distance * 0.28));
  const controlX = startX + dx * 0.42;
  const controlY = Math.min(startY, endY) - arcLift;

  emit({
    id: `fly-in-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    direction: "in",
    image,
    startX,
    startY,
    startSize,
    controlX,
    controlY,
    endX,
    endY,
    endSize: 22,
    durationMs,
    accentColor: meta?.accentColor || "#E31824",
  });

  window.setTimeout(() => {
    pulseCartTarget("cart-target-bump");
  }, Math.max(100, durationMs - 40));

  return durationMs;
}

/**
 * Launch a reverse "pop out of cart" parabolic arc when an item is removed from the cart.
 */
export function triggerFlyOutOfCart(meta?: CartFlyMeta): number {
  if (typeof window === "undefined" || prefersReducedMotion()) return 0;

  const targetEl = findVisibleCartTarget();
  const targetRect = targetEl?.getBoundingClientRect();

  // If a specific cart-row element was passed (e.g. from SideCartDrawer or /cart), launch from it;
  // otherwise launch right out of the header cart icon!
  let originRect: DOMRect | null = meta?.sourceRect || null;
  if (!originRect && meta?.sourceEl) {
    const r = meta.sourceEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) originRect = r;
  }

  const startX = originRect
    ? originRect.left + originRect.width / 2
    : targetRect
    ? targetRect.left + targetRect.width / 2
    : window.innerWidth - 64;
  const startY = originRect
    ? originRect.top + originRect.height / 2
    : targetRect
    ? targetRect.top + targetRect.height / 2
    : 40;

  // Arc outward to the left & downward cleanly
  const isRightSide = startX > window.innerWidth * 0.5;
  const endX = isRightSide ? startX - 175 : startX + 175;
  const endY = Math.min(window.innerHeight - 40, startY + 150);
  const controlX = startX + (endX - startX) * 0.45;
  const controlY = Math.max(24, startY - 95);

  const durationMs = 540;

  pulseCartTarget("cart-target-eject");

  emit({
    id: `fly-out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    direction: "out",
    image: meta?.image || "",
    startX,
    startY,
    startSize: originRect ? Math.max(46, Math.min(68, originRect.width)) : 40,
    controlX,
    controlY,
    endX,
    endY,
    endSize: 28,
    durationMs,
    accentColor: "#EF4444",
  });

  return durationMs;
}
