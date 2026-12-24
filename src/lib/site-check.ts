// Small safety net between the agent's HTML and the owner's live site. Only repairs that are
// certain and never touch the design live here; the design itself is guided by site-design.ts.

const EMPTY_IMAGE =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#8883" d="M0 0h4v3H0z"/></svg>');

/** The page itself, cut out of the agent's reply, or null if it isn't a whole document. */
export function extractDocument(text: string): string | null {
  const start = text.search(/<!doctype html>/i);
  const end = text.toLowerCase().lastIndexOf("</html>");
  if (start === -1 || end < start) return null;
  return text.slice(start, end + "</html>".length).replace(/^<!doctype html>/i, "<!DOCTYPE html>");
}

/**
 * Image links the agent made up. It can't browse, so any web image it wasn't given in the prompt
 * (owner's photos, logo, the current site, the owner's notes) is a guess that will be broken or wrong.
 */
export function inventedImages(html: string, given: string): string[] {
  const known = given.replace(/&amp;/g, "&");
  const urls = [
    ...[...html.matchAll(/<(?:img|source)\b[^>]*?\ssrc\s*=\s*["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]),
    ...[...html.matchAll(/url\(\s*["']?(https?:\/\/[^"')]+)["']?\s*\)/gi)].map((m) => m[1]),
  ];
  return [...new Set(urls)].filter((u) => !/^https?:\/\/fonts\.(?:googleapis|gstatic)\.com\//i.test(u) && !known.includes(u.replace(/&amp;/g, "&")));
}

/** Repairs that are always right: no broken pictures, and a layout that fits phones. */
export function repairPage(html: string, given: string): string {
  let out = html;
  for (const url of inventedImages(html, given)) out = out.replaceAll(url, EMPTY_IMAGE);
  // The browser prefers srcset over src, so one made-up address in it is enough to drop it.
  const known = given.replace(/&amp;/g, "&");
  out = out.replace(/\s(?:image)?srcset\s*=\s*(?:"[^"]*"|'[^']*')/gi, (all) =>
    [...all.replace(/&amp;/g, "&").matchAll(/https?:\/\/[^\s"',]+/g)].every((m) => known.includes(m[0])) ? all : "",
  );
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, (head) => `${head}<meta name="viewport" content="width=device-width,initial-scale=1">`);
  }
  return out;
}

/** Details the owner still has to give, e.g. "Your phone number", from the [placeholders] on any page. */
export function missingDetails(bundle: string | null | undefined): string[] {
  if (!bundle) return [];
  const text = bundle.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ");
  const found = new Map<string, string>();
  for (const m of text.matchAll(/\[([A-Za-z][^[\]]{2,120})\]/g)) {
    const label = m[1].replace(/\s+/g, " ").trim();
    if (!found.has(label.toLowerCase())) found.set(label.toLowerCase(), label);
  }
  return [...found.values()].slice(0, 12);
}
