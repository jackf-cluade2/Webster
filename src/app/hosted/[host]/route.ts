import { siteResponse } from "@/lib/serve-site";
import { createServiceClient } from "@/lib/supabase/server";

// The proxy rewrites requests for customer hostnames here:
//   <slug>.<SITES_ROOT_DOMAIN>  or  a customer's custom domain.
export async function GET(request: Request, ctx: RouteContext<"/hosted/[host]">) {
  const host = decodeURIComponent((await ctx.params).host).toLowerCase();
  const root = process.env.SITES_ROOT_DOMAIN?.toLowerCase();
  const db = createServiceClient();

  const query =
    root && host.endsWith(`.${root}`)
      ? db.from("sites").select("id, html").eq("slug", host.slice(0, -(root.length + 1)))
      : db.from("sites").select("id, html").eq("custom_domain", host.replace(/^www\./, ""));

  const { data } = await query.eq("status", "live").maybeSingle();
  return siteResponse(data?.html ?? null, data ? { request, siteId: data.id } : undefined);
}
