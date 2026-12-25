export function splitHref(href: string) {
  const [path, query = ""] = href.split("?");
  return { path, query };
}

export function hrefIsCurrent(href: string, pathname: string, search: string) {
  const { path, query } = splitHref(href);
  const pathMatch = pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
  if (!pathMatch) return false;
  const current = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!query) return current.toString() === "";
  const wanted = new URLSearchParams(query);
  for (const [key, value] of wanted.entries()) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

export function pathnameInModule(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}