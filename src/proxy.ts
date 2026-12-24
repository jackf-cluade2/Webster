import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Hostnames that belong to the Webster app itself. Any other hostname is a
// customer site (a <slug>.<SITES_ROOT_DOMAIN> subdomain or a custom domain).
function isAppHost(host: string) {
  const appHost = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).host : "";
  const bare = (h: string) => h.replace(/^www\./, "");
  return (
    (!!appHost && bare(host) === bare(appHost)) ||
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.endsWith(".vercel.app")
  );
}

export async function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase();

  // 1. Customer sites: serve the stored page for this hostname.
  if (host && !isAppHost(host)) {
    const url = request.nextUrl.clone();
    // Keep the page path so multi-page sites work on their own domain (mybakery.com/about).
    const page = request.nextUrl.pathname.replace(/\/+$/, "");
    url.pathname = `/hosted/${encodeURIComponent(host.split(":")[0])}${/^\/([a-z0-9-]+|robots\.txt|sitemap\.xml)$/i.test(page) ? page : ""}`;
    return NextResponse.rewrite(url);
  }

  const path = request.nextUrl.pathname;
  const guarded = path.startsWith("/dashboard") || path.startsWith("/checkout/");
  if (!guarded && path !== "/login") return NextResponse.next();

  // 2. Webster app: refresh the Supabase session and guard the dashboard.
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(toSet) {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && guarded) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (path.startsWith("/checkout/")) url.searchParams.set("mode", "signup");
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|brand/|favicon.ico).*)"],
};
