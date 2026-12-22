// Takes the screenshot tour, in order: landing page, an example site, how Webster works,
// the plans, then every other feature. Run after e2e.mjs (it reuses that run's data).
// Usage: node scripts/test-run/tour.mjs [outDir]
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
import { sampleSite } from "./sample-site.mjs";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "test-results/tour";
fs.mkdirSync(OUT, { recursive: true });
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -At -F '|' -c "${q.replace(/"/g, '\\"')}"`).toString().trim();

const ownerId = sql(`select id from profiles where email='owner@webster.test'`);
// A tidy account for the pictures: Webster Unlimited, active for a year.
sql(`update profiles set plan='unlimited', plan_status='active', agent_name='Sparky', full_name='Rosa Martinez', plan_expires_at=now() + interval '365 days', cancel_at_period_end=false, stripe_subscription_id=null where id='${ownerId}'`);
const site = sql(`select s.id from sites s where s.name='Rosa''s Bakery' limit 1`);
// After the e2e run Rosa's Bakery belongs to the client; give it back to the owner for the pictures.
sql(`update sites set owner_id='${ownerId}', billed_to=null where id='${site}'`);
const refreshHtml = sampleSite("Rosa's Bakery", { refresh: true, version: 1 })
  .replace(" (update 1)", "")
  .replace("<!DOCTYPE html>", "<!DOCTYPE html>\n<!-- changes: New seasonal menu section | Bigger pre-order button | Clearer opening hours -->");
