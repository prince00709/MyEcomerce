declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

const loadingScripts = new Map<string, Promise<void>>();

function loadRecaptchaScript(siteKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.grecaptcha?.execute) return Promise.resolve();
  const existing = loadingScripts.get(siteKey);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.id = "sg-recaptcha-script";
    script.async = true;
    script.defer = true;
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load reCAPTCHA"));
    document.head.appendChild(script);
  });
  loadingScripts.set(siteKey, promise);
  return promise;
}

export async function getRecaptchaToken(
  siteKey: string | null | undefined,
  action: string
): Promise<string | null> {
  if (!siteKey || typeof window === "undefined") return null;
  try {
    await loadRecaptchaScript(siteKey);
    if (!window.grecaptcha?.ready || !window.grecaptcha?.execute) return null;
    await new Promise<void>((resolve) => window.grecaptcha!.ready(() => resolve()));
    return await window.grecaptcha.execute(siteKey, { action });
  } catch {
    return null;
  }
}
