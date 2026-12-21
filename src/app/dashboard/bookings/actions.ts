"use server";
import { redirect } from "next/navigation";
import { siteRole } from "@/lib/access";
import { DAYS, formatWhen, readKind, readSettings, validHours, validTimezone } from "@/lib/bookings";
import { escapeHtml, sendEmail } from "@/lib/email";
import { createClient, createServiceClient } from "@/lib/supabase/server";

async function siteFor(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const found = await siteRole(user.id, String(formData.get("site_id") ?? ""));
  if (!found) redirect("/dashboard/bookings");
  return found.site;
}
const go = (siteId: string, q: string, hash = "") => redirect(`/dashboard/bookings?site=${siteId}&${q}${hash}`);

export async function saveBookingSettings(formData: FormData) {
  const site = await siteFor(formData);
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!validTimezone(timezone)) go(site.id, `error=${encodeURIComponent("Pick your time zone from the list.")}`, "#settings");
  const names = formData.getAll("service_name").map(String);
  const minutes = formData.getAll("service_minutes").map(String);
  const prices = formData.getAll("service_price").map(String);
  const kinds = formData.getAll("service_kind").map(String);
  const caps = formData.getAll("service_capacity").map(String);
  const services = names
    .map((n, i) => ({ name: n.trim(), minutes: Number(minutes[i]) || 60, price: (prices[i] ?? "").trim(), kind: readKind(kinds[i]), capacity: Number(caps[i]) || 1 }))
    .filter((s) => s.name);
  if (!services.length) go(site.id, `error=${encodeURIComponent("Add at least one service people can book.")}`, "#settings");
  const hours: Record<string, string> = {};
  for (const d of DAYS) {
    const open = formData.get(`open_${d}`) === "on";
    const h = `${String(formData.get(`from_${d}`) ?? "")}-${String(formData.get(`to_${d}`) ?? "")}`;
    if (open && (!validHours(h) || h.split("-")[0] >= h.split("-")[1])) {
      go(site.id, `error=${encodeURIComponent("Check your opening hours: each open day needs a start time before its end time.")}`, "#settings");
    }
    hours[d] = open ? h : "";
  }
  const settings = readSettings({
    timezone,
    services,
    hours,
    notice_hours: Number(formData.get("notice_hours") ?? 2),
    days_ahead: Number(formData.get("days_ahead") ?? 30),
  });
  await createServiceClient().from("sites").update({ booking_settings: settings }).eq("id", site.id);
  go(site.id, "saved=booking-settings", "#settings");
}

export async function cancelBooking(formData: FormData) {
  const site = await siteFor(formData);
  const db = createServiceClient();
  const { data: b } = await db
    .from("bookings")
    .update({ status: "canceled" })
    .eq("id", String(formData.get("booking_id")))
    .eq("site_id", site.id)
    .eq("status", "confirmed")
    .select("name, email, service, starts_at")
    .maybeSingle();
  if (b && formData.get("tell") === "on") {
    const settings = readSettings(site.booking_settings);
    const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
    await sendEmail(
      b.email,
      `Your booking with ${site.name} was canceled`,
      `<p>Hi ${escapeHtml(b.name.split(" ")[0])},</p><p>Your booking for <strong>${escapeHtml(b.service)}</strong> on <strong>${escapeHtml(formatWhen(b.starts_at, settings.timezone))}</strong> has been canceled.${reason ? ` ${escapeHtml(reason)}` : ""}</p><p>Please reply to this email or book another time on our website.</p><p>${escapeHtml(site.name)}</p>`,
      { fromName: site.name },
    );
  }
  go(site.id, "saved=booking-canceled", "#upcoming");
}
