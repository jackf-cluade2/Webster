export const SITE_STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: "Not built yet", className: "bg-white/5 text-slate-400" },
  building: { label: "Building…", className: "bg-amber-400/10 text-amber-300" },
  live: { label: "Live", className: "bg-emerald/15 text-emerald" },
  error: { label: "Needs attention", className: "bg-red-500/10 text-red-300" },
};

export function statusOf(status: string, offline = false) {
  if (offline && status === "live") return { label: "Offline", className: "bg-white/10 text-slate-300" };
  return SITE_STATUS[status] ?? SITE_STATUS.draft;
}

/** Marks an undo in a site's history, so the button can offer to bring the change back. */
export const UNDO_NOTE = "Undid the last change";

/** The longest an update can run (the server stops it at 800 seconds). After this, "Building" means it was cut off. */
export const BUILD_LIMIT_MS = 15 * 60 * 1000;
