"use client";
import Link from "next/link";
import { useRef } from "react";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/preview", label: "Free preview" },
  { href: "/pricing", label: "Pricing" },
  { href: "/app", label: "Get the app" },
  { href: "/help", label: "Help" },
];

/** The public pages' links on phones, where the top bar has no room for them. */
export function PhoneMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");
  return (
    <details
      ref={ref}
      className="group sm:hidden"
      onKeyDown={(e) => e.key === "Escape" && close()}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <summary aria-label="Menu" className="-mr-2 list-none rounded-lg p-2 text-slate-300 hover:text-white [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current stroke-2" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" className="group-open:hidden" />
          <path d="M6 6l12 12M18 6 6 18" className="hidden group-open:block" />
        </svg>
      </summary>
      <div className="absolute inset-x-0 top-full border-b border-white/10 bg-obsidian px-6 py-3 shadow-xl">
        {links.map((l) => (
          <Link key={l.href} href={l.href} onClick={close} className="block border-b border-white/5 py-3 text-base text-slate-200 last:border-0 hover:text-white">
            {l.label}
          </Link>
        ))}
      </div>
    </details>
  );
}
