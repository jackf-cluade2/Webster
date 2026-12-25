import "server-only";
import { parse, type DefaultTreeAdapterTypes as T } from "parse5";
import type { BrandKit } from "@/lib/brand";

// Every customer site shows how to call the business and where to leave a review. The agent puts both in the
// design; this fills in whichever one a page is still missing, so they show up the moment the owner saves them.

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const digits = (s: string) => s.replace(/\D/g, "");

/** A phone number people can really call, as the owner typed it. Null if it isn't one. */
export function tidyPhone(raw: string): string | null {
  const v = raw.replace(/\s+/g, " ").trim();
  const n = digits(v).length;
  return /^\+?[\d\s().-]+$/.test(v) && n >= 6 && n <= 15 ? v : null;
}

export const isWebLink = (v: string) => /^https:\/\/[^\s"'<>]+$/.test(v);

/** Swaps the agent's "[Your phone number]" blanks for the saved number. */
export function fillPhone(html: string, kit: BrandKit): string {
  const phone = kit.phone && tidyPhone(kit.phone);
  return phone ? html.replace(/\[(?:(?:your|our) )?(?:phone|phone number|telephone number)\]/gi, phone) : html;
}

/** Adds "Call us" and "Leave a review" above the footer, skipping whatever the page already links to. */
export function withContactBar(page: string, kit: BrandKit): string {
  const html = fillPhone(page, kit);
  const phone = kit.phone ? tidyPhone(kit.phone) : null;
  const review = kit.google_review_url && isWebLink(kit.google_review_url) ? kit.google_review_url : null;
  if (!phone && !review) return html;

  let hasPhone = false;
  let hasReview = false;
  let footer = -1;
  const visit = (n: T.ChildNode) => {
    if (!("tagName" in n) || n.tagName === "template") return;
    const href = n.tagName === "a" ? n.attrs.find((a) => a.name === "href")?.value.trim() : undefined;
    // The last digits are compared, so a country code on only one of them doesn't matter.
    if (href && phone && /^tel:/i.test(href) && digits(href).slice(-9) === digits(phone).slice(-9)) hasPhone = true;
    if (href && href === review) hasReview = true;
    if (n.tagName === "footer" && n.sourceCodeLocation) footer = n.sourceCodeLocation.startOffset;
    n.childNodes.forEach(visit);
  };
  parse(html, { sourceCodeLocationInfo: true }).childNodes.forEach(visit);

  const links = [
    phone && !hasPhone && `<a class="wbc-main" href="tel:${phone.startsWith("+") ? "+" : ""}${digits(phone)}">Call ${escape(phone)}</a>`,
    review && !hasReview && `<a href="${escape(review)}" target="_blank" rel="noopener">&#9733; Leave a review</a>`,
  ].filter(Boolean);
  if (!links.length) return html;
  const bar = `<style>.wbc{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;padding:32px 20px;font:inherit}.wbc a{display:inline-block;padding:13px 24px;border-radius:999px;border:1.5px solid currentColor;color:inherit;font-weight:700;line-height:1.3;text-decoration:none}.wbc a.wbc-main{background:var(--webster-accent,#0f172a);border-color:transparent;color:#fff}.wbc a:hover{opacity:.85}.wbc a:focus-visible{outline:3px solid currentColor;outline-offset:3px}</style><div class="wbc" role="group" aria-label="Contact and reviews">${links.join("")}</div>`;
  const end = html.toLowerCase().lastIndexOf("</body>");
  const at = footer >= 0 ? footer : end >= 0 ? end : html.length;
  return html.slice(0, at) + bar + html.slice(at);
}
