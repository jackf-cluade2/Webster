import "server-only";
import { createHash } from "node:crypto";
import { parse, type DefaultTreeAdapterTypes as T, type Token } from "parse5";
import type { EditItem, PageEdit } from "@/lib/page-edit-types";

// "Edit words and pictures": the owner changes text, links and pictures on their page directly, without the AI.
// The page is never rebuilt from the browser's copy. We find each piece in the stored HTML and replace only
// that piece, so the design, scripts and everything else stay exactly as they were.

const SKIP = new Set(["head", "script", "style", "noscript", "template", "svg", "math", "iframe", "textarea", "select", "canvas", "video", "audio", "object"]);
const MAX_TEXT = 3000;

type Span = { start: number; end: number };
type Found = EditItem & {
  open: Span; // the start tag
  tagEnd: number; // just after "<h1"
  textSpans: Span[];
  hrefSpan?: Span;
  srcSpan?: Span;
  altSpan?: Span;
  drop: Span[]; // srcset and <source> tags, which would win over a new picture
};

const words = (s: string) => s.replace(/\s+/g, " ").trim();
const isElement = (n: T.ChildNode): n is T.Element => "tagName" in n;

/** Everything on the page the owner can change by clicking it, in page order. */
function find(html: string): Found[] {
  const found: Found[] = [];
  const visit = (el: T.Element) => {
    if (SKIP.has(el.tagName)) return;
    const at = el.sourceCodeLocation;
    const open = at?.startTag as Token.ElementLocation["startTag"];
    if (at && open) {
      const attr = (name: string) => el.attrs.find((a) => a.name === name)?.value;
      const span = (name: string): Span | undefined => {
        const l = at.attrs?.[name];
        return l && { start: l.startOffset, end: l.endOffset };
      };
      const base = { id: found.length, tag: el.tagName, texts: [] as string[], open: { start: open.startOffset, end: open.endOffset }, tagEnd: open.startOffset + 1 + el.tagName.length, textSpans: [] as Span[], drop: [] as Span[] };
      if (el.tagName === "img") {
        const drop = [span("srcset")];
        const parent = el.parentNode;
        if (parent && "tagName" in parent && parent.tagName === "picture") {
          for (const c of parent.childNodes) {
            const s = isElement(c) && c.tagName === "source" ? c.sourceCodeLocation : null;
            if (s) drop.push({ start: s.startOffset, end: s.endOffset });
          }
        }
        if (span("src")) found.push({ ...base, src: attr("src") ?? "", alt: attr("alt") ?? "", srcSpan: span("src"), altSpan: span("alt"), drop: drop.filter((d) => !!d) });
      } else {
        for (const c of el.childNodes) {
          if (c.nodeName !== "#text") continue;
          const t = c as T.TextNode;
          const l = t.sourceCodeLocation;
          // The parser can stitch text together from broken markup; only plain, unbroken text is safe to replace.
          if (!l || !words(t.value) || html.slice(l.startOffset, l.endOffset).includes("<")) continue;
          base.texts.push(words(t.value));
          base.textSpans.push({ start: l.startOffset, end: l.endOffset });
        }
        const href = el.tagName === "a" ? attr("href") : undefined;
        if (base.texts.length || href !== undefined) found.push({ ...base, ...(href !== undefined ? { href, hrefSpan: span("href") } : {}) });
      }
    }
    for (const c of el.childNodes) if (isElement(c)) visit(c);
  };
  for (const c of parse(html, { sourceCodeLocationInfo: true }).childNodes) if (isElement(c)) visit(c);
  return found;
}

const splice = (html: string, changes: (Span & { text: string })[]) => {
  let out = html;
  for (const c of changes.sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, c.start) + c.text + out.slice(c.end);
  return out;
};

/** A fingerprint of the page, so edits made to an older copy are never applied to a newer one. */
export const pageHash = (html: string) => createHash("sha256").update(html).digest("hex").slice(0, 16);

