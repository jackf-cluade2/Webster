import "server-only";
import { escapeHtml } from "@/lib/email";
import { change, count, monthName, pageLabel } from "@/lib/reports";

export type ReportRow = {
  month: string;
  visits: number;
  visits_before: number;
  leads: number;
  bookings: number;
  orders: number;
  top_page: string;
  changes: string[];
  suggestion: string;
};

const app = () => process.env.NEXT_PUBLIC_APP_URL ?? "";

function trend(now: number, before: number) {
  const pct = change(now, before);
  if (pct === null) return "";
  return pct >= 0 ? ` <span style="color:#059669">(up ${pct}% on last month)</span>` : ` <span style="color:#dc2626">(down ${-pct}% on last month)</span>`;
}

function stat(label: string, value: string) {
  return `<td style="padding:12px;border:1px solid #e2e8f0;border-radius:8px;text-align:center"><div style="font-size:24px;font-weight:700;color:#0f172a">${value}</div><div style="font-size:12px;color:#64748b">${label}</div></td>`;
}

/** The monthly results report email for one site. brand is the agency's name when it's white-labeled, else "Webster". */
export function reportEmailHtml(opts: { siteName: string; siteId: string; agentName: string; brand: string; report: ReportRow }) {
  const r = opts.report;
  const sales = r.bookings + r.orders;
  const changes = r.changes.length
    ? `<ul>${r.changes.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>`
    : "<p>No changes were published this month.</p>";
  return `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#0f172a">
<p style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#64748b">${escapeHtml(opts.brand)} · Monthly results</p>
<h1 style="font-size:22px;margin:4px 0 16px">${escapeHtml(opts.siteName)}: ${monthName(r.month)}</h1>
<table style="width:100%;border-spacing:8px"><tr>${stat(r.visits === 1 ? "Visit" : "Visits", String(r.visits))}${stat(r.leads === 1 ? "Lead" : "Leads", String(r.leads))}${stat(sales === 1 ? "Booking or sale" : "Bookings and sales", String(sales))}</tr></table>
<p><strong>${count(r.visits, "visit", "visits")}</strong>${trend(r.visits, r.visits_before)}. Most viewed: <strong>${escapeHtml(pageLabel(r.top_page))}</strong>.</p>
<h2 style="font-size:16px;margin-top:20px">What ${escapeHtml(opts.agentName)} changed</h2>${changes}
<h2 style="font-size:16px;margin-top:20px">One thing to do next</h2><p>${escapeHtml(r.suggestion)}</p>
<p style="margin-top:24px"><a href="${app()}/dashboard/sites/${opts.siteId}?report=${r.month}#next-refresh" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#10B981;color:#04140d;font-weight:600;text-decoration:none">Approve next month's refresh</a></p>
<p style="font-size:12px;color:#64748b">You can add wishes for the next refresh before you approve it. Nothing changes on your live site until you publish it.</p>
</div>`;
}

/** One email for an agency, with every client site's month at a glance. */
export function rollupEmailHtml(opts: { brand: string; month: string; rows: { siteName: string; siteId: string; report: ReportRow }[] }) {
  const total = opts.rows.reduce((t, r) => ({ visits: t.visits + r.report.visits, leads: t.leads + r.report.leads, sales: t.sales + r.report.bookings + r.report.orders }), { visits: 0, leads: 0, sales: 0 });
  const rows = opts.rows
    .map(
      (r) =>
        `<tr><td style="padding:6px 8px"><a href="${app()}/dashboard/sites/${r.siteId}?report=${r.report.month}#results">${escapeHtml(r.siteName)}</a></td><td style="padding:6px 8px;text-align:right">${r.report.visits}${trend(r.report.visits, r.report.visits_before)}</td><td style="padding:6px 8px;text-align:right">${r.report.leads}</td><td style="padding:6px 8px;text-align:right">${r.report.bookings + r.report.orders}</td></tr>`,
    )
    .join("");
  return `<div style="font-family:system-ui,sans-serif;max-width:640px;color:#0f172a">
<p style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#64748b">${escapeHtml(opts.brand)} · Client results</p>
<h1 style="font-size:22px;margin:4px 0 16px">All client sites: ${monthName(opts.month)}</h1>
<p>${count(opts.rows.length, "site", "sites")} brought in <strong>${count(total.visits, "visit", "visits")}</strong>, <strong>${count(total.leads, "lead", "leads")}</strong> and <strong>${count(total.sales, "booking or sale", "bookings and sales")}</strong>.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="color:#64748b;text-align:left"><th style="padding:6px 8px">Site</th><th style="padding:6px 8px;text-align:right">Visits</th><th style="padding:6px 8px;text-align:right">Leads</th><th style="padding:6px 8px;text-align:right">Bookings and sales</th></tr>${rows}</table>
<p style="margin-top:20px">A good week to call each client, walk them through their report and ask what they want next. <a href="${app()}/dashboard/growth">Open your growth dashboard</a></p>
</div>`;
}
