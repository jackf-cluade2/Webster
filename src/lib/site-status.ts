export const SITE_STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: "Not built yet", className: "bg-white/5 text-slate-400" },
  building: { label: "Building…", className: "bg-amber-400/10 text-amber-300" },
  live: { label: "Live", className: "bg-emerald/15 text-emerald" },
  error: { label: "Needs attention", className: "bg-red-500/10 text-red-300" },
};

export function statusOf(status: string) {
  return SITE_STATUS[status] ?? SITE_STATUS.draft;
}

/** Marks an undo in a site's history, so the button can offer to bring the change back. */
export const UNDO_NOTE = "Undid the last change";
