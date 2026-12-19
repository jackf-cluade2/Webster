"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";

// Webster only sets essential cookies (keeping you signed in). This notice says
// so and remembers that it was dismissed. If analytics or ad cookies are ever
// added, this must become an accept/reject choice before they load.
const KEY = "webster-cookie-notice";
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function CookieNotice() {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) === "1",
    () => true,
  );
  if (dismissed) return null;

  return (
    <div role="region" aria-label="Cookie notice" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-2xl border border-white/10 bg-charcoal p-4 text-sm text-slate-300 shadow-2xl sm:flex sm:items-center sm:gap-4">
      <p className="flex-1">
        We only use essential cookies to keep you signed in. No ads, no tracking.{" "}
        <Link href="/privacy" className="text-emerald hover:underline">Privacy Policy</Link>
      </p>
      <button
        onClick={() => {
          localStorage.setItem(KEY, "1");
          listeners.forEach((fn) => fn());
        }}
        className="mt-3 rounded-full bg-emerald px-4 py-1.5 font-medium text-obsidian hover:bg-emerald-dark sm:mt-0"
      >
        OK
      </button>
    </div>
  );
}
