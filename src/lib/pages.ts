// Multi-page sites. Every page of a site is stored together in sites.html as one "bundle":
// the home page first, then each extra page after a marker like <!-- webster:page /about -->.
// Keeping one text value means versions, refreshes, restores and handovers move every page at once.

export type PageDef = { id: string; path: string; label: string; hint: string };

/** Pages an owner can add. The agent builds each one in the home page's design. */
export const PAGE_OPTIONS: PageDef[] = [
  { id: "about", path: "/about", label: "About", hint: "The story, the people, what makes the business different" },
  { id: "services", path: "/services", label: "Services or menu", hint: "Everything the business offers, with prices where the owner gave them" },
  { id: "gallery", path: "/gallery", label: "Gallery", hint: "A photo gallery of the work, products or place" },
  { id: "contact", path: "/contact", label: "Contact", hint: "Contact form, phone, email, address, opening hours and a map link" },
  { id: "faq", path: "/faq", label: "FAQ", hint: "Answers to the questions customers ask most" },
  { id: "shop", path: "/shop", label: "Shop", hint: "The online store" },
  { id: "book", path: "/book", label: "Book online", hint: "The booking calendar" },
];

export const MAX_EXTRA_PAGES = PAGE_OPTIONS.length;

const MARK = /<!--\s*webster:page\s+(\/[a-z0-9-]*)\s*-->\s*/gi;

export type Page = { path: string; html: string };

/** Splits a stored bundle into its pages. A site saved before multi-page support is one home page. */
export function parseBundle(bundle: string | null | undefined): Page[] {
  if (!bundle) return [];
  const pages: Page[] = [];
  const marks = [...bundle.matchAll(MARK)];
  const home = (marks.length ? bundle.slice(0, marks[0].index) : bundle).trim();
  pages.push({ path: "/", html: home });
  marks.forEach((m, i) => {
    const start = m.index! + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index! : bundle.length;
    const html = bundle.slice(start, end).trim();
    if (html) pages.push({ path: m[1].toLowerCase(), html });
  });
  return pages;
}

export function joinBundle(pages: Page[]): string {
  const home = pages.find((p) => p.path === "/");
  const rest = pages.filter((p) => p.path !== "/");
  return [home?.html ?? "", ...rest.map((p) => `<!-- webster:page ${p.path} -->\n${p.html}`)].join("\n");
}

/** The home page alone, for previews. */
export function homeHtml(bundle: string | null | undefined): string {
  return parseBundle(bundle)[0]?.html ?? "";
}

/** One page by its path ("/", "/about", "/about/"). */
export function pageAt(bundle: string | null | undefined, path: string): string | null {
  const clean = ("/" + path.replace(/^\/+|\/+$/g, "")).toLowerCase();
  return parseBundle(bundle).find((p) => p.path === clean)?.html ?? null;
}

export function pagePaths(bundle: string | null | undefined): string[] {
  return parseBundle(bundle).map((p) => p.path);
}

/** Extra pages the owner chose, in a fixed order. Shop and Book only when those features are on. */
export function wantedPages(site: { pages?: string[] | null; store_enabled?: boolean; bookings_enabled?: boolean }): PageDef[] {
  const chosen = new Set(site.pages ?? []);
  if (site.store_enabled) chosen.add("shop");
  if (site.bookings_enabled) chosen.add("book");
  return PAGE_OPTIONS.filter((p) => chosen.has(p.id));
}

/**
 * Published under /s/<slug>, links like href="/about" would leave the site. This points links to the
 * site's own pages at /s/<slug>/about instead. On its own domain the site is served at the root and needs no change.
 */
export function prefixPageLinks(html: string, prefix: string, paths: string[]): string {
  if (!prefix) return html;
  const known = new Set(paths);
  return html.replace(/(href\s*=\s*["'])(\/[a-z0-9-]*)(\/?)(#[^"']*)?(["'])/gi, (all, open, p, slash, hash, close) => {
    const path = (p as string).toLowerCase();
    if (!known.has(path)) return all;
    return `${open}${prefix}${path === "/" ? "" : path}${hash ?? ""}${close}`;
  });
}
