"use client";
import { PhotoUploader } from "@/components/PhotoUploader";
import type { EditItem, PageEdit } from "@/lib/page-edit-types";

/** The panel for one clicked piece of the page: its words, where it links to, or which picture it shows. */
export function WordEditor({
  siteId,
  items,
  edits,
  picked,
  onChange,
  onClose,
  pages,
  photos,
  inputClass,
}: {
  siteId: string;
  items: EditItem[];
  edits: Record<number, PageEdit>;
  picked: { id: number; link: number | null } | null;
  onChange: (edit: PageEdit) => void;
  onClose: () => void;
  pages: { path: string; label: string }[];
  photos: { url: string; label: string }[];
  inputClass: string;
}) {
  const item = picked && items[picked.id];
  if (!item) return null;
  const now = { ...item, ...edits[item.id] };
  const linkItem = item.href !== undefined ? item : picked.link !== null ? items[picked.link] : undefined;
  const link = linkItem && { ...linkItem, ...edits[linkItem.id] };
  const set = (part: Partial<PageEdit>, id = item.id) => onChange({ ...edits[id], ...part, id });
  return (
    <div className="space-y-3" data-word-editor key={item.id}>
      {now.texts?.map((t, i) => (
        <label key={i} className="block text-sm text-slate-300">
          {i === 0 ? "Words" : <span className="sr-only">More words {i + 1}</span>}
          <textarea
            autoFocus={i === 0}
            rows={Math.min(8, Math.max(2, Math.ceil(t.length / 38)))}
            value={t}
            maxLength={3000}
            onChange={(e) => set({ texts: now.texts!.map((x, j) => (j === i ? e.target.value : x)) })}
            className={inputClass}
          />
        </label>
      ))}
      {link && (
        <label className="block text-sm text-slate-300">
          Where it goes when tapped
          <input
            value={link.href}
            onChange={(e) => set({ href: e.target.value }, link.id)}
            list="webster-link-ideas"
            placeholder="A web address, email, phone number or page"
            className={inputClass}
          />
          <datalist id="webster-link-ideas">
            {pages.map((p) => <option key={p.path} value={p.path}>{p.label} page</option>)}
          </datalist>
        </label>
      )}
      {item.src !== undefined && (
        <>
          <div>
            <p className="mb-2 text-sm text-slate-300">Swap for one of your photos</p>
            {photos.length > 0 && (
              <div className="mb-2 grid max-h-52 grid-cols-4 gap-2 overflow-y-auto">
                {photos.map((p) => (
                  <button key={p.url} type="button" aria-pressed={now.src === p.url} title={p.label} onClick={() => set({ src: p.url, ...(p.label ? { alt: p.label } : {}) })} className={`overflow-hidden rounded-lg border-2 ${now.src === p.url ? "border-emerald" : "border-transparent hover:border-white/30"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- owner's uploaded photo */}
                    <img src={p.url} alt={p.label || "Your photo"} className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            <PhotoUploader siteId={siteId} label="Upload a photo" />
          </div>
          <label className="block text-sm text-slate-300">
            What the picture shows
            <input value={now.alt ?? ""} maxLength={300} onChange={(e) => set({ alt: e.target.value })} placeholder="Read out to people who can't see it" className={inputClass} />
          </label>
        </>
      )}
      <button type="button" onClick={onClose} className="text-sm text-slate-400 hover:text-white">Close</button>
    </div>
  );
}