/** The page for the dashboard's preview, with each editable piece numbered, and the list of those pieces. */
export function editablePage(html: string): { html: string; items: EditItem[] } {
  const found = find(html);
  return {
    html: splice(html, found.map((f) => ({ start: f.tagEnd, end: f.tagEnd, text: ` data-webster-el="${f.id}"` }))),
    items: found.map(({ id, tag, texts, href, src, alt }) => ({ id, tag, texts, ...(href !== undefined ? { href } : {}), ...(src !== undefined ? { src, alt } : {}) })),
  };
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

/** Turns what an owner types as a link into a safe one: a web address, page, section, email or phone. Null if it isn't one. */
export function tidyLink(raw: string): string | null {
  const v = raw.trim().slice(0, 1000);
  if (/^#[\w-]*$/.test(v) || /^\/(?!\/)[^\s"'<>\\]*$/.test(v)) return v;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(v) || /^(mailto|tel|sms):[^\s"'<>]+$/i.test(v)) return v;
  if (/^[^\s@"'<>:/]+@[^\s@"'<>:/]+\.[a-z]{2,}$/i.test(v)) return `mailto:${v}`;
  if (/^\+?[\d\s().-]{6,20}$/.test(v)) return `tel:${v.replace(/[^\d+]/g, "")}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s"'<>]*)?$/i.test(v)) return `https://${v}`;
  return null;
}

/** Reads the edits a form sent. Anything malformed is dropped. */
export function parseEdits(raw: unknown): PageEdit[] {
  if (typeof raw !== "string" || raw.length > 200_000) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).flatMap((e): PageEdit[] => {
    const o = (e ?? {}) as Record<string, unknown>;
    if (typeof o.id !== "number" || !Number.isInteger(o.id)) return [];
    const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    return [{ id: o.id, texts: Array.isArray(o.texts) ? o.texts.map((t) => s(t, MAX_TEXT) ?? "") : undefined, href: s(o.href, 1000), src: s(o.src, 2000), alt: s(o.alt, 300) }];
  });
}

/** Applies the edits to the stored page. `pictures` are the only new picture addresses allowed: the site's own uploads. */
export function applyEdits(html: string, edits: PageEdit[], pictures: Set<string>): { html: string; notes: string[] } | { error: string } {
  const items = new Map(find(html).map((f) => [f.id, f]));
  const changes = new Map<number, Span & { text: string }>(); // by place, so nothing is replaced twice
  const notes: string[] = [];
  const short = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s).replace(/\|/g, "/");
  for (const e of edits) {
    const f = items.get(e.id);
    if (!f) return { error: "That part of the page isn't there any more. Reload the page and try again." };
    e.texts?.forEach((t, i) => {
      const span = f.textSpans[i];
      if (!span || words(t) === f.texts[i]) return;
      const raw = html.slice(span.start, span.end);
      const clean = t.trim().split(/\s*\n\s*/).map((line) => escapeText(words(line))).join("<br>");
      changes.set(span.start, { ...span, text: raw.match(/^\s*/)![0] + clean + raw.match(/\s*$/)![0] });
      notes.push(words(t) ? `You changed “${short(f.texts[i])}” to “${short(words(t))}”` : `You removed “${short(f.texts[i])}”`);
    });
    if (e.href !== undefined && f.hrefSpan && e.href.trim() !== f.href) {
      const link = tidyLink(e.href);
      if (link === null) return { error: `“${e.href.slice(0, 60)}” doesn't look like a link. Use a web address, email, phone number or one of your pages, like /about.` };
      changes.set(f.hrefSpan.start, { ...f.hrefSpan, text: `href="${escapeAttr(link)}"` });
      notes.push(`You changed where ${f.texts[0] ? `“${short(f.texts[0])}”` : "a link"} goes`);
    }
    if (e.src !== undefined && f.srcSpan && e.src !== f.src) {
      if (!pictures.has(e.src)) return { error: "Pick one of your uploaded photos." };
      changes.set(f.srcSpan.start, { ...f.srcSpan, text: `src="${escapeAttr(e.src)}"` });
      for (const d of f.drop) changes.set(d.start, { ...d, text: "" });
      notes.push("You swapped a picture");
    }
    if (e.alt !== undefined && f.srcSpan && e.alt.trim() !== f.alt) {
      const text = `alt="${escapeAttr(words(e.alt))}"`;
      if (f.altSpan) changes.set(f.altSpan.start, { ...f.altSpan, text });
      else changes.set(f.tagEnd, { start: f.tagEnd, end: f.tagEnd, text: ` ${text}` });
      if (e.src === undefined || e.src === f.src) notes.push("You changed a picture's description");
    }
  }
  return { html: splice(html, [...changes.values()]), notes };
}
