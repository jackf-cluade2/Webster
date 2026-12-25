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
  check((await page.locator("[data-trial]:has-text('3 days free')").count()) === 1, "The free trial stands out on Standard, and only there");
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
  check(/STRIPE \/v1\/checkout\/sessions .*automatic_tax(\[|%5B)enabled(\]|%5D)=true/.test(mockLog()) && /customer_update(\[|%5B)address(\]|%5D)=auto/.test(mockLog()), "Checkout adds sales tax from the billing address");
  check(sql("select wording like '%, plus any sales tax, every month%' from consents where kind='auto_renewal'") === "t", "Customers agree to sales tax before paying");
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
  check((await page.locator("[data-first-steps] li").count()) === 3 && (await page.locator("[data-first-steps] a:has-text('Start')").count()) === 1, "New customers see the next step to take");
  await page.goto(`${APP}/dashboard/agents`);
  await page.click("summary:has-text('Customize name')");
  await page.fill("input[name=agent_name]", "B1tch");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/error=/);
  check((await page.locator("text=Please pick a different name").count()) > 0, "Rude agent name is blocked");
  await page.click("summary:has-text('Customize name')");
  await page.fill("input[name=agent_name]", "Sparky");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/saved=agent/);
  check((await page.locator("h1:has-text('Sparky')").count()) > 0 && (await page.locator("text=AI agent").count()) > 0, "Agent renamed and labeled as AI");

  await page.goto(`${APP}/dashboard/new`);
  await page.fill("input[name=name]", "Rosa's Bakery");
  await page.click("button:text-is('Bakery')");
  await page.click("button:text-is('Take bookings')");
  await page.click("button:text-is('Sell products')");
  check((await page.inputValue("input[name=industry]")) === "Bakery" && (await page.inputValue("input[name=goals]")) === "Take bookings, Sell products", "One-tap suggestions fill the new-website form");
  await page.fill("textarea[name=description]", "Family bakery in Austin. Sourdough and custom cakes.");
  await page.fill("input[name=phone]", "(512) 555-0142");
  await page.click("button:has-text('Create site')");
  await page.waitForURL(/\/dashboard\/sites\//);
  const siteId = page.url().split("/sites/")[1].split("?")[0];
  check(sql(`select brand_kit->>'phone' from sites where id='${siteId}'`) === "(512) 555-0142", "The phone number from the new-website form is saved");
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
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  await page.waitForLoadState("networkidle");
  await page.click("button:text-is('Prices')");
  check((await page.inputValue("textarea[name=notes]")).includes("[item]") && (await page.evaluate(() => { const t = document.querySelector("textarea[name=notes]"); return t.value.slice(t.selectionStart, t.selectionEnd); })) === "[item]", "A ready-made idea fills the box and selects the first blank");
  await page.keyboard.type("the oil change");
  check((await page.evaluate(() => document.querySelector("#agent-form").checkValidity())) === false, "A request with a blank left can't be sent by accident");
  await page.keyboard.press("Tab");
  await page.keyboard.type("$49");
  check((await page.inputValue("textarea[name=notes]")) === "Change the price of the oil change to $49." && (await page.evaluate(() => document.querySelector("#agent-form").checkValidity())), "Tab jumps to the next blank");
  await page.click("button:text-is('Animations')");
  check((await page.locator("[aria-label='Ready-made requests'] button.rounded-full").count()) === 16, "16 animations are one click away");
  await page.fill("textarea[name=notes]", "Add our holiday hours");
  await page.click("button:has-text('Update my site')");
  await page.waitForTimeout(3000);
  check(sql(`select count(*) from site_versions where site_id='${siteId}'`) === "2", "Change request creates a new version");
  check(mockLog().includes("SMALL-UPDATE"), "Update anytime keeps the design and changes only the details");
  check((await page.locator("[data-just-changed] li").count()) === 3, "After an update the owner sees what changed");
  const [vNew, vOld] = sql(`select md5(html) from site_versions where site_id='${siteId}' order by created_at desc limit 2`).split("\n");
  await page.click("button:text-is('Undo')");
  await page.waitForURL(/saved=undone/);
  check(sql(`select md5(html) from sites where id='${siteId}'`) === vOld, "Undo puts the site back in one click");
  await page.click("button:text-is('Redo')");
  await page.waitForURL(/saved=redone/);
  check(sql(`select md5(html) from sites where id='${siteId}'`) === vNew, "Redo brings the change back");
  sql(`delete from site_versions where site_id='${siteId}' and note in ('Undid the last change', 'Brought the last change back')`);

  // 7b. Pin a comment on a spot of the preview, then send it with the update
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 5 && !(await page.locator("button:has-text('Done commenting')").count()); i++) {
    await page.click("button:has-text('Comment on a spot')").catch(() => {}); // retried until the page is ready to respond
    await page.waitForTimeout(500);
  }
  // The preview is drawn at full size and scaled to fit, so click where the heading really is on screen.
  const clickHeading = async () => {
    const frame = page.locator("iframe[title='Site preview']");
    const [box, heading] = await Promise.all([frame.boundingBox(), frame.contentFrame().locator("h1").first().evaluate((h) => { const r = h.getBoundingClientRect(); return { x: r.x + r.width / 3, y: r.y + r.height / 2, w: window.innerWidth }; })]);
    const k = box.width / heading.w;
    await page.mouse.click(box.x + heading.x * k, box.y + heading.y * k);
  };
  for (let i = 0; i < 5 && !(await page.locator("[data-pin-draft]").count()); i++) {
    await clickHeading();
    await page.waitForSelector("[data-pin-draft]", { timeout: 2000 }).catch(() => {}); // retried: on a slow machine the preview may not be listening yet
  }
  await page.waitForSelector("[data-pin-draft]");
  await page.fill("input[aria-label='Your comment for this spot']", "Make this headline shorter");
  await page.click("button:has-text('Add pin')");
  check((await page.locator("[data-pin-list] li").count()) === 1, "Owner pins a comment on a spot of the preview");
  await page.click("button:has-text('Done commenting')");
  await page.click("button:has-text('Update my site')");
  await page.waitForTimeout(3000);
  const pinLog = mockLog().split("\n").find((l) => l.includes("PINS ")) ?? "";
  check(pinLog.includes("Make this headline shorter") && pinLog.includes("main heading") && pinLog.includes("Home page"), "Agent gets the pinned comment and where it is", pinLog.slice(0, 200));
  check(sql(`select note from site_versions where site_id='${siteId}' order by created_at desc limit 1`).includes("Pinned: Make this headline shorter"), "History shows the pinned comment");
  check((await page.locator("[data-pin-list]").count()) === 0, "Pins clear after they are sent");

  // 7c. Customize everything reworks the whole look
  await page.click("label:has-text('Customize everything')");
  await page.fill("textarea[name=notes]", "Dark and bold, put the menu first");
  await page.click("button:has-text('Customize my site')");
  await page.waitForTimeout(3000);
  check(mockLog().includes("CUSTOMIZE") && sql(`select reason from site_versions where site_id='${siteId}' order by created_at desc limit 1`) === "customize", "Customize everything asks for a whole new look");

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
  await page.click("role=tab[name='History']");
  await page.click("button:text-is('Restore') >> nth=0");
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
  sql(`update profiles set agent_tasks_used=500 where id='${userId}'`);
  await page.goto(`${APP}/dashboard/agents`);
  check((await page.locator("text=Unlimited requests (fair use)").count()) === 1 && (await page.locator("text=/\\d+ of \\d+ requests/").count()) === 0, "No request counter or limit is shown to customers");
  await page.fill("textarea[name=request]", "Monthly growth pack please");
  await page.click("button:has-text('Ask Sparky')");
  await page.waitForURL(/\/dashboard\/agents\/[0-9a-f-]{36}/, { timeout: 60000 });
  ok("Standard plan has no monthly AI request limit (500 used, still answers)");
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
  check((await page.locator("text=Current site").count()) === 1, "Preview offers a before/after view");
  await page.click("button:has-text('Claim this site') >> nth=0");
  await page.waitForURL(/saved=claimed/);
  const claimed = sql(`select count(*) from sites where owner_id='${userId}' and name like 'Rosa''s Old%' and html is not null`);
  check(claimed === "1", "Preview becomes a real site in one click");
  sql(`delete from sites where name like 'Rosa''s Old%'`);
  sql(`update previews set claimed_site_id = null`);
  await page.goto(`${APP}/dashboard/sites/${siteId}`);

  // 8d. Protect profit fairly: AI cost log, fair-use guard, 10 sites + $5 extras on Unlimited, staff cost view
  const usage = sql(`select count(*), bool_or(kind='build'), bool_or(kind='refresh'), bool_or(kind='agent'), bool_or(provider='openai'), sum(cost_usd) > 0 from ai_usage where user_id='${userId}'`);
  check(usage.endsWith("|t|t|t|t|t"), "Every AI call is logged with its cost (builds, refreshes, agent; Claude and GPT separately)", usage);
  check(sql(`select count(*) from ai_usage where kind='preview' and user_id is null`) !== "0", "Free previews' AI cost is logged too");
  const planBefore2 = sql(`select plan from profiles where id='${userId}'`);
  sql(`update profiles set plan='unlimited' where id='${userId}'`);
  // Fair use: a burst of requests is slowed down, not blocked, and flagged for staff only.
  sql(`insert into agent_requests (user_id) select '${userId}' from generate_series(1, 20)`);
  await page.goto(`${APP}/dashboard/agents`);
  await page.fill("textarea[name=request]", "Three Instagram posts for the weekend");
  const burstStart = Date.now();
  await page.click("button:has-text('Ask Sparky')");
  await page.waitForURL(/\/dashboard\/agents\/[0-9a-f-]{36}/, { timeout: 90000 });
  check(Date.now() - burstStart >= 4000 && sql(`select fair_use_slowed_at is not null from profiles where id='${userId}'`) === "t", "Bursts of requests are slowed down (not blocked) and noted for staff");
  check((await page.locator("text=/slowed|too many requests|fair-use/i").count()) === 0, "Customers aren't shown fair-use warnings");
  await page.goto(`${APP}/dashboard/account#add-ons`);
  await shot("24-billing-addons");
  check((await page.inputValue("input[name=sites]")) === "0", "Extra sites start at the number already paid for (0), so nobody is charged by accident");
  check((await page.locator("text=Extra active sites").count()) === 1 && (await page.locator("text=includes 10 active sites").count()) === 1 && (await page.locator("text=Buy 50 requests").count()) === 0, "Billing offers extra sites, and no AI request packs");
  // 10 sites included on Unlimited, then $5/month each
  sql(`insert into sites (owner_id, name, slug, industry, description) select '${userId}', 'Filler ' || g, 'filler-' || g, 'Test', 'Test' from generate_series(1, 9) g`);
  await page.goto(`${APP}/dashboard/new`);
  check((await page.locator("input[name=name]").count()) === 0 && (await page.locator("text=using all 10 active sites. Add more for $25 a month per 10 extra sites").count()) === 1, "Unlimited stops at 10 sites and offers $25/month blocks of 10");
  const subEvent = (type, quantity, status = "active") => ({
    id: "evt_x" + Math.random(), object: "event", type, api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: "sub_extra", object: "subscription", status, cancel_at_period_end: false, metadata: { user_id: userId, kind: "extra_sites" }, items: { data: [{ id: "si_1", quantity, current_period_end: 1 }] } } },
  });
  await webhook({
    id: "evt_sites", object: "event", type: "checkout.session.completed", api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: "cs_sites_1", object: "checkout.session", mode: "subscription", subscription: "sub_extra", client_reference_id: userId, metadata: { user_id: userId, kind: "extra_sites", quantity: "2" } } },
  });
  check(sql(`select extra_sites, extra_sites_subscription_id from profiles where id='${userId}'`) === "2|sub_extra", "Buying 2 blocks raises the limit to 30");
  await page.goto(`${APP}/dashboard/new`);
  await page.fill("input[name=name]", "Eleventh Site");
  await page.fill("input[name=industry]", "Cafe");
  await page.fill("textarea[name=description]", "A cafe.");
  await page.click("button:has-text('Create site')");
  await page.waitForURL(/\/dashboard\/sites\//);
  ok("Extra block lets the 11th site in");
  check(sql(`select count(*) from sites where owner_id='${userId}'`) === "11" && (await page.goto(`${APP}/dashboard/account#add-ons`), (await page.locator("text=using 11 of 30").count()) === 1), "Billing shows 11 of 30 sites with 2 blocks of 10");
  await webhook(subEvent("customer.subscription.updated", 3));
  check(sql(`select extra_sites from profiles where id='${userId}'`) === "3", "Changing the quantity in Stripe updates the extra blocks");
  await webhook(subEvent("customer.subscription.deleted", 3, "canceled"));
  check(sql(`select extra_sites, coalesce(extra_sites_subscription_id,'none') from profiles where id='${userId}'`) === "0|none", "Canceling extra sites removes them");
  check(sql(`select plan_status from profiles where id='${userId}'`) !== "canceled", "Canceling extra sites doesn't touch the main plan");
  sql(`delete from sites where name like 'Filler %' or name='Eleventh Site'`);
  // Plan switches re-price extra sites under the new plan's rules; ended plans stop extra-site billing.
  const keep = sql(`select plan, plan_status, coalesce(plan_expires_at::text,''), coalesce(stripe_subscription_id,'') from profiles where id='${userId}'`).split("|");
  const have = Number(sql(`select count(*) from sites where owner_id='${userId}' and billed_to is null`));
  sql(`insert into sites (owner_id, name, slug, industry, description) select '${userId}', 'Switch ' || g, 'switch-' || g, 'Test', 'Test' from generate_series(1, ${35 - have}) g`);
  sql(`update profiles set plan='professional', plan_status='active', plan_expires_at=now() + interval '30 days', stripe_subscription_id=null, extra_sites=2, extra_sites_subscription_id='sub_extra' where id='${userId}'`);
  await page.goto(`${APP}/checkout/unlimited`);
  const toUnlimited = (await page.locator("[data-switch]").textContent().catch(() => "")) ?? "";
  check(toUnlimited.includes("You have 35 active sites") && toUnlimited.includes("change to 3 blocks of 10 extra sites at $75 a month (now 2 extra sites at $10 a month)") && toUnlimited.includes("prorated"), "Switching to Unlimited shows the new extra-site amount (blocks of 10) before paying", toUnlimited);
  await shot("29b-plan-switch-extra-sites");
  const planPaid = (id, planId) => ({
    id: "evt_" + id, object: "event", type: "checkout.session.completed", api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: "cs_" + id, object: "checkout.session", mode: "payment", client_reference_id: userId, customer_email: null, customer_details: null, metadata: { user_id: userId, plan: planId } } },
  });
  await webhook(planPaid("switch_up", "unlimited"));
  check(sql(`select plan, extra_sites, extra_sites_subscription_id from profiles where id='${userId}'`) === "unlimited|3|sub_extra", "After switching to Unlimited, extra sites are re-priced to 3 blocks of 10 on the same subscription");
  await page.goto(`${APP}/checkout/professional`);
  const toPro = (await page.locator("[data-switch]").textContent().catch(() => "")) ?? "";
  check(toPro.includes("includes 96 active sites") && toPro.includes("removed and you stop paying"), "Switching to a plan that covers every site says the extra sites are removed", toPro);
  await webhook(planPaid("switch_down", "professional"));
  check(sql(`select plan, extra_sites, coalesce(extra_sites_subscription_id,'none') from profiles where id='${userId}'`) === "professional|0|none", "After switching down, extra sites nobody needs are canceled");
  // A one-time plan that has ended cancels its extra sites.
  sql(`update profiles set plan='advanced', plan_expires_at=now() - interval '1 hour', extra_sites=1, extra_sites_subscription_id='sub_extra' where id='${userId}'`);
  const ran = await cron("/api/cron/reminders");
  check(ran.extraSitesEnded >= 1 && sql(`select extra_sites, coalesce(extra_sites_subscription_id,'none') from profiles where id='${userId}'`) === "0|none", "When a one-time plan ends, its extra-sites billing is canceled", JSON.stringify(ran));
  // A monthly plan that is canceled (at the end of its period) cancels its extra sites too.
  sql(`update profiles set plan='standard', plan_expires_at=null, stripe_subscription_id='sub_main', extra_sites=1, extra_sites_subscription_id='sub_extra' where id='${userId}'`);
  await webhook({
    id: "evt_main_end", object: "event", type: "customer.subscription.deleted", api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null,
    data: { object: { id: "sub_main", object: "subscription", status: "canceled", cancel_at_period_end: false, metadata: { user_id: userId }, items: { data: [{ id: "si_main", quantity: 1, current_period_end: 1 }] } } },
  });
  check(sql(`select plan_status, extra_sites, coalesce(extra_sites_subscription_id,'none') from profiles where id='${userId}'`) === "canceled|0|none", "When a monthly plan is canceled, its extra-sites billing is canceled");
  // Stripe is down when a plan ends: keep the subscription on record and cancel it on a later run, never forget it.
  for (const [ended, set] of [["one-time", "plan='advanced', plan_status='active', plan_expires_at=now() - interval '1 hour'"], ["monthly", "plan='standard', plan_status='canceled', plan_expires_at=null"]]) {
    sql(`update profiles set ${set}, extra_sites=1, extra_sites_subscription_id='sub_outage' where id='${userId}'`);
    const failed = await cron("/api/cron/reminders");
    check(failed.extraSitesEnded === 0 && sql(`select extra_sites, extra_sites_subscription_id from profiles where id='${userId}'`) === "1|sub_outage", `Stripe outage when a ${ended} plan ends: the extra-sites charge stays on record`, JSON.stringify(failed));
    sql(`update profiles set extra_sites_subscription_id='sub_back' where id='${userId}'`);
    await cron("/api/cron/reminders");
    check(sql(`select extra_sites, coalesce(extra_sites_subscription_id,'none') from profiles where id='${userId}'`) === "0|none", `Next hourly run cancels it (${ended} plan)`);
  }
  sql(`delete from sites where name like 'Switch %'`);
  sql(`update profiles set plan='${keep[0]}', plan_status='${keep[1]}', plan_expires_at=${keep[2] ? `'${keep[2]}'` : "null"}, stripe_subscription_id=${keep[3] ? `'${keep[3]}'` : "null"}, extra_sites=0, extra_sites_subscription_id=null where id='${userId}'`);
  await page.goto(`${APP}/pricing`);
  check((await page.locator("text=10 active sites included, then $25 a month for each 10 more").count()) === 1 && (await page.locator("text=then $5 a month per extra site").count()) === 3, "Pricing shows $5 per extra site on Standard to Professional, and $25 per 10 on Unlimited");
  check((await page.locator("text=requests (fair use)").count()) >= 5 && (await page.locator("text=$15").count()) === 0 && (await page.locator("text=/\\d+ requests a month/").count()) === 0, "Pricing shows unlimited AI requests (fair use) on every plan, with no packs or monthly caps");
  await page.goto(`${APP}/terms`);
  check((await page.locator("text=/blocks of 10 at \\$25 per month per block/").count()) === 1 && (await page.locator("text=unlimited AI agent requests under fair use").count()) >= 1, "Terms state the extra-site and fair-use rules");
  await page.goto(`${APP}/dashboard/admin`);
  await shot("25-admin-ai-costs");
  check((await page.locator("td:has-text('owner@webster.test')").count()) === 1 && (await page.locator("text=Free previews (no account)").count()) === 1, "Staff AI cost view lists each account's cost and margin");
  check((await page.locator("tr:has-text('owner@webster.test') [data-flag]:has-text('Bursts slowed')").count()) === 1 && (await page.locator("[data-fair-use]:has-text('1 account needs a fair-use look')").count()) === 1, "Staff view flags accounts for fair use (bursts, or AI cost above what they pay)");

  // 8e. Brand kit, visits, leads inbox, review requests
  sql(`update profiles set company_name='Bright Agency' where id='${userId}'`);
  await page.goto(`${APP}/dashboard/sites/${siteId}#brand-kit`);
  await page.fill("input[name=colors]", "Deep green #0F5132 and cream #FFF8E7");
  await page.fill("input[name=tone]", "Warm and a little playful");
  await page.fill("textarea[name=offers]", "Free cookie with every cake order");
  await page.fill("input[name=google_review_url]", "https://g.page/r/rosas-bakery/review");
  await page.fill("input[name=phone]", "call me");
  await page.click("button:has-text('Save brand kit')");
  await page.waitForURL(/error=.*phone/);
  ok("A phone number that can't be called is refused");
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  await page.goto(`${APP}/dashboard/sites/${siteId}#brand-kit`);
  await page.click("role=tab[name='Business and brand']");
  await page.fill("input[name=colors]", "Deep green #0F5132 and cream #FFF8E7");
  await page.fill("input[name=tone]", "Warm and a little playful");
  await page.fill("textarea[name=offers]", "Free cookie with every cake order");
  await page.fill("input[name=google_review_url]", "https://g.page/r/rosas-bakery/review");
  await page.fill("input[name=phone]", "(512) 555-0142");
  await page.fill("textarea[name=auto_reply]", "Thanks for your pre-order! Rosa will confirm your pickup time today.");
  await page.click("button:has-text('Save brand kit')");
  await page.waitForURL(/saved=brand/);
  const brandStart = mockLog().length;
  await page.click("role=tab[name=/Edit site/]");
  await page.fill("textarea[name=notes]", "Mention the free cookie");
  await page.click("button:has-text('Update my site')");
  await page.waitForTimeout(3000);
  check(/BRAND .*Deep green #0F5132/.test(mockLog().slice(brandStart)), "Brand kit is fed to the agent on every build");
  // A normal browser; visits from headless browsers are skipped as likely bots.
  const shopper = await browser.newContext({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" });
  const sp = await shopper.newPage();
  await sp.goto(`${APP}/s/${slug}`);
  await sp.waitForTimeout(1500);
  check(Number(sql(`select coalesce(sum(count),0) from site_visits where site_id='${siteId}'`)) >= 1, "Visits to a published site are counted");
  check((await sp.locator(".wbc a[href='tel:5125550142']:visible").count()) === 1 && (await sp.locator(".wbc a[href='https://g.page/r/rosas-bakery/review'][target=_blank]:visible").count()) === 1, "Customer site has a tap-to-call number and a Leave a review button");
  check(!(await sp.locator("body").innerText()).includes("[Your phone number]") && (await sp.locator("body").innerText()).includes("(512) 555-0142"), "The saved phone number fills the agent's blank");
  await sp.setViewportSize({ width: 390, height: 844 });
  check(await sp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Phone and review buttons fit a phone screen");
  await sp.locator(".wbc").scrollIntoViewIfNeeded();
  await sp.screenshot({ path: `${SHOTS}/26-phone-and-review.png` });
  await sp.setViewportSize({ width: 1280, height: 720 });
  await sp.fill("form[data-lead] input[name=name]", "Maya Lopez");
  await sp.fill("form[data-lead] input[name=email]", "maya@example.com");
  await sp.fill("form[data-lead] input[name=pickup_day]", "Saturday");
  await sp.fill("form[data-lead] textarea[name=message]", "Two sourdough loaves");
  await sp.click("form[data-lead] button[type=submit]");
  await sp.locator("text=Thank you! We got your message").waitFor({ timeout: 10000 }).catch(() => {});
  await sp.screenshot({ path: `${SHOTS}/26-site-form-sent.png` });
  check((await sp.locator("text=Thank you! We got your message").count()) === 1, "Site form sends and thanks the visitor");
  check(sql(`select kind, name, fields->>'pickup_day' from leads where site_id='${siteId}'`) === "order|Maya Lopez|Saturday", "Form lands in the leads inbox with every field");
  const leadLog = mockLog();
  check(/EMAIL to=owner@webster\.test .*New order from your website: Maya Lopez/.test(leadLog), "Owner is emailed about the new lead");
  check(/EMAIL to=maya@example\.com from="\\"Rosa's Bakery\\".*Rosa will confirm your pickup time today/.test(leadLog), "Visitor gets an instant reply in the business's name (brand-kit text)");
  const spam = new FormData();
  spam.append("name", "Bot"); spam.append("email", "bot@spam.test"); spam.append("company_website", "http://spam");
  await fetch(`${APP}/api/leads/${siteId}`, { method: "POST", body: spam });
  check(sql(`select count(*) from leads where site_id='${siteId}'`) === "1", "Spam bots are ignored (hidden field)");
  await shopper.close();
  await page.goto(`${APP}/dashboard/leads`);
  await shot("27-leads-inbox");
  check((await page.locator("[data-lead-row]:has-text('Maya Lopez')").count()) === 1 && (await page.locator("text=Instant reply sent").count()) === 1, "Leads inbox shows the lead and the instant reply");
  await page.click("button:has-text('Ask for a Google review')");
  await page.waitForURL(/saved=review-sent/);
  check(/EMAIL to=maya@example\.com .*How did we do\? .*g\.page\/r\/rosas-bakery\/review/.test(mockLog()), "Review request emails the Google review link");
  await page.click("button:has-text('Mark done')");
  await page.waitForURL(/saved=lead-updated/);
  check(sql(`select status from leads where site_id='${siteId}'`) === "done", "Leads can be marked done");

  // 8f. Monthly results report, approve the next refresh, growth dashboard
  sql(`insert into site_visits (site_id, day, path, count) values ('${siteId}', (date_trunc('month', now()) - interval '10 days')::date, '/#menu', 140), ('${siteId}', (date_trunc('month', now()) - interval '10 days')::date, '/', 60), ('${siteId}', (date_trunc('month', now()) - interval '40 days')::date, '/', 150)`);
  sql(`insert into leads (site_id, kind, name, email, created_at) values ('${siteId}', 'booking', 'Ana', 'ana@example.com', date_trunc('month', now()) - interval '5 days'), ('${siteId}', 'contact', 'Ben', 'ben@example.com', date_trunc('month', now()) - interval '6 days')`);
  sql(`update site_versions set created_at = date_trunc('month', now()) - interval '3 days' where site_id='${siteId}' and reason='refresh'`);
  sql(`update sites set created_at = now() - interval '45 days' where id='${siteId}'`);
  const reportStart = mockLog().length;
  const rep = await cron("/api/cron/monthly-reports");
  check(rep.reports?.length === 1 && rep.reports[0].ok, "Monthly report job ran", JSON.stringify(rep).slice(0, 200));
  const repRow = sql(`select visits, visits_before, leads, bookings, top_page, array_length(changes,1) > 0, length(suggestion) > 20 from site_reports where site_id='${siteId}'`);
  check(repRow === "200|150|1|1|/#menu|t|t", "Report has visits vs last month, leads, bookings, top page, changes and a suggestion", repRow);
  const repLog = mockLog().slice(reportStart);
  check(/ADVICE kind=report effort=low/.test(repLog) && sql(`select count(*) from ai_usage where kind='report'`) === "1", "Suggestion is written at low effort and its cost logged");
  check(/EMAIL to=owner@webster\.test from="\\"Bright Agency\\".*subject="Rosa's Bakery: your results for/.test(repLog) && repLog.includes("Bright Agency · Monthly results") && repLog.includes("Approve next month"), "Report email is white-labeled with the agency's name and has the approve button");
  check(sql(`select length(weekly_tip) > 20 from profiles where id='${userId}'`) === "t", "Weekly 'do this next' tip is written");
  const rep2 = await cron("/api/cron/monthly-reports");
  check(rep2.reports?.length === 0, "Each site gets one report a month (job is safe to rerun)");
  await page.goto(`${APP}/dashboard/sites/${siteId}#results`);
  await page.locator("[data-report]").scrollIntoViewIfNeeded();
  await shot("28-site-report");
  check((await page.locator("[data-report]:has-text('One thing to do next')").count()) === 1 && (await page.locator("[data-report]:has-text('up 33%')").count()) === 1, "Report shows in the app on the site page");
  check((await page.locator("[data-report]:has-text('1 lead, 1 booking or sale')").count()) === 1, "Report counts read naturally (1 lead, 1 booking or sale)");
  check(sql(`select note from site_versions where site_id='${siteId}' and note like 'You asked: Mention the free cookie%'`) !== "", "Change history records what the owner asked for");
  await page.fill("#next-refresh textarea[name=wishes]", "Feature the spring menu");
  await page.click("button:has-text('Approve next refresh')");
  await page.waitForURL(/saved=next-refresh/);
  check(sql(`select refresh_notes, refresh_approved_at is not null from sites where id='${siteId}'`) === "Feature the spring menu|t", "Owner approves next month's refresh with wishes");
  sql(`update sites set last_refreshed_at = now() - interval '40 days' where id='${siteId}'`);
  await cron("/api/cron/monthly-refresh");
  check(sql(`select refresh_notes = '' and pending_html like '%changes:%' from sites where id='${siteId}'`) === "t", "Approved wishes go into the refresh, then clear");
  await page.goto(`${APP}/dashboard/sites/${siteId}`);
  check((await page.locator("#refresh li:has-text('Bigger pre-order button')").count()) === 1, "Refresh review lists what the agent changed");
  await page.click("button:has-text('Publish refresh')");
  await page.waitForURL(/saved=published/);
  check(sql(`select html not like '%changes:%' from sites where id='${siteId}'`) === "t" && sql(`select note from site_versions where site_id='${siteId}' order by created_at desc limit 1`).includes("Bigger pre-order button"), "Published site hides the change notes; history keeps them");
  await page.goto(`${APP}/dashboard/growth`);
  await shot("29-growth");
  check((await page.locator("[data-tip]:has-text('Pre-order for the weekend')").count()) === 1 && (await page.locator("td:has-text(\"Rosa's Bakery\")").count()) === 1, "Growth dashboard shows totals, each site and this week's tip");

  // 8g. Previews that win customers: claim, before/after, agency branding, opens
  const ptoken = previewUrl.split("/preview/")[1];
  sql(`insert into previews (token, source_url, business_name, summary, html, source_html, status, created_by) select 'agencytest' || md5(random()::text), source_url, business_name, summary, html, source_html, status, '${userId}' from previews where token='${ptoken}'`);
  const agencyToken = sql(`select token from previews where created_by='${userId}' order by created_at desc limit 1`);
  const prospect = await browser.newContext();
  const pv = await prospect.newPage();
  await pv.goto(`${APP}/preview/${agencyToken}`);
  check((await pv.locator("text=A website preview from Bright Agency").count()) === 1 && (await pv.locator("text=Webster AI").count()) === 0, "Previews show the agency's name on Unlimited");
  await pv.click("text=Side by side");
  await pv.waitForURL(/view=side/);
  await pv.waitForTimeout(2000);
  await pv.screenshot({ path: `${SHOTS}/30-preview-before-after.png` });
  check((await pv.locator("iframe").count()) === 2 && (await pv.locator("text=Before: their current site").count()) === 1, "Before/after view shows the old and new site side by side");
  await pv.click("button:has-text('Claim this site') >> nth=0");
  await pv.waitForURL(/\/login\?mode=signup/);
  ok("Claim this site leads a new visitor to sign up");
  await prospect.close();
  check(sql(`select open_count >= 1 and first_opened_at is not null from previews where token='${agencyToken}'`) === "t", "Preview opens are recorded");
  await page.goto(`${APP}/dashboard/clients`);
  check((await page.locator("text=/Opened \\d+×/").count()) >= 1, "Agency sees when a preview was opened");
  sql(`update profiles set plan='${planBefore2}', company_name='', fair_use_slowed_at=null, agent_tasks_used=0 where id='${userId}'`);
  sql(`delete from previews where token='${agencyToken}'`);
  await page.goto(`${APP}/dashboard/sites/${siteId}`);

  // 9. Custom domain (no Vercel keys yet)
  await page.click("role=tab[name='Settings']");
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
  await page.goto(`${APP}/dashboard/new`);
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
  await page.goto(`${APP}/dashboard/sites/${tonySite}#settings`);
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
  await cp.goto(`${APP}/dashboard/sites/${siteId}#settings`);
  await cp.click("button:text-is('Remove')");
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
  // The menu shows first, and the agent's own name loads into it a moment later.
  await page.waitForSelector("#agent-skills a:has-text('Sparky')", { timeout: 10_000 }).catch(() => {});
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

  // 15. Launch features: pages, photos, store, bookings, quarterly redesign, legal pages, health check
  sql("update profiles set plan='professional', plan_status='active', plan_expires_at=now()+interval '300 days' where email='owner@webster.test'");
  // The owner handed their earlier sites to clients, so start a fresh one built from the same design.
  sql("insert into sites (owner_id, name, slug, industry, description, html, status) select (select id from profiles where email='owner@webster.test'), 'Rosa''s Cakes', 'rosas-cakes', industry, description, html, 'live' from sites where name='Rosa''s Bakery'");
  const [lfId, lfSlug] = sql("select id, slug from sites where slug='rosas-cakes'").split("|");
  check(!!lfId, "Found a live site for the launch-feature checks", lfSlug);
  check((await page.locator("aside >> text=Online store").count()) > 0 && (await page.locator("aside >> text=Bookings").count()) > 0, "Sidebar has Online store and Bookings");

  // Pages
  await page.goto(`${APP}/dashboard/sites/${lfId}#pages`);
  await page.check("#pages input[value=about]");
  await page.check("#pages input[value=contact]");
  await page.click("#pages button:has-text('Save pages')");
  await page.waitForURL(/saved=pages/);
  check(sql(`select array_to_string(pages, ',') from sites where id='${lfId}'`) === "about,contact", "Owner picks extra pages for a site");

  // Photos and logo, uploaded straight to storage
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator("#photos input[type=file]").nth(1).setInputFiles({ name: "shop-front.png", mimeType: "image/png", buffer: png });
  await page.locator("[data-photo-row]").first().waitFor({ timeout: 20000 }).catch(() => {});
  check(sql(`select count(*) from site_media where site_id='${lfId}' and kind='photo'`) === "1", "Owner uploads a photo");
  await page.fill("[data-photo-row] input[name=label]", "Our shop front on Main Street");
  await page.click("[data-photo-row] button:has-text('Save')");
  await page.waitForURL(/saved=photo/);
  check(sql(`select label from site_media where site_id='${lfId}' and kind='photo'`) === "Our shop front on Main Street", "Owner says what a photo shows");
  await page.locator("#photos input[type=file]").first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await page.locator("#photos img[alt='Your logo']").waitFor({ timeout: 20000 }).catch(() => {});
  check(/site-media/.test(sql(`select brand_kit->>'logo_url' from sites where id='${lfId}'`)), "Uploaded logo goes into the brand kit");
  const photoUrl = sql(`select url from site_media where site_id='${lfId}' and kind='photo'`);
  check((await fetch(photoUrl)).status === 200, "Uploaded photo is reachable at its public address");
  await shot("40-pages-photos");

  // Update builds the extra pages in the same design, using the photos
  await page.click("role=tab[name='Business and brand']");
  await page.fill("#details textarea[name=description]", "Custom cakes in Austin. Open daily, 8am to 5pm.");
  await page.click("button:text-is('Save details')");
  await page.waitForURL(/saved=details/);
  check(sql(`select description from sites where id='${lfId}'`).includes("8am to 5pm"), "Owner can change the business details the agent works from");
  await page.click("role=tab[name=/Edit site/]");
  await page.fill("textarea[name=notes]", "Add the new pages");
  await page.click("button:has-text('Update my site')");
  await page.waitForURL(new RegExp(`/dashboard/sites/${lfId}`), { timeout: 60000 });
  await page.waitForLoadState("networkidle");
  const bundle = sql(`select html from sites where id='${lfId}'`);
  check(bundle.includes("<!-- webster:page /about -->") && bundle.includes("<!-- webster:page /contact -->"), "Update builds About and Contact pages");
  check(/PAGE \/about (update|build)/.test(mockLog()) && /PHOTOS .*shop front/i.test(mockLog()), "Agent builds each page and gets the owner's photos");
  await page.click("#preview >> text=About");
  await page.waitForURL(/page=%2Fabout/);
  check((await page.frameLocator("iframe[title='Site preview']").locator("[data-page-title]").textContent()).includes("About"), "Preview tabs show each page");
  await shot("41-page-tabs");
  const home = await (await fetch(`${APP}/s/${lfSlug}`)).text();
  const about = await fetch(`${APP}/s/${lfSlug}/about`);
  check(home.includes(`href="/s/${lfSlug}/about"`), "Live home page links to the other pages");
  check(about.status === 200 && (await about.text()).includes("About page"), "Live site serves the About page");
  check((await fetch(`${APP}/s/${lfSlug}/no-such-page`)).status === 404, "Unknown pages show a not-found page");

  // Online store with Stripe payouts
  await page.goto(`${APP}/dashboard/store?site=${lfId}`);
  check((await page.locator("text=Set up payouts").count()) === 1, "Store page asks the owner to set up payouts first");
  const setup = await page.request.post(`${APP}/api/store/connect`, { form: { action: "setup" }, maxRedirects: 0 });
  const connectId = sql("select stripe_connect_id from profiles where email='owner@webster.test'");
  check(setup.status() === 303 && /^acct_/.test(connectId), "Set up payouts creates a Stripe account and opens Stripe's setup", setup.headers().location);
  await webhook({ id: "evt_acct", type: "account.updated", data: { object: { id: connectId, object: "account", charges_enabled: true, details_submitted: true } } });
  check(sql("select stripe_connect_ready from profiles where email='owner@webster.test'") === "t", "Stripe tells Webster when payouts are ready");
  await page.goto(`${APP}/dashboard/store?site=${lfId}`);
  await page.fill("#products form:last-of-type input[name=name]", "Sourdough loaf");
  await page.fill("#products form:last-of-type input[name=price]", "8.50");
  await page.selectOption("#products form:last-of-type select[name=image_url]", photoUrl);
  await page.click("button:has-text('Add product')");
  await page.waitForURL(/saved=product/);
  check(sql(`select name||'/'||price_cents from products where site_id='${lfId}'`) === "Sourdough loaf/850", "Owner adds a product with a price and photo");
  await page.click("button:has-text('Turn the store on')");
  await page.waitForURL(/saved=store-on/);
  await shot("42-store");

  // Bookings
  await page.goto(`${APP}/dashboard/bookings?site=${lfId}`);
  await page.fill("input[name=service_name] >> nth=0", "Cake tasting");
  await page.check("input[name=open_sat]");
  await page.check("input[name=open_sun]");
  await page.click("button:has-text('Save services and hours')");
  await page.waitForURL(/saved=booking-settings/);
  check(sql(`select booking_settings->'services'->0->>'name' from sites where id='${lfId}'`) === "Cake tasting", "Owner sets services and opening hours");
  await page.click("button:has-text('Turn bookings on')");
  await page.waitForURL(/saved=bookings-on/);
  await shot("43-bookings");

  // The next update adds Shop and Book pages
  await page.goto(`${APP}/dashboard/sites/${lfId}`);
  await page.fill("textarea[name=notes]", "Add the shop and booking pages");
  await page.click("button:has-text('Update my site')");
  await page.waitForURL(new RegExp(`/dashboard/sites/${lfId}`), { timeout: 60000 });
  await page.waitForLoadState("networkidle");
  const bundle2 = sql(`select html from sites where id='${lfId}'`);
  check(bundle2.includes("<!-- webster:page /shop -->") && bundle2.includes("data-webster-store") && bundle2.includes("data-webster-booking"), "Turning on the store and bookings adds Shop and Book pages");
  const shopPage = await (await fetch(`${APP}/s/${lfSlug}/shop`)).text();
  check(shopPage.includes(".wbs-grid") && shopPage.includes(`"s":"${lfId}"`) && shopPage.includes(`"/api/store/"`), "Shop page loads the live product list");

  const products = await (await fetch(`${APP}/api/store/${lfId}`)).json();
  check(products.products?.length === 1 && products.products[0].price === 850, "Store lists the product with its price", JSON.stringify(products).slice(0, 160));
  const buy = await fetch(`${APP}/api/store/${lfId}`, { method: "POST", body: new URLSearchParams({ product: products.products[0].id, quantity: "2" }) });
  const buyJson = await buy.json();
  check(buy.status === 200 && !!buyJson.url, "Buy now opens a Stripe checkout", JSON.stringify(buyJson).slice(0, 160));
  await webhook({ id: "evt_order", type: "checkout.session.completed", account: connectId, data: { object: { id: "cs_store_1", object: "checkout.session", mode: "payment", amount_total: 1700, currency: "usd", customer_details: { email: "buyer@example.com", name: "Bea Buyer" }, metadata: { kind: "store_order", site_id: lfId, product_id: products.products[0].id, quantity: "2" } } } });
  await webhook({ id: "evt_order_again", type: "checkout.session.completed", account: connectId, data: { object: { id: "cs_store_1", object: "checkout.session", mode: "payment", amount_total: 1700, currency: "usd", customer_details: { email: "buyer@example.com", name: "Bea Buyer" }, metadata: { kind: "store_order", site_id: lfId, product_id: products.products[0].id, quantity: "2" } } } });
  check(mockLog().includes(`STRIPE /v1/checkout/sessions account=${connectId}`) && !mockLog().includes("transfer_data"), "Shoppers pay on the business's own Stripe account, so its card fees aren't Webster's");
  await webhook({ id: "evt_order_fake", type: "checkout.session.completed", account: "acct_somebody_else", data: { object: { id: "cs_store_fake", object: "checkout.session", mode: "payment", amount_total: 1700, currency: "usd", metadata: { kind: "store_order", site_id: lfId, quantity: "1" } } } });
  check(sql(`select count(*) from orders where site_id='${lfId}'`) === "1" && sql(`select count(*) from leads where site_id='${lfId}' and kind='order'`) === "1", "Paid order is saved once and lands in Leads");
  check(/to=buyer@example.com/.test(mockLog()), "Buyer gets a receipt email from the business");
  await page.goto(`${APP}/dashboard/store?site=${lfId}`);
  await page.click("[data-order-row] button:has-text('Mark picked up')");
  await page.waitForURL(/saved=order/);
  check(sql(`select status from orders where site_id='${lfId}'`) === "fulfilled", "Owner marks an order as sent");

  const info = await (await fetch(`${APP}/api/bookings/${lfId}`)).json();
  check(info.services?.[0]?.name === "Cake tasting", "Booking page lists the services");
  let slot = null;
  let day = info.firstDate;
  for (let i = 0; i < 7 && !slot; i++) {
    const r = await (await fetch(`${APP}/api/bookings/${lfId}?service=0&date=${day}`)).json();
    slot = r.slots?.[0]?.start ?? null;
    const d = new Date(day + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    day = d.toISOString().slice(0, 10);
  }
  check(!!slot, "Customers see free times inside the opening hours");
  const book = (email) => fetch(`${APP}/api/bookings/${lfId}`, { method: "POST", body: new URLSearchParams({ service: "0", start: slot, name: "Cara Customer", email }) });
  const b1 = await book("cara@example.com");
  const b2 = await book("dan@example.com");
  check(b1.status === 200 && b2.status === 409, "A time can only be booked once", `${b1.status}/${b2.status}`);
  check(sql(`select count(*) from leads where site_id='${lfId}' and kind='booking'`) === "1" && /to=cara@example.com/.test(mockLog()), "Booking lands in Leads and the customer gets a confirmation email");
  await page.goto(`${APP}/dashboard/bookings?site=${lfId}`);
  check((await page.locator("[data-booking-row]").count()) === 1, "Owner sees upcoming bookings");
  await page.click("[data-booking-row] summary:has-text('Cancel')");
  await page.click("[data-booking-row] button:has-text('Cancel booking')");
  await page.waitForURL(/saved=booking-canceled/);
  check(sql(`select status from bookings where site_id='${lfId}'`) === "canceled", "Owner cancels a booking and the customer is told");

  // Ask from the home screen, and find anything with Ctrl+K
  await page.goto(`${APP}/dashboard`);
  await page.waitForLoadState("networkidle");
  const homeStart = mockLog().length;
  await page.fill("[data-home-ask] textarea[name=notes]", "Add a banner for our winter sale");
  // The page can't be read while a form is being sent, so it notes down for itself what it shows meanwhile
  await page.evaluate(() => {
    localStorage.removeItem("e2e-working");
    setInterval(() => {
      const el = document.querySelector("[data-agent-working]");
      if (el) localStorage.setItem("e2e-working", el.textContent);
    }, 50);
  });
  await page.route("**/api/sites/**", async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await page.click("[data-home-ask] button:has-text('Update')", { noWaitAfter: true });
  await page.waitForURL(new RegExp(`/dashboard/sites/${lfId}\\?saved=updated`), { timeout: 60000 });
  check(mockLog().slice(homeStart).includes("SMALL-UPDATE Rosa's Cakes"), "A website change can be asked for from the home screen");
  await page.unroute("**/api/sites/**");
  check(((await page.evaluate(() => localStorage.getItem("e2e-working"))) ?? "").includes("is updating Rosa's Cakes"), "While the agent works, the page says so");
  await page.goto(`${APP}/dashboard`);
  await page.waitForLoadState("networkidle");
  await page.click("button:text-is('Write something')");
  await page.fill("[data-home-ask] textarea[name=request]", "Two Instagram posts about our cakes");
  await page.keyboard.press("Control+Enter");
  await page.waitForURL(/\/dashboard\/agents\/[0-9a-f-]{36}/, { timeout: 60000 });
  ok("Writing can be asked for from the home screen, and Ctrl+Enter sends");
  await page.waitForSelector("button:has-text('Find anything')");
  await page.waitForTimeout(500);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("refund");
  check((await page.locator("[role=option]").first().textContent()).includes("Billing"), "Quick find knows what people call things");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/dashboard\/account/);
  await page.waitForSelector("button:has-text('Find anything')");
  await page.waitForTimeout(500);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("close early on friday");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/dashboard\?ask=/);
  await page.waitForSelector("[data-home-ask] textarea[name=notes]");
  check((await page.inputValue("[data-home-ask] textarea[name=notes]")) === "close early on friday", "Anything else typed in quick find goes to the agent");

  // Edit words, links and pictures by clicking them: no AI
  await page.goto(`${APP}/dashboard/sites/${lfId}#fix-words`);
  await page.waitForLoadState("networkidle");
  await page.waitForSelector("[data-edit-panel]");
  const preview = page.frameLocator("iframe[title='Site preview']");
  const aiCalls = () => mockLog().split("\n").filter((l) => /AGENT|UPDATE|BUILD|CUSTOMIZE/.test(l)).length;
  const callsBefore = aiCalls();
  // Clicks inside the scaled preview need real screen coordinates
  const tap = async (sel) => {
    const el = preview.locator(sel).first();
    await el.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(200);
    const spot = await el.evaluate((n) => { const r = n.getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 60), y: r.y + r.height / 2 }; });
    const frame = await page.locator("iframe[title='Site preview']").evaluate((n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / n.offsetWidth }; });
    await page.mouse.click(frame.x + spot.x * frame.k, frame.y + spot.y * frame.k);
    await page.waitForSelector("[data-word-editor]");
  };
  await tap("h1");
  await page.fill("[data-word-editor] textarea", 'Cakes & "bakes" <worth> the trip');
  check((await preview.locator("h1").innerText()) === 'Cakes & "bakes" <worth> the trip', "Edited words show on the preview while typing");
  await tap(".cta a");
  await page.fill("[data-word-editor] input[list]", "+1 (555) 010-2000");
  await shot("46-edit-words");
  await page.click("button:has-text('Save and publish')");
  await page.waitForURL(/saved=words/);
  const edited = await (await fetch(`${APP}/s/${lfSlug}`)).text();
  check(edited.includes("Cakes &amp; \"bakes\" &lt;worth&gt; the trip</h1>") && edited.includes('href="tel:+15550102000"') && !edited.includes("data-webster-el"), "Edited words and links are live, with nothing extra in the page");
  check(aiCalls() === callsBefore, "Editing words doesn't use the AI");
  check(sql(`select note from site_versions where site_id='${lfId}' order by created_at desc limit 1`).includes("You changed “"), "Word edits are in the site's history");
  // An edit made on an old copy of the page is refused
  await page.goto(`${APP}/dashboard/sites/${lfId}#fix-words`);
  await page.waitForSelector("[data-edit-panel]");
  await page.waitForTimeout(500);
  await tap("h1");
  await page.fill("[data-word-editor] textarea", "Stale words");
  sql(`update sites set html=replace(html, 'the trip</h1>', 'a trip</h1>') where id='${lfId}'`);
  await page.click("button:has-text('Save and publish')");
  await page.waitForSelector("text=The site changed while you were editing");
  check(!sql(`select html from sites where id='${lfId}'`).includes("Stale words"), "An edit to an outdated copy of the page is refused");

  // See a change first, then publish it
  const liveBefore = sql(`select md5(html) from sites where id='${lfId}'`);
  await page.goto(`${APP}/dashboard/sites/${lfId}`);
  await page.waitForLoadState("networkidle");
  await page.fill("textarea[name=notes]", "Make the buttons bigger");
  await page.check("#agent-form input[name=review]");
  await page.click("button:has-text('Update my site')");
  await page.waitForURL(/saved=draft/, { timeout: 60000 });
  check((await page.locator("[data-draft]").count()) === 1 && sql(`select md5(html) from sites where id='${lfId}'`) === liveBefore, "A change can wait as a draft while the live site stays the same");
  await shot("47-draft");
  await page.click("[data-draft] button:has-text('Publish')");
  await page.waitForURL(/saved=draft-published/);
  check(sql(`select md5(html) from sites where id='${lfId}'`) !== liveBefore && sql(`select pending_html is null from sites where id='${lfId}'`) === "t", "Publishing the draft puts it live");

  // Google and sharing, sitemap, checkup, offline, old versions
  await page.goto(`${APP}/dashboard/sites/${lfId}#google`);
  await page.waitForLoadState("networkidle");
  await page.fill("#google input[name=title]", "Rosa's Cakes | Custom cakes in Austin");
  await page.fill("#google textarea[name=description]", "Birthday & wedding cakes, baked to order.");
  await page.selectOption("#google select[name=image]", photoUrl);
  await shot("48-google");
  await page.click("#google button:has-text('Save')");
  await page.waitForURL(/saved=seo/);
  const tagged = await (await fetch(`${APP}/s/${lfSlug}`)).text();
  check(tagged.includes("<title>Rosa's Cakes | Custom cakes in Austin</title>") && tagged.includes('name="description" content="Birthday &amp; wedding cakes, baked to order."') && tagged.includes(`property="og:image" content="${photoUrl}"`) && tagged.match(/<title/g).length === 1, "Google title, description and sharing picture are on the live site");
  sql(`update sites set custom_domain='rosas-cakes.test' where id='${lfId}'`);
  const map = await (await fetch(`${APP}/hosted/rosas-cakes.test/sitemap.xml`)).text();
  const robots = await (await fetch(`${APP}/hosted/rosas-cakes.test/robots.txt`)).text();
  check(map.includes("<loc>https://rosas-cakes.test/about</loc>") && robots.includes("Sitemap: https://rosas-cakes.test/sitemap.xml"), "Sites on their own domain have a sitemap for Google");
  sql(`update sites set custom_domain=null where id='${lfId}'`);
  await page.goto(`${APP}/dashboard/sites/${lfId}`);
  check(/Fill in what your agent couldn't know/.test((await page.locator("[data-checkup]").textContent()) ?? ""), "The checkup lists details still to fill in");
  sql(`update sites set status='building' where id='${lfId}'`);
  check((await fetch(`${APP}/s/${lfSlug}`)).status === 200, "The site stays up while the agent is updating it");
  sql(`update sites set status='live' where id='${lfId}'`);
  await page.goto(`${APP}/dashboard/sites/${lfId}#history`);
  const look = await page.request.get(APP + (await page.locator("a:text-is('Look')").first().getAttribute("href")));
  check(look.status() === 200 && (await look.text()).includes("</html>") && (await fetch(look.url())).status === 401, "Owner can look at an old version before restoring it, and nobody else can");
  await page.goto(`${APP}/dashboard/sites/${lfId}#offline`);
  await page.click("button:has-text('Take offline')");
  await page.waitForURL(/saved=offline/);
  check((await fetch(`${APP}/s/${lfSlug}?x=1`)).status === 404 && (await (await fetch(`${APP}/api/bookings/${lfId}`)).json()).services?.length !== 1, "A site taken offline is closed to visitors");
  await page.goto(`${APP}/dashboard/sites/${lfId}#offline`);
  await page.click("button:has-text('Put it back online')");
  await page.waitForURL(/saved=online/);
  check((await fetch(`${APP}/s/${lfSlug}?x=2`)).status === 200, "One click puts it back");

  // Quarterly redesign (Professional and Unlimited)
  sql(`update sites set last_redesigned_at=now()-interval '100 days' where id='${lfId}'`);
  await page.goto(`${APP}/dashboard/sites/${lfId}`);
  await page.click("button:has-text('Get my new design')");
  await page.waitForURL(/saved=redesign/, { timeout: 60000 });
  check((await page.locator("h2:has-text('Your new quarterly design is ready')").count()) === 1 && /REDESIGN/.test(mockLog()), "Owner gets the quarterly redesign to review");
  await shot("44-redesign");
  await page.click("button:has-text('Publish new design')");
  await page.waitForURL(/saved=redesign-published/);
  check(sql(`select reason from site_versions where site_id='${lfId}' order by created_at desc limit 1`) === "redesign", "Publishing the redesign saves it in history");
  sql("update profiles set plan='standard' where email='owner@webster.test'");
  await page.goto(`${APP}/dashboard/store?site=${lfId}`);
  check((await page.locator("text=come with Professional and Webster Unlimited").count()) === 1, "Store and bookings show a plan upgrade note on smaller plans");
  check((await (await fetch(`${APP}/api/store/${lfId}`)).json()).products.length === 0, "Store closes when the plan no longer includes it");
  sql("update profiles set plan='professional' where email='owner@webster.test'");

  // Legal pages, health check, staff cost per job
  await page.goto(`${APP}/privacy`);
  check((await page.locator("h2:has-text('The data we collect')").count()) === 1 && (await page.locator("[data-legal-draft]").count()) === 1, "Privacy policy is in the app");
  await page.goto(`${APP}/refunds`);
  check((await page.locator("h2:has-text('Refunds at a glance')").count()) === 1, "Refund policy is in the app");
  await page.goto(`${APP}/terms`);
  check((await page.locator("h2:has-text('Online store, bookings and redesigns')").count()) === 1, "Terms cover the store, bookings and redesigns");
  await shot("45-terms");
  const health = await fetch(`${APP}/api/health`);
  check(health.status === 200 && (await health.json()).ok === true, "Health check reports the app is up");
  await page.goto(`${APP}/dashboard/admin`);
  check((await page.locator("[data-cost-by-kind]").count()) === 1, "Staff page shows average AI cost per job");

  // 13b. Launch safety: who can write what, payments, and links from emails
  check((await page.locator("[data-launch-check] li[data-ok=false]:has-text('Policy pages')").count()) === 1 && (await page.locator("[data-launch-check] li:has-text('Stripe takes real payments'):has-text('Test key')").count()) === 1, "Staff page lists what's still missing before launch");
  await page.locator("[data-launch-check]").scrollIntoViewIfNeeded();
  await shot("46-launch-check");
  const settings = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
  const supa = settings.NEXT_PUBLIC_SUPABASE_URL;
  const anon = settings.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = (path, body, key = anon) => fetch(`${supa}/auth/v1/${path}`, { method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  const second = await auth("signup", { email: "second@webster.test", password: "correct-horse-9", data: { terms_accepted_at: new Date().toISOString(), terms_version: "2026-12" } });
  const secondId = second.user.id;
  const direct = (method, path, body) => fetch(`${supa}/rest/v1/${path}`, { method, headers: { apikey: anon, authorization: `Bearer ${second.access_token}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }).then((r) => r.status);
  sql(`insert into sites (owner_id, name, slug, industry, description) values ('${secondId}', 'Second Shop', 'second-shop', 'Test', 'Test')`);
  const wrote = [
    await direct("PATCH", `sites?slug=eq.second-shop`, { billed_to: userId, custom_domain: "stolen.example" }),
    await direct("POST", "sites", { owner_id: secondId, name: "Free", slug: "free-site", industry: "x", description: "x" }),
    await direct("DELETE", "sites?slug=eq.second-shop"),
    await direct("PATCH", `profiles?id=eq.${secondId}`, { plan: "unlimited" }),
    await direct("POST", "rpc/record_plan_purchase", { p_session: "x", p_user: secondId, p_plan: "unlimited", p_months: 12 }),
  ];
  check(wrote.every((c) => c >= 400) && sql(`select count(*), count(billed_to), count(custom_domain) from sites where owner_id='${secondId}'`) === "1|0|0" && sql(`select coalesce(plan,'none') from profiles where id='${secondId}'`) === "none", "A signed-in customer can't skip the plan, limit and billing checks by writing to the database", wrote.join(", "));
  const cronTries = await Promise.all(["monthly-refresh", "monthly-reports", "reminders"].flatMap((c) => [undefined, "Bearer undefined", "Bearer "].map((authorization) => fetch(`${APP}/api/cron/${c}`, { headers: authorization ? { authorization } : {} }).then((r) => r.status))));
  check(cronTries.every((c) => c === 401), "Only the scheduler can start the daily and hourly jobs");

  // Payments: money that hasn't arrived, other people's Stripe accounts, renewing early, repeats
  const secondPaid = (id, planId, extra = {}, type = "checkout.session.completed", account) => webhook({ id: "evt_" + id + Math.random(), object: "event", type, ...(account ? { account } : {}), data: { object: { id: "cs_" + id, object: "checkout.session", mode: "payment", metadata: { user_id: secondId, plan: planId }, ...extra } } });
  const secondPlan = () => sql(`select coalesce(plan,'none') || ' ' || coalesce(round(extract(epoch from plan_expires_at - now()) / 86400)::text, '-') from profiles where id='${secondId}'`);
  await secondPaid("later", "advanced", { payment_status: "unpaid" });
  const unpaid = secondPlan();
  await secondPaid("fake", "unlimited", { payment_status: "paid" }, "checkout.session.completed", connectId);
  check(unpaid === "none -" && secondPlan() === "none -", "No plan until the money arrives, and never from a customer's own Stripe account");
  await secondPaid("later", "advanced", { payment_status: "paid" }, "checkout.session.async_payment_succeeded");
  const first = Number(secondPlan().split(" ")[1]);
  await secondPaid("renew", "advanced", { payment_status: "paid" });
  await secondPaid("renew", "advanced", { payment_status: "paid" });
  const renewed = Number(secondPlan().split(" ")[1]);
  check(first >= 180 && first <= 185 && renewed >= first + 180 && renewed <= first + 185, "Renewing early adds the new months to the end, once", `${first} then ${renewed} days`);
  check((await secondPaid("nobody", "advanced", { payment_status: "paid", metadata: { user_id: "00000000-0000-0000-0000-000000000000", plan: "advanced" } })) === 500, "A payment that can't be saved is sent again by Stripe");

  const other = await browser.newContext();
  const op = await other.newPage();
  op.setDefaultTimeout(20000);
  await op.goto(`${APP}/auth/callback?code=not-a-real-code&next=/dashboard`);
  check(op.url().includes("/login") && (await op.locator("text=If you just confirmed your email").count()) === 1, "A confirmation link opened in another browser explains what to do");
  const link = await auth("admin/generate_link", { type: "recovery", email: "second@webster.test" }, settings.SUPABASE_SERVICE_ROLE_KEY);
  await op.goto(`${APP}/auth/callback?token_hash=${link.hashed_token}&type=recovery&next=/dashboard/password`);
  check(op.url().endsWith("/dashboard/password"), "A password reset link works on any device", op.url());
  await op.goto(`${APP}/checkout/advanced`);
  check(/added to the end/.test((await op.locator("[data-plan-change]").textContent()) ?? ""), "Checkout says that renewing early keeps the days you have");
  await op.goto(`${APP}/checkout/standard`);
  check((await op.locator("button:has-text('Continue to payment')").count()) === 1 && (await op.locator("text=/after my 3-day free trial/").count()) === 0, "The free trial is for new customers only");
  sql(`update profiles set plan='standard', plan_status='active', plan_expires_at=null, stripe_subscription_id='sub_second' where id='${secondId}'`);
  await op.goto(`${APP}/checkout/standard`);
  const again = await op.request.post(`${APP}/api/checkout`, { form: { plan: "standard", auto_renewal: "on", start_now: "on" }, maxRedirects: 0 });
  check((await op.locator("[data-already-paying]").count()) === 1 && /\/dashboard\/account\?error=/.test(again.headers().location ?? ""), "Nobody can buy the monthly plan twice", again.headers().location);
  sql(`update profiles set stripe_customer_id='cus_outage' where id='${secondId}'`);
  const down = await op.request.post(`${APP}/api/checkout`, { form: { plan: "advanced", start_now: "on" }, maxRedirects: 0 });
  check(/\/checkout\/advanced\?error=/.test(down.headers().location ?? ""), "If the payment page can't open, customers are told they weren't charged", down.headers().location);
  const guest = await fetch(`${APP}/api/checkout`, { method: "POST", redirect: "manual", body: new URLSearchParams({ plan: "standard", claim: "abcdefgh1234" }) });
  check(decodeURIComponent(guest.headers.get("location") ?? "").includes("next=/checkout/standard?claim=abcdefgh1234"), "Claiming a preview is remembered while signing up", guest.headers.get("location"));

  // Two updates at once, and a line of ended plans in front of a paying customer
  sql(`update sites set status='building', building_since=now() where id='${lfId}'`);
  const busy = await page.request.post(`${APP}/api/sites/${lfId}/build`, { form: { notes: "x" }, maxRedirects: 0 });
  check(/already%20working/.test(busy.headers().location ?? ""), "A second update waits until the first is done", busy.headers().location);
  sql(`update sites set building_since=now() - interval '20 minutes' where id='${lfId}'`);
  await cron("/api/cron/reminders");
  check(sql(`select status from sites where id='${lfId}'`) === "live", "An update that was cut off doesn't lock the site");
  sql(`update profiles set plan_status='canceled' where id='${secondId}'`);
  sql(`insert into sites (owner_id, name, slug, industry, description, status, html, last_refreshed_at) select '${secondId}', 'Ended ' || g, 'ended-' || g, 'Test', 'Test', 'live', '<html></html>', now() - interval '90 days' from generate_series(1, 30) g`);
  sql(`update sites set pending_html=null, last_refreshed_at=now() - interval '40 days' where id='${lfId}'`);
  await cron("/api/cron/monthly-refresh");
  check(sql(`select pending_html is not null from sites where id='${lfId}'`) === "t" && sql(`select count(*) from sites where slug like 'ended-%' and pending_html is not null`) === "0", "Sites with ended plans don't hold up paying customers' monthly refresh");
  sql(`update sites set pending_html=null where id='${lfId}'`);

  // Deleting an account stops billing and removes everything except the proof of consent
  sql(`update profiles set stripe_subscription_id='sub_outage' where id='${secondId}'`);
  const tryDelete = async () => {
    await op.goto(`${APP}/dashboard/settings`);
    await op.click("summary:has-text('Delete my account')");
    await op.fill("input[name=confirm]", "delete");
    await op.click("button:has-text('Delete my account for good')");
    await op.waitForURL(/error=|check=deleted/);
  };
  await tryDelete();
  check(op.url().includes("error=") && sql(`select count(*) from profiles where id='${secondId}'`) === "1", "An account isn't deleted while its billing can't be stopped");
  sql(`update profiles set stripe_subscription_id='sub_second' where id='${secondId}'`);
  await tryDelete();
  check(op.url().includes("check=deleted") && sql(`select (select count(*) from auth.users where id='${secondId}') + (select count(*) from sites where owner_id='${secondId}')`) === "0" && sql(`select count(*) > 0 and bool_and(email = 'second@webster.test') from consents where user_id='${secondId}'`) === "t", "Customers can delete their account and all their websites");
  await other.close();

  // 14. Mobile view of the home page
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  const pp = await phone.newPage();
  await pp.goto(APP);
  await pp.waitForTimeout(800);
  await pp.screenshot({ path: `${SHOTS}/10-home-phone.png` });
  const overflow = await pp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, "Home page fits a phone screen");
  const signedIn = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, storageState: await page.context().storageState() });
  const phonePage = await signedIn.newPage();
  const wide = [];
  for (const hash of ["", "#preview", "#content", "#brand", "#stats", "#history", "#google"]) {
    await phonePage.goto(`${APP}/dashboard/sites/${lfId}?tab=${hash.slice(1)}${hash}`);
    await phonePage.waitForLoadState("networkidle");
    if (await phonePage.evaluate(() => document.documentElement.scrollWidth > 391)) wide.push(hash || "edit");
  }
  await phonePage.click("button[aria-label='Open menu']");
  await phonePage.click("button:has-text('Find anything')");
  await phonePage.keyboard.type("bookings");
  await phonePage.keyboard.press("Enter");
  await phonePage.waitForURL(/\/dashboard\/bookings/);
  await phonePage.waitForSelector("button[aria-label='Open menu'][aria-expanded=false]:visible");
  const strip = await phonePage.locator("#sidebar:visible").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((x) => x.finished));
    return el.getBoundingClientRect().toJSON();
  });
  check(strip.left === 0 && strip.width > 40 && strip.width < 70, "On a phone, the menu opens in full, finds any page and shrinks back to the side strip");
  await phonePage.click("#sidebar:visible a:has-text('Leads')");
  await phonePage.waitForURL(/\/dashboard\/leads/);
  ok("On a phone, the sidebar stays on screen and its icons open pages in one tap");
  check(!wide.length, "Every part of the site screen fits a phone", wide.join(", "));
  const cut = [];
  for (const path of ["store", "customers", "growth", "domains", "account"]) {
    await phonePage.goto(`${APP}/dashboard/${path}`);
    // Values, forms and boxes that end past the edge of their card can't be read without sideways scrolling.
    const n = await phonePage.locator("main").evaluate((m) => [...m.querySelectorAll("td, form, li")].filter((el) => {
      const cardBox = el.closest(".rounded-2xl")?.getBoundingClientRect();
      return cardBox && el.getBoundingClientRect().right > cardBox.right - 8;
    }).length);
    if (n) cut.push(path);
  }
  check(!cut.length, "On a phone, orders, customers, growth, domains and billing show in full", cut.join(", "));
  // The phone keeps the computer's layout: tables with their columns, number boxes side by side, the whole week at once.
  const sameRow = (selector) => phonePage.locator(selector).evaluateAll((all) => all.length > 1 && new Set(all.map((el) => Math.round(el.getBoundingClientRect().top))).size === 1);
  const stacked = [];
  for (const [path, selectors] of [
    ["customers", ["main table tbody tr:first-child > td:visible", "main .grid > div"]],
    ["growth", ["main table thead th", "main .grid > div"]],
    ["domains", ["main table tbody tr:first-child > td"]],
    ["store", ["#orders thead th", "#products form[action]:not(details form) > .grid > label"]],
  ]) {
    await phonePage.goto(`${APP}/dashboard/${path}`);
    for (const s of selectors) if (!(await sameRow(s))) stacked.push(`${path}: ${s}`);
  }
  await phonePage.goto(`${APP}/dashboard/bookings`);
  const lastDay = await phonePage.locator("main .grid > .text-center").last().evaluate((el) => el.getBoundingClientRect().right);
  if (lastDay > 390) stacked.push("bookings calendar");
  check(!stacked.length, "On a phone, tables, number boxes and the calendar keep the computer's layout", stacked.join(", "));
  await phonePage.goto(`${APP}/pricing`);
  await phonePage.click("header summary[aria-label='Menu']");
  await phonePage.click("header details a:text-is('Help')");
  await phonePage.waitForURL(/\/help/);
  check(await phonePage.locator("header details[open]:visible").count() === 0, "On a phone, the public pages have a menu that opens and closes");
} catch (e) {
  bad("Unexpected error", String(e).slice(0, 500));
  await shot("error").catch(() => {});
} finally {
  await browser.close();
  fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
  if (results.some((r) => !r.ok)) process.exitCode = 1; // so CI shows red when any check fails
}
