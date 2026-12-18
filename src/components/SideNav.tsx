"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TEAM } from "@/lib/team";

// The app's left sidebar. On phones it becomes a scrollable row under the header.

const ICONS: Record<string, React.ReactNode> = {
  sites: <path d="M3 5h18v14H3zM3 9h18M7 7h.01" />,
  team: <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5m0-5c1-.6 1.8-.8 3-.8 2.6 0 5 1.8 5 4.8" />,
  clients: <path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6" />,
  preview: <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  ownership: <path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3" />,
  billing: <path d="M3 6h18v12H3zM3 10h18M7 15h4" />,
  plans: <path d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />,
};

const GROUPS = [
  {
    label: "Build",
    items: [
      { href: "/dashboard", label: "My sites", icon: "sites", exact: true },
      { href: "/dashboard/agents", label: "AI team", icon: "team" },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/dashboard/clients", label: "Clients", icon: "clients" },
      { href: "/preview", label: "Free preview", icon: "preview" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/account#ownership", label: "Website ownership", icon: "ownership" },
      { href: "/dashboard/account", label: "Billing and settings", icon: "billing", exact: true },
      { href: "/pricing", label: "Plans", icon: "plans" },
    ],
  },
];

export function SideNav() {
  const path = usePathname();
  const inTeam = path.startsWith("/dashboard/agents");
  const [teamOpen, setTeamOpen] = useState(inTeam);
  const isActive = (href: string, exact?: boolean) => {
    const base = href.split("#")[0];
    if (href.includes("#")) return false;
    return exact ? path === base : path === base || path.startsWith(base + "/");
  };
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:gap-6 md:overflow-visible md:pb-0">
      {GROUPS.map((g) => (
        <div key={g.label} className="flex gap-1 md:flex-col">
          <p className="hidden px-3 text-xs font-medium uppercase tracking-widest text-slate-500 md:block">{g.label}</p>
          {g.items.map((it) => {
            const active = isActive(it.href, it.exact) || (it.href === "/dashboard" && path.startsWith("/dashboard/sites"));
            const link = (
              <Link
                key={it.href}
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                  active ? "bg-emerald/15 font-medium text-emerald" : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
                  {ICONS[it.icon]}
                </svg>
                {it.label}
              </Link>
            );
            if (it.icon !== "team") return link;
            // AI team slides open to show every agent: All-in-one first, then the specialists.
            const open = teamOpen || inTeam;
            return (
              <div key={it.href} className="flex shrink-0 gap-1 md:block">
                <div className="flex items-center">
                  <div className="flex-1">{link}</div>
                  <button
                    type="button"
                    onClick={() => setTeamOpen(!open)}
                    aria-expanded={open}
                    aria-controls="team-agents"
                    aria-label={open ? "Hide agents" : "Show agents"}
                    className="hidden rounded-md p-2 text-slate-400 hover:bg-white/5 hover:text-white md:block"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 fill-none stroke-current stroke-2 transition-transform ${open ? "rotate-90" : ""}`}>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
                <div
                  id="team-agents"
                  className={`hidden overflow-hidden transition-all duration-300 md:grid ${open ? "md:grid-rows-[1fr] md:opacity-100" : "md:grid-rows-[0fr] md:opacity-0"}`}
                >
                  <ul className="ml-5 min-h-0 border-l border-white/10 pl-2">
                    {TEAM.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/dashboard/agents/new?agent=${a.id}`}
                          tabIndex={open ? undefined : -1}
                          className="block rounded-md px-3 py-1.5 text-sm text-slate-400 hover:bg-white/5 hover:text-white"
                        >
                          {a.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
