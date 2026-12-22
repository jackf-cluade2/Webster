import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readBrandKit } from "@/lib/brand";
import { escapeHtml, sendEmail } from "@/lib/email";
import { validEmail } from "@/lib/transfers";
import { createServiceClient } from "@/lib/supabase/server";

// Form submissions from published sites (see serve-site.ts). Saves the lead, emails the owner,
// and sends the visitor an instant reply in the business's name.
const cors = { "Access-Control-Allow-Origin": "*" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PER_HOUR = 5;

const ok = () => NextResponse.json({ ok: true }, { headers: cors });

export async function POST(request: Request, ctx: RouteContext<"/api/leads/[siteId]">) {
  const { siteId } = await ctx.params;
  if (!UUID.test(siteId)) return NextResponse.json({ error: "Not found" }, { status: 404, headers: cors });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Bad form" }, { status: 400, headers: cors });
  // Bots fill in the hidden field; pretend it worked so they move on.
  if (String(form.get("company_website") ?? "")) return ok();

  const db = createServiceClient();
  const { data: site } = await db
    .from("sites")
    .select("id, name, owner_id, brand_kit, status, offline, owner:profiles!sites_owner_id_fkey(email)")
    .eq("id", siteId)
    .maybeSingle();
  if (!site || site.offline || (site.status !== "live" && site.status !== "building")) return NextResponse.json({ error: "Not found" }, { status: 404, headers: cors });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const ipHash = createHash("sha256").update(`${ip}:${siteId}:${process.env.CRON_SECRET ?? "webster"}`).digest("hex").slice(0, 32);
  const { count } = await db
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("ip_hash", ipHash)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= PER_HOUR) return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429, headers: cors });

  const get = (...names: string[]) => {
    for (const n of names) {
      for (const [k, v] of form.entries()) if (k.toLowerCase() === n && typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  };
  const name = get("name", "full_name", "fullname", "your-name", "first_name").slice(0, 120);
  const email = get("email", "e-mail", "your-email").slice(0, 200);
  const phone = get("phone", "tel", "telephone", "phone_number").slice(0, 40);
  const message = get("message", "msg", "comments", "details", "notes", "question").slice(0, 4000);
  const kindRaw = String(form.get("_kind") ?? "contact");
  const kind = kindRaw === "booking" || kindRaw === "order" ? kindRaw : "contact";
  const skip = new Set(["company_website", "_kind", "_page", "name", "email", "phone", "message"]);
  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (typeof v !== "string" || skip.has(k.toLowerCase()) || Object.keys(fields).length >= 20) continue;
    fields[k.slice(0, 60)] = v.slice(0, 500);
  }
  if (!name && !email && !phone && !message && Object.keys(fields).length === 0) return NextResponse.json({ error: "Empty form" }, { status: 400, headers: cors });

  const { data: lead } = await db
    .from("leads")
    .insert({ site_id: siteId, kind, name, email, phone, message, fields, ip_hash: ipHash })
    .select("id")
    .single();

  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const kindLabel = kind === "booking" ? "booking request" : kind === "order" ? "order" : "message";
  const ownerEmail = (site.owner as unknown as { email: string | null } | null)?.email;
  if (ownerEmail) {
    const rows = [["Name", name], ["Email", email], ["Phone", phone], ["Message", message], ...Object.entries(fields)]
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#64748b">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
      .join("");
    await sendEmail(
      ownerEmail,
      `New ${kindLabel} from your website: ${name || email || "a visitor"}`,
      `<p>Someone just filled in a form on <strong>${escapeHtml(site.name)}</strong>.</p><table>${rows}</table><p><a href="${app}/dashboard/leads">Open your leads inbox</a></p>`,
      email && validEmail(email) ? { replyTo: email } : undefined,
    );
  }

  // Instant reply to the visitor, in the business's name.
  if (email && validEmail(email) && lead) {
    const kit = readBrandKit(site.brand_kit);
    const text =
      kit.auto_reply ||
      `Thanks for getting in touch with ${site.name}! We got your ${kindLabel} and will get back to you as soon as we can.`;
    const sent = await sendEmail(
      email,
      `Thanks for contacting ${site.name}`,
      `<p>${name ? `Hi ${escapeHtml(name.split(" ")[0])},` : "Hi,"}</p><p>${escapeHtml(text).replace(/\n/g, "<br>")}</p><p>${escapeHtml(site.name)}</p>`,
      { fromName: site.name, ...(ownerEmail ? { replyTo: ownerEmail } : {}) },
    );
    if (sent) await db.from("leads").update({ auto_replied_at: new Date().toISOString() }).eq("id", lead.id);
  }

  return ok();
}
