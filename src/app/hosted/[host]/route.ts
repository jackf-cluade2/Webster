import { serveByHost } from "@/lib/serve-lookup";

// The proxy rewrites requests for customer hostnames here:
//   <slug>.<SITES_ROOT_DOMAIN>  or  a customer's custom domain. Extra pages go to [...path].
export async function GET(request: Request, ctx: RouteContext<"/hosted/[host]">) {
  return serveByHost(request, (await ctx.params).host, "/");
}
