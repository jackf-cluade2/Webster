import { NextResponse } from "next/server";
import { siteRole } from "@/lib/access";
import { MEDIA_MAX_BYTES, MEDIA_MAX_PER_SITE, MEDIA_TYPES, publicUrl, signUpload } from "@/lib/media";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// Owners' photos and logos.
//   POST { step: "sign", type, size }            -> { path, token }: the browser uploads the file straight to storage
//   POST { step: "save", path, label, kind }     -> { id, url }: registers the uploaded file with the site
export async function POST(request: Request, ctx: RouteContext<"/api/sites/[id]/media">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!(await siteRole(user.id, id))) return NextResponse.json({ error: "Site not found" }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const db = createServiceClient();

  if (body.step === "sign") {
    const type = String(body.type ?? "");
    const size = Number(body.size ?? 0);
    if (!MEDIA_TYPES[type]) return NextResponse.json({ error: "Upload a JPG, PNG, WebP or GIF image." }, { status: 400 });
    if (!(size > 0) || size > MEDIA_MAX_BYTES) return NextResponse.json({ error: "Each image can be up to 8 MB." }, { status: 400 });
    const { count } = await db.from("site_media").select("id", { count: "exact", head: true }).eq("site_id", id);
    if ((count ?? 0) >= MEDIA_MAX_PER_SITE) return NextResponse.json({ error: `A site can hold up to ${MEDIA_MAX_PER_SITE} images. Delete some first.` }, { status: 400 });
    const signed = await signUpload(id, type);
    if ("error" in signed) return NextResponse.json({ error: signed.error }, { status: 500 });
    return NextResponse.json(signed);
  }

  if (body.step === "save") {
    const path = String(body.path ?? "");
    if (!new RegExp(`^${id}/[0-9a-f-]{36}\\.(jpg|png|webp|gif)$`).test(path)) return NextResponse.json({ error: "Bad upload" }, { status: 400 });
    const kind = body.kind === "logo" ? "logo" : "photo";
    const label = String(body.label ?? "").trim().slice(0, 200);
    const url = publicUrl(path);
    const { data, error } = await db.from("site_media").insert({ site_id: id, path, url, label, kind }).select("id").single();
    if (error || !data) return NextResponse.json({ error: "Couldn't save the image. Please try again." }, { status: 500 });
    if (kind === "logo") {
      // The new logo becomes the brand kit's logo, so the agent uses it on the next build.
      const { data: site } = await db.from("sites").select("brand_kit").eq("id", id).single();
      await db.from("sites").update({ brand_kit: { ...((site?.brand_kit as object) ?? {}), logo_url: url } }).eq("id", id);
    }
    return NextResponse.json({ id: data.id, url });
  }

  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
