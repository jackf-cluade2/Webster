// Tests the Webster app on the Home Screen: install files, install directions, and notifications
// for new bookings and orders, end to end. Run after e2e.mjs (it reuses that run's owner and Rosa's Cakes).
//
// Real phones get pushes through Apple's and Google's push services, which a test can't reach, so this
// run stands in a local push service. Everything else is real: the app signs the push with its VAPID key
// and encrypts it for the device; this script checks the signature, decrypts it with the device's key,
// and hands it to Webster's service worker in Chrome, which must show the notification.
//
// Needs a local certificate the app trusts (push services are https only):
//   openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -keyout /tmp/push-key.pem \
//     -out /tmp/push-cert.pem -days 30 -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1
//   NODE_EXTRA_CA_CERTS=/tmp/push-cert.pem npm start
// Usage: node scripts/test-run/app.mjs [screenshotDir]
import { chromium, devices } from "playwright-core";
import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../package.json", import.meta.url).pathname);
const Stripe = require("stripe");
const stripe = new Stripe("sk_test_123");

const APP = process.env.APP_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "test-results/app";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (cond, step, detail = "") => {
  results.push({ step, ok: !!cond, detail });
  console.log(cond ? "PASS" : "FAIL", step, detail);
};
const sql = (q) => execSync(`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -At -F '|' -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const env = Object.fromEntries(
  fs.readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);

// ---- The device's push keys (what a phone makes when notifications are turned on) ----
const device = crypto.createECDH("prime256v1");
device.generateKeys();
const authSecret = crypto.randomBytes(16);
const PUSH = "https://127.0.0.1:4443";
const endpoint = `${PUSH}/push/${crypto.randomUUID()}`;

// ---- Stand-in push service ----
const received = [];
const server = https.createServer({ key: fs.readFileSync("/tmp/push-key.pem"), cert: fs.readFileSync("/tmp/push-cert.pem") }, (req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    if (req.url.startsWith("/push/gone")) {
      res.writeHead(410).end();
      return;
    }
    received.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(201).end();
  });
});
await new Promise((r) => server.listen(4443, "127.0.0.1", r));

function verifyVapid(headers) {
  const m = /^vapid t=([^,]+),\s*k=(.+)$/.exec(headers.authorization ?? "");
  if (!m) return "no vapid header";
  const [h, p, s] = m[1].split(".");
  const pub = Buffer.from(m[2], "base64url");
  if (m[2] !== env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return "wrong public key";
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: "jwk" });
  const okSig = crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  if (!okSig) return "bad signature";
  if (claims.aud !== PUSH) return "wrong audience " + claims.aud;
  if (claims.exp * 1000 < Date.now()) return "expired";
  return "ok";
}

// RFC 8291 (aes128gcm), done the way a phone does it.
function decrypt(body) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const serverPub = body.subarray(21, 21 + idlen);
  const data = body.subarray(21 + idlen);
  const shared = device.computeSecret(serverPub);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), device.getPublicKey(), serverPub]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, authSecret, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString();
}

const waitForPush = async (n) => {
  for (let i = 0; i < 50 && received.length < n; i++) await new Promise((r) => setTimeout(r, 200));
  return received[n - 1];
};

// ---- Data from the e2e run ----
const ownerId = sql(`select id from profiles where email='owner@webster.test'`);
sql(`update profiles set plan='unlimited', plan_status='active', plan_expires_at=now() + interval '365 days' where id='${ownerId}'`);
const cakes = sql(`select id from sites where slug='rosas-cakes'`);
sql(`update sites set owner_id='${ownerId}', billed_to=null, store_enabled=true, bookings_enabled=true, status='live' where id='${cakes}'`);
sql(`delete from push_subscriptions`);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let n = 0;
const shot = async (page, name, opts = {}) => {
  await page.waitForTimeout(opts.wait ?? 700);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage: !!opts.full });
};
const signIn = async (page) => {
  await page.goto(`${APP}/login`);
  await page.fill("input[name=email]", "owner@webster.test");
  await page.fill("input[name=password]", "correct-horse-9");
  await page.click("button:has-text('Sign in')");
  await page.waitForURL(/dashboard/);
};
const hideCookies = (ctx) => ctx.addInitScript(() => localStorage.setItem("webster-cookie-notice", "1"));

try {
  // 1. Install files
  const manifest = await (await fetch(`${APP}/manifest.webmanifest`)).json();
  check(manifest.display === "standalone" && manifest.name === "Webster" && manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"), "Manifest: Webster name, full-screen, icons (with a maskable one for Android)");
  const home = await (await fetch(APP)).text();
  check(home.includes('rel="manifest"') && home.includes('rel="apple-touch-icon"') && home.includes('name="mobile-web-app-capable"') && home.includes('content="#090D16"'), "Pages link the manifest, the iPhone icon and the full-screen setting");
  for (const icon of ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png", "/sw.js"]) {
    const r = await fetch(APP + icon);
    check(r.status === 200, `Serves ${icon}`);
  }

  // 2. iPhone in Safari: directions, and notifications wait for the Home Screen
  const iphone = await browser.newContext({ ...devices["iPhone 15"], deviceScaleFactor: 2 });
  await hideCookies(iphone);
  await iphone.addInitScript(() => {
    // Safari on iPhone only offers push to web apps opened from the Home Screen.
    if (!(navigator.standalone === true)) delete window.PushManager;
  });
  const ip = await iphone.newPage();
  await ip.goto(`${APP}/`);
  await ip.locator("#app").scrollIntoViewIfNeeded();
  check((await ip.locator("#app >> text=Your device").first().textContent())?.includes("Your device") && (await ip.locator("#app h3").first().textContent()).includes("iPhone"), "Home page shows iPhone directions first on an iPhone");
  await ip.evaluate(() => document.querySelector("#app").scrollIntoView());
  await shot(ip, "phone-home-page-get-the-app", { wait: 1200 });
  await signIn(ip);
  await ip.goto(`${APP}/dashboard?checkout=success`);
  const banner = ip.locator("[data-testid=install-banner]");
  check((await banner.count()) === 1 && (await banner.textContent()).includes("Add to Home Screen"), "Right after buying a plan, the dashboard shows Add to Home Screen steps");
  await shot(ip, "phone-after-purchase-add-to-home-screen");
  await ip.goto(`${APP}/dashboard/settings#notifications`);
  await ip.waitForSelector("[data-testid=notifications][data-state=needs-install]");
  check(true, "iPhone in Safari: Settings says to add Webster to the Home Screen before notifications");
  await ip.locator("#notifications").scrollIntoViewIfNeeded();
  await shot(ip, "phone-settings-notifications-before-install");
  await iphone.close();

  // 3. Opened from the iPhone Home Screen: full-screen, no browser bar, notifications on
  const app = await browser.newContext({ ...devices["iPhone 15"], deviceScaleFactor: 2 });
  await hideCookies(app);
  await app.grantPermissions(["notifications"], { origin: APP });
  await app.addInitScript(({ endpoint, p256dh, auth }) => {
    Object.defineProperty(navigator, "standalone", { value: true });
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes("display-mode: standalone") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
    // The device's push subscription, with the keys from the test (a real phone gets one from Apple).
    const sub = () => ({ endpoint, expirationTime: null, toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }), unsubscribe: async () => (localStorage.removeItem("test-push"), true) });
    PushManager.prototype.getSubscription = async () => (localStorage.getItem("test-push") ? sub() : null);
    PushManager.prototype.subscribe = async (o) => {
      if (!o?.userVisibleOnly || !(o.applicationServerKey?.length === 65)) throw new Error("bad subscribe options");
      localStorage.setItem("test-push", "1");
      return sub();
    };
  }, { endpoint, p256dh: b64u(device.getPublicKey()), auth: b64u(authSecret) });
  const page = await app.newPage();
  await signIn(page);
  await page.goto(`${APP}/dashboard`);
  check((await page.locator("[data-testid=install-banner]").count()) === 0, "Once installed, the Add to Home Screen card goes away");
  await shot(page, "phone-webster-app-full-screen");
  await page.goto(`${APP}/dashboard/settings`);
  await page.locator("#notifications").scrollIntoViewIfNeeded();
  await page.click("button:has-text('Turn on notifications')");
  await page.waitForSelector("[data-testid=notifications][data-state=on]");
  check(sql(`select count(*) from push_subscriptions where user_id='${ownerId}' and endpoint='${endpoint}'`) === "1", "Turn on notifications saves this device for the owner");

  const cdp = await app.newCDPSession(page);
  const regs = new Map();
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => e.registrations.forEach((r) => regs.set(r.scopeURL, r.registrationId)));
  await cdp.send("ServiceWorker.enable");
  for (let i = 0; i < 20 && !regs.get(`${APP}/`); i++) await page.waitForTimeout(200);
  const deliver = async (msg) => {
    await cdp.send("ServiceWorker.deliverPushMessage", { origin: APP, registrationId: regs.get(`${APP}/`), data: msg });
    await page.waitForTimeout(800);
    return page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => ({ title: x.title, body: x.body, url: x.data?.url })));
  };
  const pushCheck = async (count, label, want) => {
    const p = await waitForPush(count);
    if (!p) return check(false, `${label}: push sent`);
    check(verifyVapid(p.headers) === "ok" && p.headers["content-encoding"] === "aes128gcm" && p.url === new URL(endpoint).pathname, `${label}: push is signed by Webster and encrypted for this device`, verifyVapid(p.headers));
    const msg = decrypt(p.body);
    const j = JSON.parse(msg);
    check(want.test(j.title), `${label}: message says "${j.title}" / "${j.body}"`);
    const shown = await deliver(msg);
    check(shown.some((x) => x.title === j.title && x.url === j.url), `${label}: the phone shows the notification, and tapping it opens ${j.url}`);
    return j;
  };

  await page.click("button:has-text('Send a test notification')");
  await page.waitForSelector("text=It should pop up");
  await pushCheck(1, "Test button", /notifications are on/i);
  await shot(page, "phone-settings-notifications-on");

  // 4. A customer books on the live site
  const info = await (await fetch(`${APP}/api/bookings/${cakes}`)).json();
  let slot = null;
  let day = info.firstDate;
  for (let i = 0; i < 14 && !slot; i++) {
    const r = await (await fetch(`${APP}/api/bookings/${cakes}?service=0&date=${day}`)).json();
    slot = r.slots?.at(-1)?.start ?? null;
    const d = new Date(day + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1);
    day = d.toISOString().slice(0, 10);
  }
  const b = await fetch(`${APP}/api/bookings/${cakes}`, { method: "POST", body: new URLSearchParams({ service: "0", start: String(slot), name: "Maya Lopez", email: "maya@example.com" }) });
  check(b.status === 200, "Customer books a cake tasting", String(b.status));
  const booked = await pushCheck(2, "New booking", /^New booking: /);
  check(booked.url === `/dashboard/bookings?site=${cakes}`, "Booking notification opens the bookings calendar");

  // 5. A customer pays for a store order
  const product = sql(`select id from products where site_id='${cakes}' limit 1`);
  const payload = JSON.stringify({ id: "evt_app_" + crypto.randomUUID(), object: "event", type: "checkout.session.completed", account: sql(`select p.stripe_connect_id from sites s join profiles p on p.id = s.owner_id where s.id='${cakes}'`), api_version: "2025-01-01", created: 1, livemode: false, pending_webhooks: 0, request: null, data: { object: { id: "cs_app_" + crypto.randomUUID(), object: "checkout.session", mode: "payment", amount_total: 2550, currency: "usd", customer_details: { email: "sam@example.com", name: "Sam Lee" }, metadata: { kind: "store_order", site_id: cakes, product_id: product, quantity: "3", fulfillment: "pickup" } } } });
  const wh = await fetch(`${APP}/api/stripe/webhook`, { method: "POST", body: payload, headers: { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_secret" }), "content-type": "application/json" } });
  check(wh.status === 200, "Stripe confirms a paid store order");
  const ordered = await pushCheck(3, "New order", /^New pickup order: \$25\.50/);
  check(ordered.url === `/dashboard/store?site=${cakes}`, "Order notification opens the store orders");
  await page.goto(`${APP}${ordered.url}`);
  await page.locator("#orders").scrollIntoViewIfNeeded();
  await shot(page, "phone-tapping-the-order-notification-opens-orders");

  // 6. A phone that removed the app is forgotten, and turning off works
  sql(`insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ('${ownerId}', '${PUSH}/push/gone', '${b64u(device.getPublicKey())}', '${b64u(authSecret)}')`);
  await page.goto(`${APP}/dashboard/settings`);
  await page.click("button:has-text('Send a test notification')");
  await page.waitForSelector("text=It should pop up");
  check(sql(`select count(*) from push_subscriptions where endpoint like '%/push/gone'`) === "0", "A device that removed Webster stops getting pushes (cleaned up)");
  await page.click("button:has-text('Turn off')");
  await page.waitForSelector("[data-testid=notifications][data-state=off]");
  check(sql(`select count(*) from push_subscriptions where user_id='${ownerId}'`) === "0", "Turn off removes this device");
  await app.close();

  // 7. Android Chrome and computers get the one-tap Install button and their own steps
  const android = await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 2 });
  await hideCookies(android);
  const ap = await android.newPage();
  await ap.goto(`${APP}/app`);
  await ap.waitForSelector("text=Your device"); // the page works out the device just after it opens
  check((await ap.locator("h3").first().textContent()).includes("Android"), "Get the app page shows Android steps first on Android");
  await shot(ap, "android-get-the-app-page");
  await android.close();

  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await hideCookies(desk);
  const dp = await desk.newPage();
  await dp.goto(`${APP}/`);
  await dp.evaluate(() => document.querySelector("#app").scrollIntoView());
  await shot(dp, "home-page-get-the-app-section", { wait: 1200 });
  await dp.goto(`${APP}/app`);
  await shot(dp, "get-the-app-page", { full: true });
  await desk.close();
} catch (e) {
  check(false, "Unexpected error", String(e).slice(0, 400));
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok).length;
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
