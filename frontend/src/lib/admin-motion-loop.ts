type FrameTask = (dt: number, now: number) => boolean | void;

const tasks = new Set<FrameTask>();
let rafId = 0;
let last = 0;

function frame(now: number) {
  rafId = 0;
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
  if (tasks.size > 0) {
    rafId = window.requestAnimationFrame(frame);
  } else {
    last = 0;
  }
}

/**
 * One shared requestAnimationFrame loop for every admin motion effect.
 * Tasks get a clamped delta time (seconds) so motion feels the same at 60Hz and 120Hz.
 * Return `false` from a task to stop it. The loop sleeps when no task is active.
 */
/** True when admin animations are on and the OS does not ask for reduced motion. */
export function adminMotionEnabled(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.getAttribute("data-admin-motion") === "off") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  return true;
}

export function subscribeAdminFrame(task: FrameTask): () => void {
  tasks.add(task);
  if (!rafId && typeof window !== "undefined") {
    last = 0;
    rafId = window.requestAnimationFrame(frame);
  }
  return () => {
    tasks.delete(task);
  };
}
