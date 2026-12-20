import { serveBySlug } from "@/lib/serve-lookup";

// Extra pages of a customer site: /s/<slug>/about
export async function GET(request: Request, ctx: RouteContext<"/s/[slug]/[...path]">) {
  const { slug, path } = await ctx.params;
  return serveBySlug(request, slug, "/" + path.join("/"));
}
