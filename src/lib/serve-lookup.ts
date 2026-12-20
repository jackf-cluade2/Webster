import "server-only";
import { servePage } from "@/lib/serve-site";
import { createServiceClient } from "@/lib/supabase/server";

/** A site at /s/<slug>, by page path. */
export async function serveBySlug(request: Request, slug: string, path: string) {
  const { data } = await createServiceClient().from("sites").select("id, html").eq("slug", slug).eq("status", "live").maybeSingle();
  return servePage(data?.html ?? null, { request, siteId: data?.id ?? "", prefix: `/s/${slug}`, path });
}

/** A site on <slug>.<SITES_ROOT_DOMAIN> or its own custom domain, by page path. */
export async function serveByHost(request: Request, rawHost: string, path: string) {
  const host = decodeURIComponent(rawHost).toLowerCase();
  const root = process.env.SITES_ROOT_DOMAIN?.toLowerCase();
  const db = createServiceClient();
  const query =
    root && host.endsWith(`.${root}`)
      ? db.from("sites").select("id, html").eq("slug", host.slice(0, -(root.length + 1)))
      : db.from("sites").select("id, html").eq("custom_domain", host.replace(/^www\./, ""));
  const { data } = await query.eq("status", "live").maybeSingle();
  return servePage(data?.html ?? null, { request, siteId: data?.id ?? "", path });
}
