// Looks at site files the way visitors do: screenshots on a computer, a phone and a 4K screen, plus checks for the
// mistakes that make a site feel broken. Usage: node scripts/site-quality/look.mjs <folder with .html files>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright-core")); } catch { ({ chromium } = require("playwright")); }

const dir = path.resolve(process.argv[2] ?? "site-samples");
const out = path.join(dir, "screenshots");
fs.mkdirSync(out, { recursive: true });
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".html"));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
let problems = 0;

async function look(file, size, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: size === "phone" ? 2 : 1, hasTouch: size === "phone" });
  const found = [];
  page.on("pageerror", (e) => found.push("script error: " + e.message));
  page.on("requestfailed", (r) => found.push("didn't load: " + r.url().slice(0, 100)));
  await page.goto("file://" + path.join(dir, file));
  await page.waitForTimeout(3500);
  const id = `${path.basename(file, ".html")}-${size}`;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const shots = Math.min(9, Math.ceil(height / viewport.height));
  for (let i = 0; i < shots; i++) {
    const y = shots === 1 ? 0 : Math.round((i * (height - viewport.height)) / (shots - 1));
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(out, `${id}-${i + 1}.png`) });
  }
  found.push(
    ...(await page.evaluate((phone) => {
      const list = [];
      const wide = innerWidth;
      if (document.documentElement.scrollWidth > wide + 1) list.push(`wider than the screen (${document.documentElement.scrollWidth} > ${wide})`);
      if (document.querySelectorAll("h1").length !== 1) list.push("needs exactly one h1");
      if (!document.querySelector('meta[name="description"]')) list.push("no meta description");
      const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
      for (const e of document.querySelectorAll("h1,h2,h3,p,li,label,.btn,button")) {
        if (!visible(e)) continue;
        const r = e.getBoundingClientRect();
        if (r.right > wide + 2 || r.left < -2) list.push(`cut off at the edge: "${e.textContent.trim().slice(0, 40)}"`);
      }
      for (const e of document.querySelectorAll("button,a[class*=btn],a[class*=button]")) {
        const text = document.createRange();
        text.selectNodeContents(e);
        const tops = [...text.getClientRects()].filter((r) => r.width > 1).map((r) => r.top);
        if (visible(e) && tops.length && Math.max(...tops) - Math.min(...tops) > 12) list.push(`button text wraps: "${e.textContent.trim().slice(0, 30)}"`);
      }
      if (phone) for (const e of document.querySelectorAll("button,input,select,nav a,a[class*=btn]")) {
        const r = e.getBoundingClientRect();
        if (visible(e) && e.type !== "hidden" && r.height < 40) list.push(`small tap target (${Math.round(r.height)}px): "${(e.textContent || e.name).trim().slice(0, 30)}"`);
      }
      for (const img of document.images) if (img.complete && !img.naturalWidth) list.push("broken picture: " + img.src.slice(0, 80));
      return list;
    }, size === "phone")),
  );
  await page.close();
  problems += found.length;
  console.log(`${id}: ${found.length ? "\n  - " + [...new Set(found)].join("\n  - ") : "ok"}`);
}

await Promise.all(
  files.flatMap((f) => [look(f, "computer", { width: 1440, height: 900 }), look(f, "phone", { width: 390, height: 844 }), look(f, "4k", { width: 3840, height: 2160 })]),
);
await browser.close();
process.exitCode = problems ? 1 : 0;
