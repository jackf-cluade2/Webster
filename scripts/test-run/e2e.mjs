// End-to-end test run of Webster against local Supabase, stripe-mock and a Claude stand-in.
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(new URL("../../package.json", import.meta.url).pathname);
const Stripe = require("stripe");
const stripe = new Stripe("sk_test_123");

const MOCK_LOG = new URL("./mock.log", import.meta.url).pathname;
const APP = "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? "test-results";
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const ok = (step, detail = "") => { results.push({ step, ok: true, detail }); console.log("PASS", step, detail); };
const bad = (step, detail = "") => { results.push({ step, ok: false, detail }); console.log("FAIL", step, detail); };
const check = (cond, step, detail) => (cond ? ok(step, detail) : bad(step, detail));
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -At -F '|' -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const mockLog = () => fs.readFileSync(MOCK_LOG, "utf8");

async function webhook(event) {
  const payload = JSON.stringify(event);
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" });
  const r = await fetch(`${APP}/api/stripe/webhook`, { method: "POST", body: payload, headers: { "stripe-signature": header, "content-type": "application/json" } });
  return r.status;
}
const cron = (path) => fetch(`${APP}${path}`, { headers: { authorization: "Bearer cron_test_secret" } }).then((r) => r.json());

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const owner = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await owner.newPage();
page.setDefaultTimeout(20000);
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });

try {
  // 1. Landing and pricing
  await page.goto(APP);
  await shot("01-home");
  check((await page.textContent("h1")).includes("professional website"), "Home page loads");
  await page.goto(`${APP}/pricing`);
  await page.waitForTimeout(800);
  await shot("02-pricing");
  check((await page.locator("text=Renews").count()) === 0 && (await page.locator("text=until you cancel").count()) > 0, "Pricing shows renewal terms");

  // 2. Sign up via the trial button (signed-out -> sign-up -> back to checkout)
  await page.click("text=Start 3-day free trial");
  await page.waitForURL(/\/login\?mode=signup/);
  await page.fill("input[name=email]", "owner@webster.test");
  await page.fill("input[name=password]", "correct-horse-9");
  await shot("03-signup");
  await page.click("button:has-text('Create account')");
  // checkbox not ticked -> browser blocks submit
  check(page.url().includes("/login"), "Sign-up blocked until terms are ticked");
  await page.check("input[name=agree]");
  await page.click("button:has-text('Create account')");
  await page.waitForURL(/\/checkout\/standard/);
  ok("Sign up and land on checkout");
  const termsConsent = sql("select count(*) from consents where kind='terms'");
  check(termsConsent === "1", "Terms consent recorded at sign-up");

  // 3. Checkout confirmation with tick boxes; capture the Stripe redirect
  await shot("04-checkout");
  let stripeUrl = null;
  await page.route(/checkout\.stripe\.com|stripe\.com/, (route) => { stripeUrl = route.request().url(); route.fulfill({ status: 200, body: "stripe checkout (mock)" }); });
  await page.check("input[name=auto_renewal]");
  await page.check("input[name=start_now]");
  await page.click("button:has-text('Start my 3-day free trial')");
  await page.waitForTimeout(2500);
  check(!!stripeUrl, "Redirects to Stripe Checkout", stripeUrl ?? page.url());
  const consents = sql("select kind from consents where kind<>'terms' order by kind");
  check(consents === "auto_renewal\nstart_now", "Auto-renewal and start-now consents saved", consents.replace("\n", ", "));

  // 4. Stripe confirms payment (signed webhook)
  const userId = sql("select id from profiles where email='owner@webster.test'");
  const sub = await stripe.subscriptions.create({ customer: "cus_mock", items: [{ price: "price_standard" }] }, { host: "localhost", port: 12111, protocol: "http" }).catch(() => null);
  const status = await webhook({
    id: "evt_1", object: "event", type: "checkout.session.completed", api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: "cs_1", object: "checkout.session", mode: "subscription", client_reference_id: userId, metadata: { user_id: userId, plan: "standard" }, subscription: sub?.id ?? "sub_mock", customer_details: { email: "owner@webster.test" } } },
  });
  check(status === 200, "Webhook accepted", `HTTP ${status}`);
  const plan = sql(`select plan, plan_status from profiles where id='${userId}'`);
  check(plan.startsWith("standard|"), "Plan activated after payment", plan);
  check(mockLog().includes('subject="Your Webster Standard plan is confirmed"'), "Purchase confirmation email sent");
  const badSig = await fetch(`${APP}/api/stripe/webhook`, { method: "POST", body: "{}", headers: { "stripe-signature": "t=1,v1=bad" } });
  check(badSig.status === 400, "Webhook rejects a forged signature");

  // 5. Dashboard, agent name, create a site
  await page.goto(`${APP}/dashboard`);
  await shot("05-dashboard-empty");
  await page.fill("input[name=agent_name]", "B1tch");
  await page.click("button:has-text('Save name')");
  await page.waitForURL(/error=/);
  check((await page.locator("text=Please pick a different name").count()) > 0, "Rude agent name is blocked");
  await page.fill("input[name=agent_name]", "Sparky");
  await page.click("button:has-text('Save name')");
  await page.waitForURL(/saved=agent/);
  check((await page.locator("h2:has-text('Sparky')").count()) > 0 && (await page.locator("text=AI agent").count()) > 0, "Agent renamed and labeled as AI");

  await page.fill("input[name=name]", "Rosa's Bakery");
  await page.fill("input[name=industry]", "Bakery");
  await page.fill("textarea[name=description]", "Family bakery in Austin. Sourdough and custom cakes.");
  await page.click("button:has-text('Create site')");
  await page.waitForURL(/\/dashboard\/sites\//);
  const siteId = page.url().split("/sites/")[1].split("?")[0];
  ok("Site created", siteId);

  // 6. Agent builds the site
  await page.click("button:has-text('Build my site')");
  await page.waitForURL((u) => !u.search.includes("new=1") && u.pathname.endsWith(siteId), { timeout: 60000 });
  await page.waitForTimeout(500);
  await shot("06-site-built");
  const site = sql(`select status, slug, length(html) from sites where id='${siteId}'`);
  check(site.startsWith("live|"), "Agent built the site", site);
  check(mockLog().includes("model=claude-opus-5-5") && mockLog().includes('fallbacks="default"'), "Claude called with Opus 5.5 and refusal fallback");
  const slug = site.split("|")[1];
  const pub = await fetch(`${APP}/s/${slug}`);
  check(pub.status === 200 && (pub.headers.get("content-security-policy") ?? "").includes("sandbox"), "Public site URL works and is sandboxed", `/s/${slug}`);
  check((await page.locator("text=check that names, prices").count()) > 0, "AI fact-check reminder shown");

  // 7. Ask for a change
  await page.fill("textarea[name=notes]", "Add our holiday hours");
  await page.click("button:has-text('Update my site')");
  await page.waitForTimeout(3000);
  check(sql(`select count(*) from site_versions where site_id='${siteId}'`) === "2", "Change request creates a new version");

  // 8. Monthly refresh needs approval
  sql(`update sites set last_refreshed_at = now() - interval '40 days' where id='${siteId}'`);
  const before = sql(`select md5(html) from sites where id='${siteId}'`);
  const refreshRes = await cron("/api/cron/monthly-refresh");
  check(refreshRes.refreshed?.[0]?.ok === true, "Monthly refresh job ran", JSON.stringify(refreshRes));
  check(sql(`select md5(html) from sites where id='${siteId}'`) === before, "Live site unchanged until approved");
  check(mockLog().includes("monthly refresh is ready to review"), "Owner emailed about the refresh");
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  await shot("07-refresh-ready");
  await page.click("button:has-text('Publish refresh')");
  await page.waitForURL(/saved=published/);
  check(sql(`select md5(html) <> '${before}' and pending_html is null from sites where id='${siteId}'`) === "t", "Approved refresh goes live");
  await page.click("text=Restore >> nth=0");
  await page.waitForURL(/saved=restored/);
  ok("Restore an earlier version");

  // 9. Custom domain (no Vercel keys yet)
  await page.fill("input[name=domain]", "rosasbakery.com");
  await page.click("button:has-text('Connect domain')");
  await page.waitForURL(/error=/);
  check((await page.locator("text=Custom domains come with Advanced").count()) > 0, "Custom domain blocked on Standard plan");
  sql(`update sites set custom_domain='rosasbakery.com' where id='${siteId}'`);
  const hosted = execSync(`curl -s -H "Host: rosasbakery.com" ${APP}/`).toString();
  check(hosted.includes("Rosa"), "Custom domain serves the customer's site");
  sql(`update sites set custom_domain=null where id='${siteId}'`);

  // 10. Transfer to a client
  // 10a. Bulk handover from Billing and settings, with resend and cancel
  await page.goto(`${APP}/dashboard`);
  await page.fill("input[name=name]", "Tony's Barbers");
  await page.fill("textarea[name=description]", "Barber shop.");
  await page.click("button:has-text('Create site')");
  await page.waitForURL(/\/dashboard\/sites\//);
  await page.goto(`${APP}/dashboard/account#ownership`);
  await page.locator("input[name=site_ids]").nth(0).check();
  await page.locator("input[name=site_ids]").nth(1).check();
  await page.fill("#ownership input[name=email]", "client@webster.test");
  await page.fill("#ownership textarea[name=message]", "Here are your new websites!");
  await page.screenshot({ path: `${SHOTS}/11-ownership.png`, fullPage: true });
  await page.click("button:has-text('Send handover')");
  await page.waitForURL(/saved=handover/);
  check(sql(`select count(*) from site_transfers where status='pending'`) === "2" && mockLog().includes("2 websites are ready for you to take over"), "Bulk handover: 2 sites, one email");
  await page.locator("button:has-text('Resend')").first().click();
  await page.waitForURL(/saved=resent/);
  ok("Resend handover");
  const tonyId = sql(`select id from site_transfers where status='pending' and site_name like 'Tony%'`);
  await page.locator(`form:has(input[value='${tonyId}']) button:has-text('Cancel')`).click();
  await page.waitForURL(/saved=handover-canceled/);
  check(sql(`select status from site_transfers where id='${tonyId}'`) === "canceled", "Cancel a handover before it's accepted");
  const token = sql(`select token from site_transfers where status='pending'`);
  check(!!token && mockLog().includes("to=client@webster.test"), "Transfer email sent to client");
  const client = await browser.newContext();
  const cp = await client.newPage();
  await cp.goto(`${APP}/transfer/${token}`);
  await cp.screenshot({ path: `${SHOTS}/12-handover-preview.png` });
  check((await cp.locator("iframe").count()) === 1 && (await cp.locator("text=Here are your new websites!").count()) > 0, "Client sees a live preview and the note before accepting");
  await cp.click("text=Create a free account to accept");
  await cp.fill("input[name=email]", "client@webster.test");
  await cp.fill("input[name=password]", "client-pass-123");
  await cp.check("input[name=agree]");
  await cp.click("button:has-text('Create account')");
  await cp.waitForURL(/\/transfer\//);
  await cp.screenshot({ path: `${SHOTS}/08-transfer-accept.png` });
  await cp.click("button:has-text('Accept website')");
  await cp.waitForURL(/saved=accepted/);
  const newOwner = sql(`select p.email from sites s join profiles p on p.id=s.owner_id where s.id='${siteId}'`);
  check(newOwner === "client@webster.test", "Client accepted and now owns the site");
  check(mockLog().includes("has been handed over") && mockLog().includes("You now own"), "Receipts emailed to both sides");
  const ownerView = await page.goto(`${APP}/dashboard/sites/${siteId}`);
  check(page.url().endsWith("/dashboard") || (await page.locator("text=Rosa").count()) === 0 || ownerView.status() === 404, "Previous owner no longer sees it");

  // 10b. Agency plan
  await page.goto(`${APP}/pricing`);
  check((await page.locator("text=Required for store agencies and cold-calling website agencies").count()) > 0, "Agency plan shown as required for agencies");
  await page.goto(`${APP}/checkout/agency`);
  check((await page.locator("input[name=agency]").count()) === 1 && (await page.locator("text=$200").count()) > 0, "Agency checkout asks for agency confirmation");

  // 11. Trial reminder
  sql(`update profiles set plan_status='trialing', trial_ends_at = now() + interval '12 hours', trial_reminder_sent_at=null, cancel_at_period_end=false where id='${userId}'`);
  const rem = await cron("/api/cron/reminders");
  check(rem.trialReminders === 1 && mockLog().includes("free trial ends tomorrow"), "Trial reminder sent 24h before the end", JSON.stringify(rem));
  const rem2 = await cron("/api/cron/reminders");
  check(rem2.trialReminders === 0, "Reminder isn't sent twice");

  // 12. Billing and settings: cancel, refund, export
  sql(`update profiles set stripe_customer_id='cus_mock', stripe_subscription_id='${sub?.id ?? "sub_mock"}' where id='${userId}'`);
  await page.goto(`${APP}/dashboard/account`);
  await shot("09-billing");
  await page.click("summary:has-text('Cancel plan')");
  await page.click("button:has-text('Yes, cancel my plan')");
  await page.waitForURL(/saved=canceled/);
  check(sql(`select cancel_at_period_end from profiles where id='${userId}'`) === "t", "Cancel plan works in one step");
  await page.click("summary:has-text('Request a refund')");
  await page.fill("textarea[name=reason]", "Testing");
  await page.click("button:has-text('Send refund request')");
  await page.waitForURL(/saved=refund/);
  check(sql(`select count(*) from refund_requests`) === "1" && mockLog().includes("Refund request from owner@webster.test"), "Refund request logged and emailed to support");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Download my data")]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  check(exported.account?.email === "owner@webster.test" && Array.isArray(exported.consents), "Data export downloads", `${exported.consents.length} consents`);

  // 13. Password reset and sign out / guard
  await page.click("button:has-text('Sign out')");
  await page.waitForURL(APP + "/");
  await page.goto(`${APP}/dashboard`);
  check(page.url().includes("/login"), "Signed-out visitors are sent to sign in");
  await page.goto(`${APP}/login?mode=reset`);
  await page.fill("input[name=email]", "owner@webster.test");
  await page.click("button:has-text('Send reset link')");
  await page.waitForURL(/check=reset/);
  ok("Password reset request");

  // 14. Mobile view of the home page
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const pp = await phone.newPage();
  await pp.goto(APP);
  await pp.waitForTimeout(800);
  await pp.screenshot({ path: `${SHOTS}/10-home-phone.png` });
  const overflow = await pp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, "Home page fits a phone screen");
} catch (e) {
  bad("Unexpected error", String(e).slice(0, 500));
  await shot("error").catch(() => {});
} finally {
  await browser.close();
  fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
}
