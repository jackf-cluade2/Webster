import "server-only";
import { parse, type DefaultTreeAdapterTypes as T } from "parse5";
import type { BrandKit } from "@/lib/brand";
import { parseBundle } from "@/lib/pages";
import { pageSeo, type Seo } from "@/lib/seo";

/** One thing worth fixing before sharing the site, with a request ready to send or the place to fix it. */
export type CheckupItem = { id: string; text: string; ask?: string; href?: string };

/**
 * Looks over the whole site for the things that quietly cost a business customers.
 * It reads the page only: no AI, so it's free and instant.
 */
export function siteCheckup(bundle: string | null, seo: Seo, kit: BrandKit): CheckupItem[] {
  const pages = parseBundle(bundle);
  if (!pages.length || !pages[0].html) return [];
  const paths = new Set(pages.map((p) => p.path));
  const blanks = new Set<string>();
  const dead = new Set<string>();
  let noAlt = 0;
  let pictures = 0;
  let contact = false;

  for (const page of pages) {
    const ids = new Set<string>();
    const links: { href: string; text: string }[] = [];
    const textOf = (n: T.ChildNode): string => ("value" in n ? n.value : "childNodes" in n ? n.childNodes.map(textOf).join(" ") : "");
    const visit = (n: T.ChildNode) => {
      if ("value" in n) {
        for (const m of n.value.matchAll(/\[([A-Za-z][^[\]]{2,120})\]/g)) blanks.add(m[1].replace(/\s+/g, " ").trim());
        return;
      }
      if (!("tagName" in n)) return;
      if (n.tagName === "script" || n.tagName === "style" || n.tagName === "template") return;
      const attr = (name: string) => n.attrs.find((a) => a.name === name)?.value;
      if (attr("id")) ids.add(attr("id")!);
      if (n.tagName === "img") {
        pictures++;
        if (attr("alt") === undefined) noAlt++;
      }
      if (/url\(/i.test(attr("style") ?? "")) pictures++;
      if (n.tagName === "form" || attr("data-webster-booking") !== undefined) contact = true;
      const href = attr("href");
      if (n.tagName === "a" && href !== undefined) {
        if (/^(tel|mailto):(?!\[)/i.test(href)) contact = true;
        links.push({ href: href.trim(), text: textOf(n).replace(/\s+/g, " ").trim() });
      }
      n.childNodes.forEach(visit);
    };
    parse(page.html).childNodes.forEach(visit);
    if (/<style[\s\S]*?url\(\s*["']?(https?:|data:image\/(png|jpe?g|webp))/i.test(page.html)) pictures++;
    for (const l of links) {
      const [path, hash] = l.href.split("#");
      const nowhere =
        l.href === "" || l.href === "#" || (path === "" && !!hash && hash !== "top" && !ids.has(decodeHash(hash))) || (/^\/[a-z0-9-]*\/?$/i.test(path) && !paths.has(path.toLowerCase().replace(/(.)\/$/, "$1")));
      if (nowhere) dead.add(l.text || "a picture or icon");
    }
  }

  const list = (s: Set<string>) => [...s].slice(0, 4).map((x) => `“${x.slice(0, 40)}”`).join(", ") + (s.size > 4 ? ` and ${s.size - 4} more` : "");
  const items: CheckupItem[] = [];
  if (blanks.size)
    items.push({ id: "blanks", text: `Fill in what your agent couldn't know: ${[...blanks].slice(0, 4).map((b) => `[${b.length > 32 ? `${b.slice(0, 32).trim()}…` : b}]`).join(", ")}${blanks.size > 4 ? ` and ${blanks.size - 4} more` : ""}`, href: "#fix-words" });
  if (!kit.phone) items.push({ id: "phone", text: "Add your phone number, so customers can call you in one tap", href: "#brand-kit" });
  if (!kit.google_review_url) items.push({ id: "review", text: "Add your Google review link, so customers can leave you a review from your site", href: "#brand-kit" });
  if (!contact && !kit.phone)
    items.push({ id: "contact", text: "Visitors have no way to reach you from the site", ask: "Add a contact form, and make our phone number and email easy to tap. Use the details from my business description." });
  if (dead.size) items.push({ id: "links", text: `${dead.size === 1 ? "One link goes" : `${dead.size} links go`} nowhere: ${list(dead)}`, ask: `Fix the links that go nowhere: ${list(dead)}. Point each one to the right page or section, or remove it.` });
  if (!pictures) items.push({ id: "photos", text: "The site doesn't show any photos yet. Real photos of your work build trust", href: "#photos" });
  if (noAlt) items.push({ id: "alt", text: `${noAlt === 1 ? "One picture has" : `${noAlt} pictures have`} no description for Google and for people who can't see`, ask: "Add a short, true description (alt text) to every picture that's missing one. Don't change anything else." });
  if (!seo.description && !pageSeo(pages[0].html).description) items.push({ id: "google", text: "Google has no description to show under your name", href: "#google" });
  if (seo.hidden) items.push({ id: "hidden", text: "The site is hidden from Google", href: "#google" });
  return items;
}

function decodeHash(hash: string) {
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}
