import { NextResponse } from "next/server";
import { sendPlanEndingReminder, sendTrialReminder } from "@/lib/emails";
import { endExtraSites } from "@/lib/extra-sites";
import { getPlan } from "@/lib/plans";
import { escapeHtml, sendEmail } from "@/lib/email";
import { sendTransferEmail, transferLink } from "@/lib/transfers";
import { createServiceClient } from "@/lib/supabase/server";

// Runs every hour (see vercel.json). Sends:
//  - the trial reminder about 24 hours before a Standard free trial ends
//  - a reminder 14 days before a one-time plan (6 or 12 months) ends
//  - a reminder to the client 2 days before a website handover link expires
//  - a monthly "time to check in" email to agencies for client sites they still help with
//  - deletes free previews that nobody claimed within 30 days
//  - cancels extra-sites billing once a plan has ended
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceClient();
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const in14d = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  let trial = 0;
  let ending = 0;

  const { data: trials } = await db
    .from("profiles")
    .select("id, email, plan, trial_ends_at")
    .eq("plan_status", "trialing")
    .eq("cancel_at_period_end", false)
    .is("trial_reminder_sent_at", null)
    .gt("trial_ends_at", now.toISOString())
    .lte("trial_ends_at", in24h);

  for (const p of trials ?? []) {
    const plan = getPlan(p.plan ?? "");
    if (!plan || !p.email) continue;
    if (await sendTrialReminder(p.email, plan, new Date(p.trial_ends_at))) {
      await db.from("profiles").update({ trial_reminder_sent_at: now.toISOString() }).eq("id", p.id);
      trial++;
    }
  }

  const { data: endings } = await db
    .from("profiles")
    .select("id, email, plan, plan_expires_at")
    .eq("plan_status", "active")
    .is("expiry_reminder_sent_at", null)
    .gt("plan_expires_at", now.toISOString())
    .lte("plan_expires_at", in14d);

  for (const p of endings ?? []) {
    const plan = getPlan(p.plan ?? "");
    if (!plan || !p.email) continue;
    if (await sendPlanEndingReminder(p.email, plan, new Date(p.plan_expires_at))) {
      await db.from("profiles").update({ expiry_reminder_sent_at: now.toISOString() }).eq("id", p.id);
      ending++;
    }
  }

  // Plans that have ended: cancel their extra-sites subscription so nobody pays for sites they can't use.
  // Canceled monthly plans are normally handled by the Stripe webhook; this catches any it couldn't cancel.
  let extrasEnded = 0;
  const { data: expired } = await db
    .from("profiles")
    .select("id, extra_sites, extra_sites_subscription_id")
    .not("extra_sites_subscription_id", "is", null)
    .or(`plan_expires_at.lte.${now.toISOString()},plan_status.eq.canceled`);
  for (const p of expired ?? []) {
    if (await endExtraSites(db, p)) extrasEnded++; // false: Stripe couldn't cancel it, so it's tried again next hour
  }

  let handover = 0;
  const in2d = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();
  const { data: handovers } = await db
    .from("site_transfers")
    .select("id, to_email, site_name, message, token, from_owner")
    .eq("status", "pending")
    .is("reminder_sent_at", null)
    .gt("expires_at", now.toISOString())
    .lte("expires_at", in2d);
  for (const t of handovers ?? []) {
    const { data: sender } = await db.from("profiles").select("email").eq("id", t.from_owner).single();
    if (
      await sendTransferEmail({
        to: t.to_email,
        from: sender?.email ?? "Your web designer",
        siteNames: [t.site_name],
        message: t.message ? `Reminder: ${t.message}` : "Reminder: this handover link expires in 2 days.",
        links: [transferLink(t.token)],
      })
    ) {
      await db.from("site_transfers").update({ reminder_sent_at: now.toISOString() }).eq("id", t.id);
      handover++;
    }
  }

  // Monthly client check-ins: one email per agency listing the clients due.
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: dueRows } = await db
    .from("site_collaborators")
    .select("site_id, user_id, checkin_reminded_at, sites(name), profiles!site_collaborators_user_id_fkey(email)")
    .or(`last_checkin_at.is.null,last_checkin_at.lt.${monthAgo}`)
    .limit(500);
  const byAgency = new Map<string, { email: string; names: string[]; rows: { site_id: string }[] }>();
  for (const r of dueRows ?? []) {
    if (r.checkin_reminded_at && r.checkin_reminded_at > monthAgo) continue; // reminded in the last month already
    const email = (r.profiles as unknown as { email: string | null } | null)?.email;
    const name = (r.sites as unknown as { name: string } | null)?.name;
    if (!email || !name) continue;
    const entry = byAgency.get(r.user_id) ?? { email, names: [], rows: [] };
    entry.names.push(name);
    entry.rows.push({ site_id: r.site_id });
    byAgency.set(r.user_id, entry);
  }
  let checkins = 0;
  for (const [userId, a] of byAgency) {
    const list = a.names.map((n) => `<li>${escapeHtml(n)}</li>`).join("");
    if (
      await sendEmail(
        a.email,
        `Time to check in with ${a.names.length} client${a.names.length > 1 ? "s" : ""}`,
        `<p>It's been a month. A quick call keeps clients happy and often turns into more work:</p><ul>${list}</ul><p>Ask what's new, show them this month's refresh, and ask if they want anything changed. Your Script writer agent can write the call for you.</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/dashboard/clients">Open your clients</a></p>`,
      )
    ) {
      await db.from("site_collaborators").update({ checkin_reminded_at: now.toISOString() }).eq("user_id", userId).in("site_id", a.rows.map((r) => r.site_id));
      checkins++;
    }
  }

  // Unclaimed previews are deleted after 30 days.
  await db.from("previews").delete().is("claimed_site_id", null).lt("created_at", monthAgo);

  return NextResponse.json({ trialReminders: trial, planEndingReminders: ending, handoverReminders: handover, checkinReminders: checkins, extraSitesEnded: extrasEnded });
}
