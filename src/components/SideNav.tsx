"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SKILLS } from "@/lib/team";

// The app's left sidebar. On phones it becomes a scrollable row under the header.

const ICONS: Record<string, React.ReactNode> = {
  sites: <path d="M3 5h18v14H3zM3 9h18M7 7h.01" />,
  team: <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 3-5 6-5s6 2 6 5m0-5c1-.6 1.8-.8 3-.8 2.6 0 5 1.8 5 4.8" />,
  clients: <path d="M4 20V8l8-4 8 4v12M9 20v-6h6v6" />,
  preview: <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  ownership: <path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3" />,
  billing: <path d="M3 6h18v12H3zM3 10h18M7 15h4" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
  help: <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" />,
  plans: <path d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />,
  growth: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  leads: <path d="M4 4h16v12H5.2L4 17.2zM8 9h8M8 12h5" />,
  store: <path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" />,
  bookings: <path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3" />,
  domains: <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2c2.8 3 4 6.5 4 10s-1.2 7-4 10c-2.8-3-4-6.5-4-10s1.2-7 4-10z" />,
  customers: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11h5M19.5 8.5v5" />,
};

const GROUPS = [
  {
    label: "Build",
    items: [
      { href: "/dashboard", label: "My sites", icon: "sites", exact: true },
      { href: "/dashboard/agents", label: "AI agent", icon: "team" },
      { href: "/dashboard/store", label: "Online store", icon: "store" },
      { href: "/dashboard/bookings", label: "Bookings", icon: "bookings" },
      { href: "/dashboard/domains", label: "Domains", icon: "domains" },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/dashboard/growth", label: "Growth", icon: "growth" },
      { href: "/dashboard/leads", label: "Leads", icon: "leads" },
      { href: "/dashboard/customers", label: "Customers", icon: "customers" },
      { href: "/dashboard/clients", label: "Clients", icon: "clients" },
      { href: "/preview", label: "Free preview", icon: "preview" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/account#ownership", label: "Website ownership", icon: "ownership" },
      { href: "/dashboard/account", label: "Billing", icon: "billing", exact: true },
      { href: "/pricing", label: "Plans", icon: "plans" },
      { href: "/dashboard/settings", label: "Settings", icon: "settings" },
      { href: "/help", label: "Help center", icon: "help" },
    ],
  },
];

export function SideNav({ agentName }: { agentName?: string | null }) {
  const path = usePathname();
  const params = useSearchParams();
  const inAgent = path.startsWith("/dashboard/agents");
  const currentSkill = inAgent ? params.get("skill") : null;
  const [agentOpen, setAgentOpen] = useState(inAgent);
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
            const active = isActive(it.href, it.exact) || (it.href === "/dashboard" && (path.startsWith("/dashboard/sites") || path === "/dashboard/new"));
            const link = (
              <Link
                key={it.href}
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition md:py-1.5 ${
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
            // The AI agent slides open: the agent itself first, then each of its skills.
            const open = agentOpen || inAgent;
            const sub = (href: string, label: string, on: boolean) => (
              <li key={href}>
                <Link
                  href={href}
                  tabIndex={open ? undefined : -1}
                  aria-current={on ? "page" : undefined}
                  className={`block rounded-md px-3 py-1.5 text-sm ${on ? "font-medium text-emerald" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                >
                  {label}
                </Link>
              </li>
            );
            return (
              <div key={it.href} className="flex shrink-0 gap-1 md:block">
                <div className="flex items-center">
                  <div className="flex-1">{link}</div>
                  <button
                    type="button"
                    onClick={() => setAgentOpen(!open)}
                    aria-expanded={open}
                    aria-controls="agent-skills"
                    aria-label={open ? "Hide skills" : "Show skills"}
                    className="hidden rounded-md p-2 text-slate-400 hover:bg-white/5 hover:text-white md:block"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 fill-none stroke-current stroke-2 transition-transform ${open ? "rotate-90" : ""}`}>
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
                <div
                  id="agent-skills"
                  className={`hidden overflow-hidden transition-all duration-300 md:grid ${open ? "md:grid-rows-[1fr] md:opacity-100" : "md:grid-rows-[0fr] md:opacity-0"}`}
                >
                  <ul className="ml-5 min-h-0 border-l border-white/10 pl-2">
                    {sub("/dashboard/agents", agentName ? `${agentName} (all skills)` : "All skills", inAgent && path === "/dashboard/agents" && !currentSkill)}
                    {SKILLS.map((s) => sub(`/dashboard/agents?skill=${s.id}`, s.label, currentSkill === s.id))}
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
