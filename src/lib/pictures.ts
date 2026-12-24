import "server-only";
import sharp from "sharp";
import { getClient, getOpenAI, MODEL, type SiteBrief } from "@/lib/agent";
import { recordUsage } from "@/lib/ai-meter";
import type { MediaRow } from "@/lib/brand";
import { MEDIA_BUCKET, publicUrl } from "@/lib/media";
import { PICTURE_WIDTHS, picturePath, swapFailedPictures } from "@/lib/picture-files";
import { createServiceClient } from "@/lib/supabase/server";

// Photo-style 4K pictures for a new site whose owner hasn't uploaded enough photos of their own.
// Claude plans the shots, OpenAI's image model makes them while the site is being written, and they are
// saved with the owner's photos, labelled "AI picture", so the owner can see and replace them.
// Needs OPENAI_API_KEY. Without it, or if anything here fails, the site is built without them.

const IMAGE_MODEL = process.env.WEBSTER_IMAGE_MODEL || "gpt-image-2.6-sunburst";
const ENOUGH_PHOTOS = 3;
const SHOTS = 4;
const SIZES = { wide: "3840x2160", tall: "2160x3840" } as const;

type Shot = { shows: string; prompt: string; shape: keyof typeof SIZES };

const PLAN_SYSTEM = `You are the art director for a small business's new website. Plan ${SHOTS} pictures that will carry the design. They are made by an image model, so describe each one the way a photographer would brief it.

- The owner decides. If their description, brand kit or style wishes ask for a certain look or subject, plan that, even where it differs from the points on style below. If they don't want photos or made pictures, return an empty list.
- Together they must look like one shoot: the same light, color grade and mood, matching the owner's brand and style wishes.
- Shot 1 is the full-screen opening picture, wide. Keep one side calm and darker (or plain) so a headline can sit there, with the subject on the other side. Make at least one other shot a tall one, and vary the distance: one very close detail, one from further back.
- Show the trade's real materials, tools, ingredients, textures and places. Be exact: the subject, surface, light direction, lens, depth of field and background.
- Real-looking photography, not an illustration, a 3D look, a collage or a picture of a screen, unless the owner asked for that style.
- Always, whatever was asked: these are not photos of this actual business, so never show anything a customer could mistake for proof: no shop front, sign, staff, customers or faces, vehicle branding, certificates, before-and-after pairs or finished jobs. No text, letters or logos anywhere.

For each shot give "shows" (what is in the picture and where the calm space is, in one plain sentence under 140 characters) and "prompt" (60 to 120 words).`;

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["shots"],
  properties: {
    shots: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["shows", "prompt", "shape"],
        properties: { shows: { type: "string" }, prompt: { type: "string" }, shape: { type: "string", enum: ["wide", "tall"] } },
      },
    },
  },
};

async function planShots(brief: SiteBrief): Promise<Shot[]> {
  const stream = getClient().beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low", format: { type: "json_schema", schema: PLAN_SCHEMA } },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: PLAN_SYSTEM,
    messages: [
      {
        role: "user",
        content: `Business name: ${brief.businessName}\nIndustry: ${brief.industry}\nWhat they do: ${brief.description}\nGoals: ${brief.goals || "Get more customers."}\nStyle wishes: ${brief.style || "Your call."}${brief.brand ? `\nBrand kit:\n${brief.brand}` : ""}`,
      },
    ],
  });
  const message = await stream.finalMessage();
  await recordUsage({ provider: "anthropic", model: message.model ?? MODEL, input: message.usage.input_tokens, output: message.usage.output_tokens, kind: "pictures" });
  if (message.stop_reason !== "end_turn") throw new Error(`Picture plan stopped early: ${message.stop_reason}`);
  const { shots } = JSON.parse(message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("")) as { shots: Shot[] };
  return shots.slice(0, SHOTS);
}

/** Makes one picture and stores it in every width a page can ask for. */
async function makePicture(siteId: string, id: string, shot: Shot) {
  const result = await getOpenAI()!.images.generate(
    { model: IMAGE_MODEL, prompt: shot.prompt, size: SIZES[shot.shape], quality: "high", output_format: "jpeg", output_compression: 95 },
    { timeout: 240_000, maxRetries: 1 },
  );
  if (result.usage) await recordUsage({ provider: "openai", model: IMAGE_MODEL, input: result.usage.input_tokens, output: result.usage.output_tokens, kind: "pictures" });
  const data = result.data?.[0]?.b64_json;
  if (!data) throw new Error("The image model sent no picture");

  const original = Buffer.from(data, "base64");
  const db = createServiceClient();
  await Promise.all(
    PICTURE_WIDTHS.map(async (width) => {
      const file = await sharp(original).resize({ width, withoutEnlargement: true }).webp({ quality: width > 2000 ? 80 : 82 }).toBuffer();
      const { error } = await db.storage.from(MEDIA_BUCKET).upload(picturePath(siteId, id, width), file, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) throw error;
    }),
  );
}

export type PictureOrder = {
  /** Add these to the owner's photos in the brief. The files arrive while the site is being written. */
  media: MediaRow[];
  /** Waits for the pictures, saves them with the site's photos, and swaps out any that failed. */
  finish: (html: string) => Promise<string>;
};

/** Starts the pictures for a first build, or returns null when the site should be built without them. */
export async function orderPictures(siteId: string, brief: SiteBrief, ownerPhotos: number): Promise<PictureOrder | null> {
  if (ownerPhotos >= ENOUGH_PHOTOS || IMAGE_MODEL === "off" || !getOpenAI()) return null;
  let shots: Shot[];
  try {
    shots = await planShots(brief);
  } catch (err) {
    console.error("Couldn't plan pictures; building without them", siteId, err);
    return null;
  }
  if (!shots.length) return null;

  const pictures = shots.map((shot) => {
    const id = crypto.randomUUID();
    const path = picturePath(siteId, id, PICTURE_WIDTHS[0]);
    return { id, shot, row: { path, url: publicUrl(path), label: `AI picture: ${shot.shows}`.slice(0, 200), kind: "photo" } };
  });
  const making = Promise.allSettled(pictures.map((p) => makePicture(siteId, p.id, p.shot)));

  return {
    media: pictures.map((p) => p.row),
    async finish(html) {
      const results = await making;
      const good = pictures.filter((_, i) => results[i].status === "fulfilled");
      results.forEach((r) => r.status === "rejected" && console.error("A picture failed", siteId, r.reason));
      if (good.length) {
        const { error } = await createServiceClient().from("site_media").insert(good.map((p) => ({ ...p.row, site_id: siteId })));
        if (error) console.error("Couldn't list the pictures", siteId, error);
      }
      return swapFailedPictures(
        html,
        pictures.filter((p) => !good.includes(p)).map((p) => p.id),
        good.map((p) => p.id),
      );
    },
  };
}
