"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX = 8 * 1024 * 1024;

/** Uploads the owner's photos (or logo) straight to storage, then adds them to the site. */
export function PhotoUploader({ siteId, kind = "photo", label }: { siteId: string; kind?: "photo" | "logo"; label: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, kind === "logo" ? 1 : 20);
    try {
      for (const [i, file] of list.entries()) {
        if (!TYPES.includes(file.type)) throw new Error(`${file.name}: please use a JPG, PNG, WebP or GIF image.`);
        if (file.size > MAX) throw new Error(`${file.name} is over 8 MB. Please use a smaller image.`);
        setBusy(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
        const api = (body: object) =>
          fetch(`/api/sites/${siteId}/media`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => {
            const j = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(j.error ?? "Upload failed. Please try again.");
            return j;
          });
        const { path, token } = await api({ step: "sign", type: file.type, size: file.size });
        const { error: upErr } = await createClient().storage.from("site-media").uploadToSignedUrl(path, token, file, { contentType: file.type });
        if (upErr) throw new Error("Upload failed. Please try again.");
        const name = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
        await api({ step: "save", path, kind, label: kind === "logo" ? "Logo" : name });
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <label
        className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 bg-obsidian/40 px-4 py-5 text-center text-sm text-slate-300 transition hover:border-emerald/60 hover:text-white"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-current stroke-2 text-emerald" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
        </svg>
        <span className="font-medium">{busy ?? label}</span>
        <span className="text-xs text-slate-400">{kind === "logo" ? "PNG, JPG, WebP or GIF, up to 8 MB" : "Drop photos here or choose them. JPG, PNG, WebP or GIF, up to 8 MB each"}</span>
        <input
          ref={input}
          type="file"
          accept={TYPES.join(",")}
          multiple={kind !== "logo"}
          disabled={!!busy}
          className="sr-only"
          data-upload={kind}
          onChange={(e) => upload(e.target.files)}
        />
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
    </div>
  );
}
