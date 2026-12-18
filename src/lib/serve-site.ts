import "server-only";

// Customer sites are AI-written HTML served from Webster's own servers. The CSP
// sandbox gives each page an opaque origin, so its scripts can't read Webster's
// cookies or call the dashboard as the signed-in user.
export function siteResponse(html: string | null) {
  if (!html) {
    return new Response("This site isn't published yet.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
