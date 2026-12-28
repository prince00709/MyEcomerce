/**
 * Client-side defense-in-depth HTML sanitizer for CMS page rendering.
 * Server already runs CmsHtmlSanitizer, and this ensures no unsafe tags,
 * event handlers, or javascript: URLs can reach dangerouslySetInnerHTML.
 */
export function sanitizeCmsHtml(raw?: string | null): string {
  const input = (raw || "").trim();
  if (!input) return "";

  let clean = input
    .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?\2/gi, '$1="#"');

  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(clean, "text/html");
      const forbidden = doc.querySelectorAll(
        "script,style,iframe,object,embed,applet,form,input,button,textarea,select,meta,link,base"
      );
      forbidden.forEach((node) => node.remove());
      doc.body.querySelectorAll("*").forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();
          if (name.startsWith("on") || name === "srcdoc") {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "style" && /(expression|javascript:|vbscript:|url\s*\(|@import|behavior\s*:)/i.test(val)) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "href" || name === "src") {
            const norm = val.replace(/\s+/g, "").toLowerCase();
            const safe =
              (val.startsWith("/") && !val.startsWith("//")) ||
              val.startsWith("#") ||
              norm.startsWith("https://") ||
              norm.startsWith("http://") ||
              (name === "href" && (norm.startsWith("mailto:") || norm.startsWith("tel:")));
            if (!safe) el.removeAttribute(attr.name);
          }
          if (name === "target" && val === "_blank") {
            el.setAttribute("rel", "noopener noreferrer");
          }
        }
      });
      clean = doc.body.innerHTML;
    } catch {
      // keep regex-sanitized fallback
    }
  }

  return clean;
}
