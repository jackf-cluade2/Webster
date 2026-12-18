import { siteResponse } from "@/lib/serve-site";
import { createServiceClient } from "@/lib/supabase/server";

// Public address for every customer site: /s/<slug>
export async function GET(_req: Request, ctx: RouteContext<"/s/[slug]">) {
  const { slug } = await ctx.params;
  const { data } = await createServiceClient().from("sites").select("html").eq("slug", slug).eq("status", "live").maybeSingle();
  return siteResponse(data?.html ?? null);
}
