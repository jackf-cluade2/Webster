// Puts every animation the agent knows (src/lib/motion.ts) on one page, with the exact code from its prompt.
//   npx tsx scripts/site-quality/motion.mts <folder> <picture> [more pictures...]
//   node scripts/site-quality/look.mjs <folder>
import fs from "node:fs";
import path from "node:path";
import { MOTION, MOTION_BASE, MOTION_BASE_CSS } from "../../src/lib/motion";

const [folder = "motion-samples", ...pictures] = process.argv.slice(2);
if (!pictures.length) throw new Error("Give at least one picture to show the animations on");
let next = 0;
const picture = () => pictures[next++ % pictures.length];

// Words for the page, in place of the prompt's placeholders.
const WORDS: Record<string, [string, string][]> = {
  grow: [["One line about it", "Baked before sunrise"]],
  story: [["First step", "Shaped by hand"], ["Second step", "Baked on stone"]],
  depth: [["Big words", "Every drop beads"], ["A smaller line closer to you", "Move your mouse, the layers drift apart"]],
  rise: [["First line", "Made slowly,"], ["Second line", "served warm"]],
  sideways: [["First", "Bakery"], ["Second", "Plumber"], ["Third", "Car detailer"]],
  stack: [["First", "Repairs"], ["Second", "Catering"]],
  peek: [["First", "Sourdough"], ["Second", "Copper work"], ["Third", "Paint care"]],
};
const words = (id: string, html: string) =>
  (WORDS[id] ?? []).reduce((h, [from, to]) => {
    if (!h.includes(from)) throw new Error(`"${from}" is no longer in the ${id} animation`);
    return h.replace(from, to);
  }, html);

const parts = MOTION.map(
  (m) => `<header class="name" id="${m.id}"><h2>${m.name}</h2><p>Ask your agent: “${m.ask}”</p></header>\n${words(m.id, m.html).replace(/PICTURE/g, picture)}`,
);

fs.mkdirSync(folder, { recursive: true });
fs.writeFileSync(
  path.join(folder, "index.html"),
  `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Webster animations</title>
<meta name="description" content="The animations Webster's agent can build into a site.">
<script>document.documentElement.classList.add("js")</script>
<style>*{box-sizing:border-box}body{margin:0;background:#090d16;color:#f4f6fa;font:17px/1.55 system-ui,sans-serif;overflow-x:clip}h1,h2,h3{font-weight:500;letter-spacing:-.035em;line-height:1.05}
.intro{min-height:70vh;display:grid;align-content:end;padding:0 6vw 6vh}.intro h1{font-size:clamp(2.6rem,7vw,14rem);margin:0;max-width:11em}.intro p,.name p{color:#a9b4c6;max-width:38rem;margin:1rem 0 0}.name{padding:16vh 6vw 5vh}.name h2{font-size:clamp(1.6rem,2.6vw,5rem);margin:0}
section h2,.rise{font-size:clamp(2.4rem,7vw,14rem)}.rise{margin:0;padding:4vh 6vw 14vh}
${MOTION_BASE_CSS}
${MOTION.map((m) => m.css).join("\n")}</style></head><body>
<div class="intro"><h1>${MOTION.length} animations your agent can build</h1><p>Scroll down, and move your mouse or finger over the pictures. The agent picks the few that suit each business, changes them to fit, or builds what the client asks for.</p></div>
${parts.join("\n")}
<script>${MOTION_BASE}
${MOTION.map((m) => m.js).join("\n")}</script></body></html>`,
);
console.log(`${MOTION.length} animations in ${path.join(folder, "index.html")}`);
