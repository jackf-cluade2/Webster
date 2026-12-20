import { serveBySlug } from "@/lib/serve-lookup";

// Public address for every customer site: /s/<slug> (home page). Extra pages: /s/<slug>/<page>
export async function GET(request: Request, ctx: RouteContext<"/s/[slug]">) {
  const { slug } = await ctx.params;
  return serveBySlug(request, slug, "/");
}