fs.writeFileSync("/tmp/tour-refresh.sql", "update sites set pending_html = $html$" + refreshHtml + "$html$ where id='" + site + "';");
execSync("psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -q -f /tmp/tour-refresh.sql");
const slug = sql(`select slug from sites where id='${site}'`);
const thread = sql(`select id from agent_threads where owner_id='${ownerId}' order by created_at limit 1`);
// The e2e run's AI answer is stand-in text; show a realistic one for the pictures.
const answer = `## Google search ads for Rosa's Bakery

**Headlines (max 30 characters)**
1. Fresh Bread Baked Every Day
2. Custom Cakes for Any Party
3. Order Ahead, Skip the Line
4. Sourdough Out of the Oven
5. Your Neighborhood Bakery

**Descriptions (max 90 characters)**
1. Small-batch breads and pastries made fresh each morning. Order ahead for quick pickup.
2. Birthday and wedding cakes made to order. Tell us your idea and pick it up fresh.

## 15-second video script
- **0 to 3s:** Close-up of a loaf being pulled from the oven. Text: "Baked this morning."
- **3 to 10s:** Quick cuts of croissants, cakes and a smiling team member boxing an order.
- **10 to 15s:** "Order ahead at Rosa's Bakery." Show [your website] and [your address].

Next step: run the search ads for one week with a small daily budget, then keep the two best headlines.`;
const messages = JSON.stringify([
  { role: "user", content: "Write Google search ads for our weekend specials, and a short video script to match.\n\nTone: Friendly", at: new Date().toISOString() },
  { role: "assistant", content: answer, skills: ["ads", "scripts"], at: new Date().toISOString() },
]);
fs.writeFileSync("/tmp/tour-thread.sql", "update agent_threads set title = 'Google search ads and a video script for our weekend specials', messages = $j$" + messages + "$j$::jsonb, site_id = '" + site + "' where id = '" + thread + "';");
execSync("psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -q -f /tmp/tour-thread.sql");
const preview = sql(`select token from previews where status='ready' order by created_at limit 1`);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
let n = 0;
const shot = async (name, opts = {}) => {
  await page.waitForTimeout(opts.wait ?? 900);
  const file = `${OUT}/${String(++n).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: file, fullPage: !!opts.full });
  console.log(file);
};
const go = async (path) => {
  await page.goto(APP + path, { waitUntil: "networkidle" });
  const ok = page.locator("[aria-label='Cookie notice'] button:visible");
  if (await ok.count()) await ok.first().click();
};
const scrollTo = async (sel) => {
  await page.locator(sel).first().evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70 }));
  await page.waitForTimeout(600);
};

// 1. Landing page
await go("/");
await shot("landing-page");
// 2. An example
await scrollTo("#example");
await shot("example-site-on-landing-page", { wait: 1500 });
await go(`/s/${slug}`);
await shot("example-site-live", { wait: 1500 });
await page.evaluate(() => window.scrollTo(0, 900));
await shot("example-site-live-scrolled", { wait: 1200 });
// 3. How it works
await go("/");
await scrollTo("#how");
await shot("how-it-works");
await go("/login?mode=signup");
await shot("how-1-sign-up");
await go("/login");
await page.fill("input[name=email]", "owner@webster.test");
await page.fill("input[name=password]", "correct-horse-9");
await page.click("button:has-text('Sign in')");
await page.waitForURL(/dashboard/);
await go("/dashboard/new");
await shot("how-2-tell-us-about-the-business");
await go(`/dashboard/sites/${site}`);
await shot("how-3-your-site-is-built", { wait: 1500 });
await scrollTo("#agent-form");
await page.click("#agent-form button:text-is('Prices')");
await shot("how-4-ask-for-changes");
await go(`/dashboard/sites/${site}`);
await scrollTo("text=This month's refresh is ready");
await shot("how-5-monthly-refresh", { wait: 1500 });
// 4. Plans
await go("/pricing");
await shot("plans");
await page.evaluate(() => window.scrollTo(0, 420));
await shot("plans-details");
await go("/checkout/unlimited");
await shot("plans-checkout");
// 5. Everything else
await go("/dashboard");
await shot("home-ask-your-agent", { wait: 1500 });
await page.click("[data-home-ask] button:text-is('Animations')");
await shot("home-animation-ideas");
await page.keyboard.press("Control+k");
await page.keyboard.type("bookings");
await shot("find-anything");
await page.keyboard.press("Escape");
await go("/dashboard/agents");
await shot("ai-agent");
await go("/dashboard/agents?skill=ads");
await shot("ai-agent-skill-picked");
await go(`/dashboard/agents/${thread}`);
await shot("ai-agent-answer");
await go("/dashboard/growth");
await shot("growth-dashboard-and-weekly-tip");
await go(`/dashboard/sites/${site}#results`);
await shot("monthly-results-report", { wait: 1200 });
await go("/login"); // a full load, so the next address opens its tab
await go(`/dashboard/sites/${site}#brand`);
await shot("brand-kit");
await go("/dashboard/leads");
await shot("leads-inbox-and-review-requests");
await go(`/s/${slug}`);
await scrollTo("form[data-lead]");
await shot("site-form-goes-to-leads-inbox", { wait: 1200 });
await go("/dashboard/clients");
await shot("clients-and-check-ins");
await go(`/preview/${preview}`);
await shot("free-preview-from-any-website", { wait: 1800 });
await go(`/preview/${preview}?view=side`);
await shot("free-preview-before-and-after", { wait: 2500 });
await go("/dashboard/account");
await scrollTo("#ownership");
await shot("website-ownership-handover");
await go("/dashboard/account");
await shot("billing");
await scrollTo("#add-ons");
await shot("billing-add-ons-extra-sites");
// Launch features, on the site the e2e run set up (Rosa's Cakes)
const cakes = sql(`select id from sites where slug='rosas-cakes'`);
if (cakes) {
  sql(`update sites set owner_id='${ownerId}' where id='${cakes}'`);
  await go(`/dashboard/sites/${cakes}?page=%2Fabout`);
  await scrollTo("#preview");
  await shot("multi-page-site-with-page-tabs");
  await go("/login");
  await go(`/dashboard/sites/${cakes}#content`);
  await shot("pick-pages-and-upload-photos");
  await go(`/dashboard/store?site=${cakes}`);
  await shot("online-store-products-and-payouts");
  await scrollTo("#orders");
  await shot("online-store-orders");
  sql(`insert into bookings (site_id, service, starts_at, ends_at, name, email, phone, note) values ('${cakes}', 'Cake tasting', date_trunc('day', now()) + interval '1 day 15 hours', date_trunc('day', now()) + interval '1 day 16 hours', 'Maya Lopez', 'maya@example.com', '555-0142', 'Wedding cake for 80 guests') on conflict do nothing`);
  await go(`/dashboard/bookings?site=${cakes}`);
  await shot("bookings-services-and-hours");
  await go(`/s/rosas-cakes/shop`);
  await shot("customer-site-shop-page", { wait: 1800 });
  await go(`/s/rosas-cakes/book`);
  await shot("customer-site-booking-page", { wait: 1800 });
  const redesign = sampleSite("Rosa's Cakes", { refresh: true, version: 2 }).replace(/ \(update \d+\)/, "").replace("<!DOCTYPE html>", "<!DOCTYPE html>\n<!-- changes: New split hero with your shop photo | Bolder type | Menu as cards -->");
  fs.writeFileSync("/tmp/tour-redesign.sql", "update sites set pending_kind='redesign', pending_html = $html$" + redesign + "$html$ where id='" + cakes + "';");
  execSync("psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -q -f /tmp/tour-redesign.sql");
  await go(`/dashboard/sites/${cakes}`);
  await scrollTo("#refresh");
  await shot("quarterly-redesign-ready-to-review");
  sql(`update sites set pending_html=null, pending_kind='refresh' where id='${cakes}'`);
}
await go("/terms");
await shot("terms-of-service-in-the-app");
await go("/dashboard/admin");
await shot("staff-only-ai-cost-per-account");
await go("/dashboard/settings");
await shot("settings");
await go("/help");
await shot("help-center");
await page.setViewportSize({ width: 390, height: 844 });
await go("/");
await shot("phone-landing-page");
await browser.close();
