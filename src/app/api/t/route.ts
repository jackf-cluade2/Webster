import { createServiceClient } from "@/lib/supabase/server";

// Published sites send one small beacon per page view here (see serve-site.ts). No cookies, no personal data:
// just which site and which page, counted per day.
const cors = { "Access-Control-Allow-Origin": "*" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  let body: { s?: unknown; p?: unknown } = {};
  try {
    body = JSON.parse(raw.slice(0, 1000));
  } catch {}
  if (typeof body.s !== "string" || !UUID.test(body.s)) return new Response(null, { status: 204, headers: cors });
  // Skip obvious bots.
  if (/bot|crawl|spider|preview|headless/i.test(request.headers.get("user-agent") ?? "")) return new Response(null, { status: 204, headers: cors });
  const path = typeof body.p === "string" ? body.p.replace(/[^\w\-/#.]/g, "").slice(0, 120) || "/" : "/";
  await createServiceClient().rpc("track_visit", { p_site: body.s, p_path: path });
  return new Response(null, { status: 204, headers: cors });
}
