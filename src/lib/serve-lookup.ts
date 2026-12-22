import "server-only";
import { readBrandKit } from "@/lib/brand";
import { publicSiteUrl } from "@/lib/domains";
import { pagePaths } from "@/lib/pages";
import { readSeo } from "@/lib/seo";
import { servePage } from "@/lib/serve-site";
import { createServiceClient } from "@/lib/supabase/server";

const FIELDS = "id, name, slug, custom_domain, html, seo, brand_kit, updated_at";
// A site stays up while the agent works on it: only one that was never built, or that the owner took offline, is closed.
const open = () => createServiceClient().from("sites").select(FIELDS).not("html", "is", null).eq("offline", false);

type Site = { id: string; name: string; slug: string; custom_domain: string | null; html: string | null; seo: unknown; brand_kit: unknown; updated_at: string };

function serve(request: Request, site: Site | null, path: string, prefix?: string) {
  if (!site) return servePage(null, { request, siteId: "" });
  return servePage(site.html, {
    request,
    siteId: site.id,
    prefix,
    path,
    name: site.name,
    url: publicSiteUrl(site.slug, site.custom_domain).replace(/\/$/, ""),
    seo: readSeo(site.seo),
    logo: readBrandKit(site.brand_kit).logo_url,
  });
}

/** A site at /s/<slug>, by page path. */
export async function serveBySlug(request: Request, slug: string, path: string) {
  const { data } = await open().eq("slug", slug).maybeSingle();
  return serve(request, data, path, `/s/${slug}`);
}

/** A site on <slug>.<SITES_ROOT_DOMAIN> or its own custom domain, by page path. */
export async function serveByHost(request: Request, rawHost: string, path: string) {
  const host = decodeURIComponent(rawHost).toLowerCase();
  const root = process.env.SITES_ROOT_DOMAIN?.toLowerCase();
  const { data } = await (root && host.endsWith(`.${root}`)
    ? open().eq("slug", host.slice(0, -(root.length + 1)))
    : open().eq("custom_domain", host.replace(/^www\./, ""))
  ).maybeSingle();
  if (data && (path === "/robots.txt" || path === "/sitemap.xml")) return searchFile(data, path);
  return serve(request, data, path);
}

/** The two small files Google looks for on every website. */
function searchFile(site: Site, path: string) {
  const base = publicSiteUrl(site.slug, site.custom_domain).replace(/\/$/, "");
  const headers = { "Cache-Control": "public, s-maxage=3600" };
  if (path === "/robots.txt") return new Response(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`, { headers: { ...headers, "Content-Type": "text/plain" } });
  const pages = readSeo(site.seo).hidden ? [] : pagePaths(site.html);
  const day = site.updated_at.slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${base}${p}</loc><lastmod>${day}</lastmod></url>`).join("")}</urlset>\n`;
  return new Response(xml, { headers: { ...headers, "Content-Type": "application/xml" } });
}
