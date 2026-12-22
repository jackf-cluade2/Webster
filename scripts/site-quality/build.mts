// Builds a few made-up businesses with the real agent (the same code and prompts the app uses), so we can
// see the quality customers get. Costs real AI usage: about one site build per brief.
//   ANTHROPIC_API_KEY=... npx tsx --conditions=react-server scripts/site-quality/build.mts [folder] [brief ids...]
//   node scripts/site-quality/look.mjs [folder]
import fs from "node:fs";
import path from "node:path";
import { buildSite, type SiteBrief } from "../../src/lib/agent";
import { missingDetails } from "../../src/lib/site-check";

const [folder = "site-samples", ...ids] = process.argv.slice(2);
const briefs: (SiteBrief & { id: string })[] = JSON.parse(fs.readFileSync(new URL("./briefs.json", import.meta.url), "utf8"));
fs.mkdirSync(folder, { recursive: true });

const results = await Promise.allSettled(
  briefs
    .filter((b) => !ids.length || ids.includes(b.id))
    .map(async ({ id, ...brief }) => {
      const started = Date.now();
      const html = await buildSite("Webster", brief);
      fs.writeFileSync(path.join(folder, `${id}.html`), html);
      const secs = Math.round((Date.now() - started) / 1000);
      console.log(`${id}: ${secs}s, ${Math.round(html.length / 1024)} KB, still to fill in: ${missingDetails(html).join(", ") || "nothing"}`);
    }),
);
for (const r of results) if (r.status === "rejected") console.error("Build failed:", r.reason);
if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
