"use client";
import { useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { SEO_LIMITS } from "@/lib/seo";

/** Title, description and picture for Google and shared links, with a live picture of how they'll look. */
export function SeoForm({
  siteId,
  action,
  address,
  saved,
  fallback,
  photos,
  inputClass,
  primaryClass,
}: {
  siteId: string;
  action: (form: FormData) => Promise<void>;
  address: string;
  saved: { title?: string; description?: string; image?: string; hidden?: boolean };
  /** What the page itself says, used wherever the owner leaves a box empty. */
  fallback: { title: string; description: string; image: string };
  photos: { url: string; label: string }[];
  inputClass: string;
  primaryClass: string;
}) {
  const [title, setTitle] = useState(saved.title ?? "");
  const [description, setDescription] = useState(saved.description ?? "");
  const [image, setImage] = useState(saved.image ?? "");
  const shownTitle = title.trim() || fallback.title;
  const shownText = description.trim() || fallback.description;
  const shownImage = image || fallback.image;
  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-2">
      <form action={action} className="min-w-0 space-y-4">
        <input type="hidden" name="site_id" value={siteId} />
        <label className="block text-sm text-slate-300">
          Title
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={SEO_LIMITS.title} placeholder={fallback.title} className={inputClass} />
          <span className="mt-1 block text-xs text-slate-400">What you do and where works well, like &quot;Rosa&apos;s Bakery | Fresh bread in Austin&quot;.</span>
        </label>
        <label className="block text-sm text-slate-300">
          Description
          <textarea name="description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={SEO_LIMITS.description} placeholder={fallback.description || "One or two sentences on why someone should pick you"} className={inputClass} />
          <span className="mt-1 block text-xs text-slate-400">{SEO_LIMITS.description - description.length} characters left</span>
        </label>
        <label className="block text-sm text-slate-300">
          Picture for shared links
          <select name="image" value={image} onChange={(e) => setImage(e.target.value)} className={inputClass}>
            <option value="">{fallback.image ? "The one your agent chose" : "No picture"}</option>
            {photos.map((p, i) => <option key={p.url} value={p.url}>{p.label || `Photo ${i + 1}`}</option>)}
          </select>
          {!photos.length && <span className="mt-1 block text-xs text-slate-400">Add photos under Photos and pages to pick one here.</span>}
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-300">
          <input type="checkbox" name="hidden" value="1" defaultChecked={saved.hidden} className="mt-1 accent-emerald" />
          <span>Hide this site from Google. People with the link can still open it.</span>
        </label>
        <SubmitButton pendingText="Saving…" className={primaryClass}>Save</SubmitButton>
      </form>
      <div className="min-w-0 space-y-5" aria-hidden="true">
        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">On Google</p>
          <div className="rounded-xl bg-white p-4">
            <p className="truncate text-xs text-[#4d5156]">{address}</p>
            <p className="mt-1 truncate text-lg leading-6 text-[#1a0dab]">{shownTitle}</p>
            <p className="mt-1 line-clamp-2 text-sm text-[#4d5156]">{shownText || "Google picks some words from your page when this is empty."}</p>
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">When someone shares your link</p>
          <div className="max-w-sm overflow-hidden rounded-xl border border-white/10 bg-obsidian">
            {/* eslint-disable-next-line @next/next/no-img-element -- owner's uploaded photo */}
            {shownImage && <img src={shownImage} alt="" className="aspect-[1.91] w-full object-cover" />}
            <div className="p-3">
              <p className="truncate text-xs text-slate-400">{address.split("/")[0]}</p>
              <p className="truncate font-medium text-white">{shownTitle}</p>
              <p className="line-clamp-2 text-sm text-slate-400">{shownText}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
