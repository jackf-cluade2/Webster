import { NextResponse } from "next/server";
import { quickAdvice } from "@/lib/agent";
import { withMeter } from "@/lib/ai-meter";
import { hasActivePlan } from "@/lib/billing";
import { sendEmail } from "@/lib/email";
import { getPlan } from "@/lib/plans";
import { monthName, monthOf, monthRange, pageLabel, prevMonth, siteStats } from "@/lib/reports";
import { reportEmailHtml, rollupEmailHtml, type ReportRow } from "@/lib/report-email";
import { isCron } from "@/lib/cron";
import { createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 800;

// Runs daily (see vercel.json). Safe to run again: each site gets one report a month.
// 1. Builds last month's results report for every live site on a plan with growth reports, and emails it.
// 2. Once every report is out, sends each agency one roll-up of its client sites.
// 3. Writes each customer a fresh "do this next" tip for the growth dashboard once a week.
const BATCH = 20;
const TIPS = 10;

type Person = { id: string; email: string | null; agent_name: string; plan: string | null; plan_status: string; plan_expires_at: string | null; company_name: string };
const covers = (p: Person | null) => !!p && hasActivePlan(p) && getPlan(p.plan ?? "")?.growthReport === true;
const brandOf = (p: Person | null) => (p && p.company_name && getPlan(p.plan ?? "")?.whiteLabel ? p.company_name : null);

export async function GET(request: Request) {
  if (!isCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = createServiceClient();
  const month = prevMonth(monthOf());
  const { start, end } = monthRange(month);
  const fields = "id, email, agent_name, plan, plan_status, plan_expires_at, company_name";

  const [{ data: sites }, { data: done }] = await Promise.all([
    db
      .from("sites")
      .select(`id, name, industry, description, owner_id, billed_to, created_at, owner:profiles!sites_owner_id_fkey(${fields}), payer:profiles!sites_billed_to_fkey(${fields}), helpers:site_collaborators(profiles!site_collaborators_user_id_fkey(${fields}))`)
      .eq("status", "live")
      .eq("offline", false)
      .lt("created_at", end.toISOString())
      .limit(5000),
    db.from("site_reports").select("site_id").eq("month", month).not("emailed_at", "is", null).limit(50000),
  ]);
  const sent = new Set((done ?? []).map((d) => d.site_id));
  const all = (sites ?? []).map((s) => ({
    ...s,
    owner: s.owner as unknown as Person,
    payer: s.payer as unknown as Person | null,
    helpers: ((s.helpers ?? []) as unknown as { profiles: Person | null }[]).map((h) => h.profiles).filter((p): p is Person => !!p),
  }));
  const eligible = all.filter((s) => covers(s.payer ?? s.owner));
  const due = eligible.filter((s) => !sent.has(s.id));
  const batch = due.slice(0, BATCH);

  const [now, before] = await Promise.all([siteStats(batch.map((s) => s.id), month), siteStats(batch.map((s) => s.id), prevMonth(month))]);
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const site of batch) {
    try {
      const stats = now.get(site.id)!;
      const { data: versions } = await db
        .from("site_versions")
        .select("note, reason")
        .eq("site_id", site.id)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
        .order("created_at");
      const changes = (versions ?? []).flatMap((v) => (v.note ? String(v.note).split(" | ") : v.reason === "refresh" ? ["Monthly refresh published"] : [])).filter(Boolean).slice(0, 10);
      const payer = site.payer ?? site.owner;
      let suggestion = "Ask your happiest customers for a Google review this month: it's the fastest way to win more trust from new visitors.";
      try {
        suggestion = (
          await withMeter({ userId: payer.id, siteId: site.id, kind: "report" }, () =>
            quickAdvice(
              `You are ${site.owner.agent_name}, the AI agent inside Webster that runs this business's website. Give the owner exactly one specific, practical suggestion for next month that could bring in more customers, in one or two plain sentences. Base it only on the facts given. Don't invent numbers, reviews or claims. No greeting, no list.`,
              `Business: ${site.name} (${site.industry || "industry not given"}). About: ${String(site.description ?? "").slice(0, 600)}\nLast month: ${stats.visits} visits (month before: ${before.get(site.id)!.visits}), ${stats.leads} messages, ${stats.bookings} bookings, ${stats.orders} orders. Most viewed: ${pageLabel(stats.topPage)}.\nChanges made: ${changes.join("; ") || "none"}.`,
            ),
          )
        ).trim().slice(0, 600);
      } catch (err) {
        console.error("Report suggestion failed; using the default", site.id, err);
      }
      const report: ReportRow = {
        month,
        visits: stats.visits,
        visits_before: before.get(site.id)!.visits,
        leads: stats.leads,
        bookings: stats.bookings,
        orders: stats.orders,
        top_page: stats.topPage,
        changes,
        suggestion,
      };
      await db.from("site_reports").upsert({ site_id: site.id, ...report }, { onConflict: "site_id,month" });

      // White-label: the agency that pays for or helps with the site, if its plan allows it and it set a company name.
      const brand = brandOf(site.payer) ?? site.helpers.map(brandOf).find(Boolean) ?? brandOf(site.owner) ?? "Webster";
      if (site.owner.email) {
        await sendEmail(
          site.owner.email,
          `${site.name}: your results for ${monthName(month)}`,
          reportEmailHtml({ siteName: site.name, siteId: site.id, agentName: site.owner.agent_name, brand, report }),
          brand !== "Webster" ? { fromName: brand } : undefined,
        );
      }
      await db.from("site_reports").update({ emailed_at: new Date().toISOString() }).eq("site_id", site.id).eq("month", month);
      results.push({ id: site.id, ok: true });
    } catch (err) {
      results.push({ id: site.id, ok: false, error: err instanceof Error ? err.message : "failed" });
    }
  }

  // Agency roll-ups, once every site's report for the month is out.
  let rollups = 0;
  if (due.length <= batch.length && results.every((r) => r.ok)) {
    const agencies = new Map<string, { person: Person; siteIds: Set<string> }>();
    for (const s of eligible) {
      for (const p of [...s.helpers, ...(s.payer && s.payer.id !== s.owner_id ? [s.payer] : [])]) {
        const a = agencies.get(p.id) ?? { person: p, siteIds: new Set<string>() };
        a.siteIds.add(s.id);
        agencies.set(p.id, a);
      }
    }
    const ids = [...agencies.keys()];
    const { data: already } = ids.length ? await db.from("profiles").select("id").in("id", ids).eq("rollup_sent_month", month) : { data: [] };
    const skip = new Set((already ?? []).map((a) => a.id));
    for (const [id, a] of agencies) {
      if (skip.has(id) || !a.person.email || !hasActivePlan(a.person)) continue;
      const { data: reports } = await db.from("site_reports").select("*, sites(name)").eq("month", month).in("site_id", [...a.siteIds]);
      const rows = (reports ?? []).map((r) => ({ siteName: (r.sites as unknown as { name: string }).name, siteId: r.site_id as string, report: r as unknown as ReportRow }));
      if (!rows.length) continue;
      const brand = brandOf(a.person) ?? "Webster";
      await sendEmail(a.person.email, `Client results for ${monthName(month)}: ${rows.length} ${rows.length === 1 ? "site" : "sites"}`, rollupEmailHtml({ brand, month, rows }));
      await db.from("profiles").update({ rollup_sent_month: month }).eq("id", id);
      rollups += 1;
    }
  }

  // Weekly "do this next" tips for the growth dashboard.
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { data: tipPeople } = await db
    .from("profiles")
    .select(fields)
    .in("plan_status", ["active", "trialing"])
    .or(`weekly_tip_at.is.null,weekly_tip_at.lt.${weekAgo}`)
    .order("weekly_tip_at", { ascending: true, nullsFirst: true })
    .limit(TIPS * 3);
  let tips = 0;
  for (const p of (tipPeople ?? []) as Person[]) {
    if (tips >= TIPS) break;
    const mine = all.filter((s) => s.owner_id === p.id || s.billed_to === p.id || s.helpers.some((h) => h.id === p.id));
    if (!mine.length || !hasActivePlan(p)) {
      // Nothing to say this week. Move them to the back of the line so they don't keep others from getting a tip.
      await db.from("profiles").update({ weekly_tip_at: new Date().toISOString() }).eq("id", p.id);
      continue;
    }
    const stats = await siteStats(mine.map((s) => s.id), monthOf());
    const facts = mine
      .slice(0, 15)
      .map((s) => {
        const t = stats.get(s.id)!;
        return `- ${s.name} (${s.industry || "business"}): ${t.visits} visits, ${t.leads} messages, ${t.bookings + t.orders} bookings and sales this month; most viewed ${pageLabel(t.topPage)}`;
      })
      .join("\n");
    try {
      const tip = await withMeter({ userId: p.id, kind: "tip" }, () =>
        quickAdvice(
          `You are ${p.agent_name}, the AI agent inside Webster. Write this week's single "do this next" tip for the owner: one specific action they can finish this week that's likely to bring more customers, in two short sentences at most. Base it only on the facts given; don't invent numbers. If they run several sites, name the site it's for.`,
          `Their sites so far this month:\n${facts}`,
        ),
      );
      await db.from("profiles").update({ weekly_tip: tip.trim().slice(0, 500), weekly_tip_at: new Date().toISOString() }).eq("id", p.id);
      tips += 1;
    } catch (err) {
      console.error("Weekly tip failed", p.id, err);
    }
  }

  return NextResponse.json({ month, reports: results, rollups, tips, remaining: Math.max(0, due.length - batch.length) });
}
