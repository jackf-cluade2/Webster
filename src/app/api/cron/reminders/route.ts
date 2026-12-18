import { NextResponse } from "next/server";
import { sendPlanEndingReminder, sendTrialReminder } from "@/lib/emails";
import { getPlan } from "@/lib/plans";
import { createServiceClient } from "@/lib/supabase/server";

// Runs every hour (see vercel.json). Sends:
//  - the trial reminder about 24 hours before a Standard free trial ends
//  - a reminder 14 days before a one-time plan (6 or 12 months) ends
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

  return NextResponse.json({ trialReminders: trial, planEndingReminders: ending });
}
