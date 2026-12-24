"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";

// The same sidebar on every screen, always on the left. On phones it's a slim strip of icons,
// and the menu button opens it in full over the page.
export function SidebarFrame({ nav, account }: { nav: React.ReactNode; account: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {open && <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/60 md:hidden" />}

      <div className="w-[3.75rem] shrink-0 md:w-64">
        <aside
          id="sidebar"
          data-open={open}
          onClick={(e) => (e.target as Element).closest("a, [data-find-button]") && setOpen(false)}
          className={`fixed inset-y-0 left-0 flex flex-col border-r border-white/5 bg-charcoal pb-[env(safe-area-inset-bottom)] transition-[width] duration-200 md:sticky md:top-0 md:z-auto md:h-screen md:w-64 md:bg-charcoal/40 ${
            open ? "z-50 w-72 max-w-[85vw]" : "z-30 w-[3.75rem]"
          }`}
        >
          <div className="rail-stack flex items-center justify-between px-5 pt-4 pb-3 md:py-6">
            <Logo href="/dashboard" />
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="sidebar"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white md:hidden"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-current stroke-2" strokeLinecap="round">
                <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"} />
              </svg>
            </button>
          </div>
          <div className="rail-pad flex-1 overflow-x-hidden overflow-y-auto px-3 pb-6">{nav}</div>
          <div className="rail-pad border-t border-white/5 px-3 py-2 md:py-4">{account}</div>
        </aside>
      </div>
    </>
  );
}
