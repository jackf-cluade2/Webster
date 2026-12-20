import { serveByHost } from "@/lib/serve-lookup";

// Extra pages of a site on its own domain, e.g. mybakery.com/about
export async function GET(request: Request, ctx: RouteContext<"/hosted/[host]/[...path]">) {
  const { host, path } = await ctx.params;
  return serveByHost(request, host, "/" + path.join("/"));
}
