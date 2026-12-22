// How a site looks on Google and when someone shares its link. The owner's choices are kept apart from the page
// and added when it's served, so a monthly refresh or redesign never loses them.

export type Seo = { title?: string; description?: string; image?: string; hidden?: boolean };

export const SEO_LIMITS = { title: 70, description: 170 };

export function readSeo(value: unknown): Seo {
  const o = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const s = (k: string, max: number) => (typeof o[k] === "string" && (o[k] as string).trim() ? (o[k] as string).trim().slice(0, max) : undefined);
  return { title: s("title", SEO_LIMITS.title), description: s("description", SEO_LIMITS.description), image: s("image", 1000), hidden: o.hidden === true };
}

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const metaTag = (key: string) => new RegExp(`<meta\\b(?=[^>]*\\b(?:name|property)\\s*=\\s*["']?${key}["'\\s/>])[^>]*>\\s*`, "gi");
const contentOf = (tag: string | undefined) => {
  const m = tag?.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  return m ? decode(m[1] ?? m[2] ?? "") : "";
};

/** The title and description the agent wrote into a page. */
export function pageSeo(html: string) {
  const head = html.slice(0, Math.max(0, html.search(/<\/head>/i)));
  return {
    title: decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""),
    description: contentOf(head.match(metaTag("description"))?.[0]),
    image: contentOf(head.match(metaTag("og:image"))?.[0]),
  };
}

/** Adds the search and sharing tags to one page. The owner's title and description are for the home page. */
export function applySeo(html: string, opts: { seo: Seo; path: string; name: string; url: string; logo?: string }): string {
  const end = html.search(/<\/head>/i);
  if (end === -1) return html;
  let head = html.slice(0, end);
  const own = pageSeo(html);
  const home = opts.path === "/";
  const title = (home && opts.seo.title) || own.title || opts.name;
  const description = (home && opts.seo.description) || own.description;
  const image = opts.seo.image || own.image;
  for (const k of ["description", "robots", "og:title", "og:description", "og:image", "og:url", "og:type", "og:site_name", "twitter:card", "twitter:title", "twitter:description", "twitter:image"]) head = head.replace(metaTag(k), "");
  head = head.replace(/<title[^>]*>[\s\S]*?<\/title>\s*/i, "").replace(/<link\b(?=[^>]*\brel\s*=\s*["']?canonical\b)[^>]*>\s*/gi, "");
  const property = (k: string, v: string) => (v ? `<meta property="${k}" content="${attr(v)}">` : "");
  const named = (k: string, v: string) => (v ? `<meta name="${k}" content="${attr(v)}">` : "");
  const tags = [
    `<title>${attr(title)}</title>`,
    named("description", description),
    opts.seo.hidden ? named("robots", "noindex") : "",
    `<link rel="canonical" href="${attr(opts.url)}">`,
    property("og:type", "website"),
    property("og:site_name", opts.name),
    property("og:title", title),
    property("og:description", description),
    property("og:url", opts.url),
    property("og:image", image),
    named("twitter:card", image ? "summary_large_image" : "summary"),
    opts.logo && !/<link\b[^>]*\brel\s*=\s*["'][^"']*icon/i.test(head) ? `<link rel="icon" href="${attr(opts.logo)}">` : "",
  ];
  return head + tags.join("") + html.slice(end);
}
