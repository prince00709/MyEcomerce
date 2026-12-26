"use client";

import { useEffect, useRef } from "react";

/** Facebook social comments plugin for product pages (Google/Facebook tab setting). */
export function FacebookComments({ appId }: { appId: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !appId) return;
    const container = containerRef.current;
    if (container) {
      container.setAttribute("data-href", window.location.href);
    }

    window.fbAsyncInit = function () {
      if (window.FB) {
        window.FB.init({ appId, xfbml: true, version: "v19.0" });
      }
    };

    const existing = document.getElementById("facebook-jssdk");
    if (!existing) {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.src = `https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v19.0&appId=${encodeURIComponent(appId)}`;
      document.body.appendChild(script);
    } else if (window.FB?.XFBML && container) {
      window.FB.XFBML.parse(container);
    }
  }, [appId]);

  if (!appId) return null;

  return (
    <div className="mt-8 rounded-xl border border-[var(--sg-border)] bg-white p-4">
      <div id="fb-root" />
      <div
        ref={containerRef}
        className="fb-comments"
        data-width="100%"
        data-numposts="5"
      />
    </div>
  );
}
