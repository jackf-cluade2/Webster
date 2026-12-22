import { siteRole } from "@/lib/access";
import { homeHtml } from "@/lib/pages";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// GET /api/sites/:id/versions/:version: an older version's home page, so its owner can look before restoring it.
export async function GET(_request: Request, ctx: RouteContext<"/api/sites/[id]/versions/[version]">) {
  const { id, version } = await ctx.params;
  const text = (message: string, status: number) => new Response(message, { status, headers: { "Content-Type": "text/plain" } });
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return text("Sign in first.", 401);
  if (!(await siteRole(user.id, id))) return text("Site not found.", 404);
  const { data } = await createServiceClient().from("site_versions").select("html").eq("site_id", id).eq("id", version).maybeSingle();
  if (!data) return text("Version not found.", 404);
  return new Response(homeHtml(data.html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "sandbox allow-scripts", // AI-written page: keep it away from Webster's cookies
      "Cache-Control": "private, no-store",
    },
  });
}
