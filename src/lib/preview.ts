import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Free AI previews: read a business's current website and rebuild it with Webster.
// Fetching a URL a stranger typed is risky, so only public http(s) addresses are allowed,
// every redirect is checked again, and downloads are capped in size and time.

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 10_000;

export class PreviewError extends Error {}

function privateAddress(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateAddress(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("ff");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

export function normalizeUrl(raw: string) {
  let v = raw.trim();
  if (!v) throw new PreviewError("Enter the website address, e.g. rosasbakery.com");
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    throw new PreviewError("That doesn't look like a website address. Try something like rosasbakery.com");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new PreviewError("Only normal website addresses (http or https) can be previewed.");
  }
  const testHost = process.env.PREVIEW_ALLOW_HOST && url.host === process.env.PREVIEW_ALLOW_HOST;
  if (testHost) return url;
  if (url.port && !["80", "443"].includes(url.port)) throw new PreviewError("That website address can't be previewed.");
  if (!url.hostname.includes(".")) throw new PreviewError("That doesn't look like a public website.");
  return url;
}

async function assertPublic(url: URL) {
  // Tests run against a local stand-in site, so this one exception is allowed only when explicitly switched on.
  if (process.env.PREVIEW_ALLOW_HOST && url.host === process.env.PREVIEW_ALLOW_HOST) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new PreviewError("We couldn't find that website. Check the address and try again.");
  if (addresses.some((a) => privateAddress(a.address))) throw new PreviewError("That website address can't be previewed.");
}

/** Downloads a public web page (following up to 3 checked redirects). */
export async function fetchPage(raw: string) {
  let url = normalizeUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "WebsterPreviewBot/1.0 (+website preview)", Accept: "text/html" },
    }).catch(() => {
      throw new PreviewError("We couldn't reach that website. Check the address, or try again in a minute.");
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = normalizeUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    if (!res.ok) throw new PreviewError(`That website answered with an error (${res.status}). Check the address and try again.`);
    if (!(res.headers.get("content-type") ?? "").includes("html")) throw new PreviewError("That address isn't a web page.");
    const reader = res.body?.getReader();
    if (!reader) throw new PreviewError("That website sent an empty page.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    return { url: url.toString(), html: Buffer.concat(chunks).toString("utf8") };
  }
  throw new PreviewError("That website redirects too many times.");
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) % 0x110000));

/** Pulls the useful facts out of a page: title, description, headings, text, phone numbers and emails. */
export function extractFacts(html: string) {
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ");
  const title = decode(clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const description = decode(
    clean.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
      clean.match(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
      "",
  ).trim();
  const contacts = [
    ...new Set([...clean.matchAll(/href=["'](tel:[^"']+|mailto:[^"'?]+)/gi)].map((m) => decode(m[1]))),
  ].slice(0, 10);
  const text = decode(
    clean
      .replace(/<\/(p|div|section|li|h[1-6]|br|tr|header|footer|article)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1);
  const unique = [...new Set(text)].join("\n").slice(0, 25000);
  const name = title.split(/\s[|\-–—·]\s/)[0].trim().slice(0, 80);
  return {
    name,
    summary: [
      `Page title: ${title || "none"}`,
      `Description: ${description || "none"}`,
      contacts.length ? `Contact links: ${contacts.join(", ")}` : "",
      "Page text:",
      unique,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
