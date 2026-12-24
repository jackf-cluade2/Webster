import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import type { MediaRow } from "@/lib/brand";
import { pictureFiles } from "@/lib/picture-files";

// Owners' own photos and logos, stored in the public "site-media" bucket (see migration 0005).
export const MEDIA_BUCKET = "site-media";
export const MEDIA_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
export const MEDIA_MAX_BYTES = 8 * 1024 * 1024;
export const MEDIA_MAX_PER_SITE = 60;

export async function loadMedia(siteId: string): Promise<(MediaRow & { id: string; path: string })[]> {
  const { data } = await createServiceClient()
    .from("site_media")
    .select("id, url, label, kind, path")
    .eq("site_id", siteId)
    .order("created_at", { ascending: true });
  return data ?? [];
}

/** A one-time upload address for one file. The browser sends the file straight to storage. */
export async function signUpload(siteId: string, type: string) {
  const ext = MEDIA_TYPES[type];
  if (!ext) return { error: "Upload a JPG, PNG, WebP or GIF image." } as const;
  const path = `${siteId}/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createServiceClient().storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "Couldn't start the upload. Please try again." } as const;
  return { path, token: data.token } as const;
}

export function publicUrl(path: string) {
  return createServiceClient().storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removeMediaFiles(paths: string[]) {
  if (paths.length) await createServiceClient().storage.from(MEDIA_BUCKET).remove(paths.flatMap(pictureFiles));
}
