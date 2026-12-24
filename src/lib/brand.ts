import type { SiteBrief } from "@/lib/agent";
import { wantedPages } from "@/lib/pages";
import { PICTURE_WIDTHS, pictureFiles } from "@/lib/picture-files";

/** The owner's brand kit for one site. The agent reads it on every build, refresh and skill request. */
export type BrandKit = {
  logo_url?: string;
  colors?: string;
  fonts?: string;
  tone?: string;
  offers?: string;
  google_review_url?: string;
  auto_reply?: string;
};

export const BRAND_FIELDS: { key: keyof BrandKit; label: string; hint: string; long?: boolean }[] = [
  { key: "logo_url", label: "Logo link", hint: "A link to your logo image (https://...)" },
  { key: "colors", label: "Brand colors", hint: "For example: deep green #0F5132, cream #FFF8E7" },
  { key: "fonts", label: "Fonts", hint: "For example: Playfair Display for headings, Inter for text" },
  { key: "tone", label: "Tone of voice", hint: "For example: warm, friendly, a little playful" },
  { key: "offers", label: "Current offers", hint: "One per line. For example: 10% off first order", long: true },
  { key: "google_review_url", label: "Google review link", hint: "Used when you ask a customer for a review" },
  { key: "auto_reply", label: "Instant reply to new leads", hint: "Sent right away to anyone who fills in a form on your site", long: true },
];

export function readBrandKit(value: unknown): BrandKit {
  if (!value || typeof value !== "object") return {};
  const out: BrandKit = {};
  for (const f of BRAND_FIELDS) {
    const v = (value as Record<string, unknown>)[f.key];
    if (typeof v === "string" && v.trim()) out[f.key] = v.trim().slice(0, 1000);
  }
  return out;
}

/** Plain text lines for the agent. The review link and auto-reply are for emails, not the site. */
export function brandKitText(value: unknown): string {
  const kit = readBrandKit(value);
  return [
    kit.logo_url && `Logo: ${kit.logo_url}`,
    kit.colors && `Colors: ${kit.colors}`,
    kit.fonts && `Fonts: ${kit.fonts}`,
    kit.tone && `Tone of voice: ${kit.tone}`,
    kit.offers && `Current offers: ${kit.offers.replace(/\n+/g, "; ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
type SiteRow = Record<string, any>;

export type MediaRow = { url: string; label: string; kind: string };

/** A photo's address, with its smaller sizes when it has them, so the agent can write a srcset. */
function photoAddress(url: string) {
  const files = pictureFiles(url);
  return files.length > 1 ? files.map((f, i) => `${f} (${PICTURE_WIDTHS[i]}w)`).join(" , ") : url;
}

/** Everything the agent needs about a site. Pass the site's uploaded photos (see loadSiteBrief in media.ts). */
export function siteBrief(site: SiteRow, media: MediaRow[] = []): SiteBrief {
  const photos = media
    .filter((m) => m.kind === "photo")
    .slice(0, 40)
    .map((m) => `${photoAddress(m.url)} — ${m.label.replace(/\s+/g, " ").slice(0, 160) || "a photo of the business"}`)
    .join("\n");
  return {
    businessName: site.name,
    industry: site.industry,
    description: site.description,
    goals: site.goals ?? undefined,
    style: site.style ?? undefined,
    brand: brandKitText(site.brand_kit) || undefined,
    photos: photos || undefined,
    pages: wantedPages(site),
    store: !!site.store_enabled,
    bookings: !!site.bookings_enabled,
  };
}

/** Takes the agent's "changes" comment out of the HTML so visitors never see it. */
export function stripChangesNote(html: string) {
  return html.replace(/<!--\s*changes:[\s\S]*?-->\s*/i, "");
}
