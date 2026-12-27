type FrameTask = (dt: number, now: number) => boolean | void;
type MotionChangeListener = (enabled: boolean) => void;

const tasks = new Set<FrameTask>();
const motionListeners = new Set<MotionChangeListener>();
let rafId = 0;
let last = 0;
let visibilityBound = false;
let motionWatcherBound = false;
let cachedReducedMotion = false;
let cachedMotionOff = false;

function computeEnabled(): boolean {
  return !cachedMotionOff && !cachedReducedMotion;
}

function notifyMotionListeners() {
  const enabled = computeEnabled();
  for (const listener of Array.from(motionListeners)) {
    try {
      listener(enabled);
    } catch {
      // ignore listener errors
    }
  }
}

function ensureMotionWatcher() {
  if (motionWatcherBound || typeof window === "undefined" || typeof document === "undefined") return;
  motionWatcherBound = true;

  cachedMotionOff = document.documentElement.getAttribute("data-admin-motion") === "off";

  const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  cachedReducedMotion = Boolean(mq?.matches);

  if (mq) {
    const onMqChange = (e: MediaQueryListEvent) => {
      if (cachedReducedMotion === e.matches) return;
      cachedReducedMotion = e.matches;
      notifyMotionListeners();
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onMqChange);
    }
  }

  if (typeof MutationObserver !== "undefined") {
    const obs = new MutationObserver(() => {
      const nextOff = document.documentElement.getAttribute("data-admin-motion") === "off";
      if (nextOff === cachedMotionOff) return;
      cachedMotionOff = nextOff;
      notifyMotionListeners();
    });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-admin-motion"],
    });
  }
}

function ensureVisibilityWatcher() {
  if (visibilityBound || typeof document === "undefined") return;
  visibilityBound = true;

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      last = 0;
    } else if (tasks.size > 0 && !rafId) {
      last = 0;
      rafId = window.requestAnimationFrame(frame);
    }
  });
}

function frame(now: number) {
  rafId = 0;
  if (typeof document !== "undefined" && document.hidden) {
    last = 0;
    return;
  }
  const dt = last ? Math.min(0.04, Math.max(0.001, (now - last) / 1000)) : 1 / 60;
  last = now;
  for (const task of Array.from(tasks)) {
    let keep = true;
    try {
      keep = task(dt, now) !== false;
    } catch {
      keep = false;
    }
    if (!keep) tasks.delete(task);
  }
  if (tasks.size > 0 && (typeof document === "undefined" || !document.hidden)) {
    rafId = window.requestAnimationFrame(frame);
  } else {
    last = 0;
  }
}

/** True when OS prefers-reduced-motion is active (cached with live MediaQueryList updates). */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  ensureMotionWatcher();
  return cachedReducedMotion;
}

/** True when admin animations are on and the OS does not ask for reduced motion. */
export function adminMotionEnabled(): boolean {
  if (typeof document === "undefined") return false;
  ensureMotionWatcher();
  return computeEnabled();
}

/** Subscribe to changes in adminMotionEnabled() without creating extra MutationObservers. */
export function onAdminMotionChange(listener: MotionChangeListener): () => void {
  ensureMotionWatcher();
  motionListeners.add(listener);
  return () => {
    motionListeners.delete(listener);
  };
}

/**
 * One shared requestAnimationFrame loop for every admin motion effect.
 * Tasks get a clamped delta time (seconds) so motion feels the same at 60Hz and 120Hz.
 * Return `false` from a task to stop it. The loop sleeps when idle or when the tab is hidden.
 */
export function subscribeAdminFrame(task: FrameTask): () => void {
  ensureVisibilityWatcher();
  tasks.add(task);
  if (!rafId && typeof window !== "undefined" && (typeof document === "undefined" || !document.hidden)) {
    last = 0;
    rafId = window.requestAnimationFrame(frame);
  }
  return () => {
    tasks.delete(task);
    if (tasks.size === 0 && rafId && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      last = 0;
    }
  };
}
