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
let dialogFired = false;
page.on("dialog", (d) => { dialogFired = true; d.dismiss(); });

try {
  // 1. Landing and pricing
  await page.goto(APP);
  await shot("01-home");
  await page.locator("button:has-text('OK')").click().catch(() => {}); // dismiss the cookie notice
  check((await page.textContent("h1")).includes("professional website"), "Home page loads");
  await page.goto(`${APP}/pricing`);
  await page.waitForTimeout(800);
  await shot("02-pricing");
  check((await page.locator("text=Renews").count()) === 0 && (await page.locator("text=until you cancel").count()) > 0, "Pricing shows renewal terms");

  // 2. Sign up via the trial button (signed-out -> sign-up -> back to checkout)
  await page.click("text=Start 3-day free trial");
  await page.waitForURL(/\/login\?mode=signup/);
  await page.fill("input[name=full_name]", "Rosa Martinez");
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

  // 8b. One AI agent with skills: starters, follow-ups, usage limits
  await page.goto(`${APP}/dashboard/agents`);
  await shot("13-ai-agent");
  check((await page.locator("h1:has-text('Sparky')").count()) === 1 && (await page.locator("text=Start a task").count()) === 0, "One agent, shown under the customer's name");
  await page.goto(`${APP}/dashboard/agents?skill=ads`);
  await page.click("button:has-text('Google search ads')");
  check((await page.inputValue("textarea[name=request]")).includes("10 headlines"), "One-click starter fills the request");
  await page.selectOption("select[name=tone]", { index: 1 });
  await shot("14-ai-task");
  const logStart = mockLog().length;
  await page.click("button:has-text('Ask Sparky')");
  await page.waitForURL(/\/dashboard\/agents\/[0-9a-f-]{36}/, { timeout: 60000 });
  await shot("15-ai-answer");
  check(/TEAM role="Sparky" biz="Name: Rosa's Bakery"/.test(mockLog()) && sql(`select (messages->0->>'content') like '%Tone:%' from agent_threads order by created_at limit 1`) === "t", "Agent gets the business details and picked tone");
  check(/TEAM role="Sparky".*effort=max/.test(mockLog()) && !mockLog().slice(logStart).includes("GPT model=") && (await page.locator("text=GPT draft idea").count()) === 0, "Standard plan: agent runs on Claude alone at max effort");
  check((await page.locator("text=used Ads + Scripts").count()) === 1 && (await page.locator("text=[skills:").count()) === 0, "Answer shows which skills the agent picked on its own");
  check((await page.locator("h3:has-text('Ad 1')").count()) === 1 && (await page.locator("ol li").count()) === 2, "Answer is formatted (headings, lists)");
  check(!dialogFired && (await page.locator("text=<script>alert(1)</script>").count()) === 1, "Agent output can't run code on the page");
  const planBefore = sql(`select plan from profiles where id='${userId}'`);
  sql(`update profiles set plan='unlimited' where id='${userId}'`);
  await page.click("button:has-text('Shorter')");
  await page.click("button:has-text('Send')");
  await page.waitForSelector("text=(turn 3)", { timeout: 60000 });
  check(/GPT model=gpt-6\.3-astra effort=max inputs=3/.test(mockLog()) && /MERGE effort=high hasA=true hasB=true/.test(mockLog()) && (await page.locator("text=GPT draft idea").count()) === 1, "Webster Unlimited: Claude and GPT-6.3 Astra both draft, then merge into one answer");
  sql(`update profiles set plan='${planBefore}' where id='${userId}'`);
  check(mockLog().includes("turns=3") && (await page.locator("text=Copy").count()) >= 2, "Follow-up keeps the conversation");
  check(sql(`select agent_tasks_used from profiles where id='${userId}'`) === "2", "AI agent requests are counted");
  sql(`update profiles set agent_tasks_used=10 where id='${userId}'`);
  await page.goto(`${APP}/dashboard/agents`);
  await page.fill("textarea[name=request]", "Monthly growth pack please");
  await page.click("button:has-text('Ask Sparky')");
  await page.waitForURL(/error=/);
  check((await page.locator("text=used all 10 AI agent requests").count()) === 1, "Monthly AI limit is enforced with a clear message");
  sql(`update profiles set agent_tasks_used=0 where id='${userId}'`);

  // 8c. Free AI preview from any web address
  const visitor = await browser.newContext();
  const vp = await visitor.newPage();
  await vp.goto(`${APP}/preview`);
  await vp.fill("input[name=url]", "localhost");
  await vp.click("button:has-text('Build my free preview')");
  await vp.waitForURL(/error=/);
  check((await vp.locator("text=doesn't look like a public website").count()) === 1, "Preview refuses non-public addresses");
  await vp.fill("input[name=url]", "http://10.0.0.5/admin");
  await vp.click("button:has-text('Build my free preview')");
  await vp.waitForURL(/error=.*previewed/);
  ok("Preview refuses private network addresses");
  await vp.fill("input[name=url]", "http://127.0.0.1:4010/oldsite");
  await vp.click("button:has-text('Build my free preview')");
  await vp.waitForURL(/\/preview\/[0-9a-f]{32}/, { timeout: 60000 });
  await vp.screenshot({ path: `${SHOTS}/16-preview.png` });
  check((await vp.locator("h1:has-text(\"Rosa's Old Bakery\")").count()) === 1 && (await vp.locator("iframe").count()) === 1, "Preview built from an existing website");
  const plog = mockLog();
  check(plog.includes("Family bakery since 1998") && plog.includes("tel:+15125550100") && !plog.includes("var secret"), "Preview reads the real details (not the page's scripts)");
  const previewUrl = vp.url();
  await vp.goto(`${APP}/preview`);
  await vp.fill("input[name=url]", "http://127.0.0.1:4010/oldsite");
  await vp.click("button:has-text('Build my free preview')");
  await vp.waitForURL(/\/preview\/[0-9a-f]{32}/, { timeout: 60000 });
  await vp.goto(`${APP}/preview`);
  await vp.fill("input[name=url]", "http://127.0.0.1:4010/oldsite");
  await vp.click("button:has-text('Build my free preview')");
  await vp.waitForURL(/error=/);
  check((await vp.locator("text=used today's free previews").count()) === 1, "Free previews are limited per day");
  await visitor.close();
  await page.goto(previewUrl);
  await page.click("button:has-text('Make this my website')");
  await page.waitForURL(/saved=claimed/);
  const claimed = sql(`select count(*) from sites where owner_id='${userId}' and name like 'Rosa''s Old%' and html is not null`);
  check(claimed === "1", "Preview becomes a real site in one click");
  sql(`delete from sites where name like 'Rosa''s Old%'`);
  await page.goto(`${APP}/dashboard/sites/${siteId}`);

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
  await cp.fill("input[name=full_name]", "Tony Russo");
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
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  check(
    (await page.locator("text=You're helping with this client site").count()) === 1 && (await page.locator("summary:has-text('Delete this site')").count()) === 0,
    "Agency keeps helper access (no delete, domain or handover controls)",
  );

  // 10c. Agency keeps paying for a client's site
  const tonySite = sql(`select id from sites where name like 'Tony%'`);
  await page.goto(`${APP}/dashboard/sites/${tonySite}`);
  await page.fill("input[name=email]", "client@webster.test");
  await page.check("input[name=billing][value=sender]");
  await page.click("button:has-text('Send handover')");
  await page.waitForURL(/saved=transfer/);
  const tonyToken = sql(`select token from site_transfers where status='pending' and site_name like 'Tony%'`);
  await cp.goto(`${APP}/transfer/${tonyToken}`);
  check((await cp.locator("text=keeps paying for it").count()) === 1 && (await cp.locator("text=will keep access").count()) === 1, "Client is told who pays and who keeps access");
  await cp.click("button:has-text('Accept website')");
  await cp.waitForURL(/saved=accepted/);
  check(sql(`select billed_to from sites where id='${tonySite}'`) === userId, "Site billed to the agency after handover");
  await cp.screenshot({ path: `${SHOTS}/17-client-site.png` });
  check((await cp.locator("text=Paid for by owner@webster.test").count()) === 1, "Client sees who pays for their site");
  await cp.click("button:has-text('Build my site')");
  await cp.waitForURL((u) => u.pathname.endsWith(tonySite) && u.search === "", { timeout: 60000 });
  check(sql(`select status from sites where id='${tonySite}'`) === "live", "Client without a plan can build because the agency pays");

  // 10d. Agency works on the client's site and logs monthly check-ins
  await page.goto(`${APP}/dashboard/sites/${tonySite}`);
  await page.fill("textarea[name=notes]", "Add a winter special");
  await page.click("button:has-text('Update my site')");
  await page.waitForTimeout(3000);
  check(sql(`select count(*) from site_versions where site_id='${tonySite}'`) === "2", "Agency can update a client's site after handover");
  await page.goto(`${APP}/dashboard/clients`);
  await page.screenshot({ path: `${SHOTS}/18-clients.png`, fullPage: true });
  check((await page.locator("text=Check-in due").count()) === 2, "Clients page lists client sites due a check-in");
  await page.locator(`form:has(input[name=site_id][value='${tonySite}']) input[name=note]`).fill("Wants a holiday banner");
  await page.locator(`form:has(input[name=site_id][value='${tonySite}']) button:has-text('Log check-in')`).click();
  await page.waitForURL(/saved=checkin/);
  check(sql(`select checkin_note from site_collaborators where site_id='${tonySite}'`) === "Wants a holiday banner", "Check-in logged with a note");
  const remC = await cron("/api/cron/reminders");
  check(remC.checkinReminders === 1 && mockLog().includes("Time to check in with 1 client"), "Monthly check-in reminder emailed to the agency", JSON.stringify(remC));
  await page.goto(`${APP}/dashboard/clients`);
  await page.locator(`form:has(input[value='${tonySite}']) button:has-text('Stop paying for this site')`).click();
  await page.waitForURL(/saved=billing-stopped/);
  check(sql(`select coalesce(billed_to::text,'none') from sites where id='${tonySite}'`) === "none" && mockLog().includes("your plan has changed"), "Agency can stop paying; client is told");

  // 10e. Client removes the agency's access
  await cp.goto(`${APP}/dashboard/sites/${siteId}`);
  await cp.click("button:has-text('Remove')");
  await cp.waitForURL(/saved=access-removed/);
  check(sql(`select count(*) from site_collaborators where site_id='${siteId}'`) === "0", "Owner can remove the agency's access");

  // 10b. Webster Unlimited is labeled for agencies; the old Agency plan is gone
  await page.goto(`${APP}/pricing`);
  check((await page.locator("text=Most required for agencies").count()) > 0 && (await page.locator("text=$200").count()) === 0, "Webster Unlimited shown as most required for agencies");
  await page.goto(`${APP}/checkout/agency`);
  check((await page.locator("text=Your plan").count()) === 0 && (await page.locator("button:has-text('Continue to secure checkout'), button:has-text('Start my')").count()) === 0, "Agency plan removed");
  await page.goto(`${APP}/pricing`);
  check((await page.locator("text=1 to 24 websites").count()) === 1 && (await page.locator("text=1 to 96 websites").count()) === 1, "New site limits shown (24 / 48 / 96 / unlimited)");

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
  await page.goto(`${APP}/dashboard/settings`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("text=Download my data")]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  check(exported.account?.email === "owner@webster.test" && Array.isArray(exported.consents), "Data export downloads", `${exported.consents.length} consents`);

  // 13. Password reset and sign out / guard
  await page.locator("button:has-text('Sign out'):visible").click();
  await page.waitForURL(APP + "/");
  await page.goto(`${APP}/dashboard`);
  check(page.url().includes("/login"), "Signed-out visitors are sent to sign in");
  await page.goto(`${APP}/login?mode=reset`);
  await page.fill("input[name=email]", "owner@webster.test");
  await page.click("button:has-text('Send reset link')");
  await page.waitForURL(/check=reset/);
  ok("Password reset request");

  // 13b. Sidebar navigation
  await page.goto(`${APP}/login`);
  await page.fill("input[name=email]", "owner@webster.test");
  await page.fill("input[name=password]", "correct-horse-9");
  await page.click("button:has-text('Sign in')");
  await page.waitForURL(/\/dashboard/);
  await page.click("aside >> text=AI agent");
  await page.waitForURL(/\/dashboard\/agents/);
  await shot("19-sidebar");
  check((await page.locator("aside a[aria-current=page]:visible").first().textContent()).includes("AI agent"), "Left sidebar navigates and highlights the current page");
  check((await page.locator("#agent-skills a:visible").count()) === 6 && (await page.locator("#agent-skills a:visible").first().textContent()).includes("Sparky"), "AI agent slides open in the sidebar: the agent, then each skill");
  await page.click("#agent-skills >> text=SEO");
  await page.waitForURL(/skill=seo/);
  check((await page.locator("h2:has-text('SEO: what do you need?')").count()) === 1 && (await page.locator("input[name=focus][value=seo]").count()) === 1, "Picking a skill opens the agent with that skill chosen");
  await shot("21-sidebar-open");
  await page.goto(`${APP}/dashboard/agents`);
  await page.locator("summary:has-text('Customize name')").click();
  await page.fill("input[name=agent_name]", "Max");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/saved=agent/);
  check((await page.locator("h1:has-text('Max')").count()) === 1 && (await page.locator("button:has-text('Ask Max')").count()) === 1, "Customer can name their agent anything");
  await page.locator("summary:has-text('Customize name')").click();
  await page.fill("input[name=agent_name]", "B1tch");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/error=/);
  ok("Rude agent names are blocked");
  await page.locator("aside >> text=Rosa Martinez").waitFor({ timeout: 10000 }).catch(() => {});
  const asideText = await page.locator("aside").last().innerText();
  check(/Rosa Martinez\s*owner@webster\.test/.test(asideText), "Sidebar shows the customer's name with their email under it");
  await page.click("aside >> text=Settings");
  await page.waitForURL(/\/dashboard\/settings/);
  await page.fill("input[name=full_name]", "Rosa M. Martinez");
  await page.click("button:has-text('Save name')");
  await page.waitForURL(/saved=name/);
  await page.locator("aside >> text=Rosa M. Martinez").waitFor({ timeout: 10000 }).catch(() => {});
  check((await page.locator("aside >> text=Rosa M. Martinez").count()) === 1, "Settings page changes the name shown in the sidebar");
  await shot("20-settings");
  await page.click("aside >> text=Help center");
  await page.waitForURL(/\/help/);
  await shot("22-help");
  await page.fill("input[type=search]", "cancel");
  check((await page.locator("summary:has-text('How do I cancel?')").count()) === 1 && (await page.locator("summary:has-text('How do I make my first website?')").count()) === 0, "Help center search finds the right answer");
  await page.fill("textarea[name=message]", "How do I add a second location?");
  await page.click("button:has-text('Send message')");
  await page.waitForURL(/sent=1/);
  check(/Help request \(Websites\) from owner@webster\.test/.test(mockLog()), "Help center contact form emails support");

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
