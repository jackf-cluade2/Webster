import "server-only";

// Customer sites are served by this same app:
//   - https://<app>/s/<slug>              always works
//   - https://<slug>.<SITES_ROOT_DOMAIN>  once a wildcard domain is set up
//   - https://<custom domain>             Advanced plan and up
// Custom domains are attached to the Vercel project through the Vercel API.

export function slugify(name: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "site";
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isValidDomain(domain: string) {
  return /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/.test(domain) && domain.length <= 253;
}

export function publicSiteUrl(slug: string, customDomain?: string | null) {
  if (customDomain) return `https://${customDomain}`;
  const root = process.env.SITES_ROOT_DOMAIN;
  if (root) return `https://${slug}.${root}`;
  return `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/s/${slug}`;
}

type VercelResult = { ok: true; verification?: unknown } | { ok: false; error: string };

async function vercel(path: string, init: RequestInit): Promise<VercelResult> {
  const token = process.env.VERCEL_API_TOKEN;
  const project = process.env.VERCEL_PROJECT_ID;
  if (!token || !project) return { ok: false, error: "Custom domains aren't set up yet (VERCEL_API_TOKEN / VERCEL_PROJECT_ID)." };
  const team = process.env.VERCEL_TEAM_ID ? `?teamId=${process.env.VERCEL_TEAM_ID}` : "";
  const res = await fetch(`https://api.vercel.com${path.replace(":project", project)}${team}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body?.error?.message ?? `Vercel error ${res.status}` };
  return { ok: true, verification: body?.verification };
}

/** Webster's own addresses can't be connected to a customer's site. */
export function isWebsterDomain(domain: string) {
  const app = process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).hostname.replace(/^www\./, "") : "";
  return [app, process.env.SITES_ROOT_DOMAIN?.toLowerCase()].some((own) => !!own && (domain === own || domain.endsWith(`.${own}`)));
}

/** Connects a domain, and its www. address too (people type both), which forwards to the main one. */
export async function attachDomain(domain: string) {
  const add = (body: object) => vercel("/v10/projects/:project/domains", { method: "POST", body: JSON.stringify(body) });
  const result = await add({ name: domain });
  if (result.ok) await add({ name: `www.${domain}`, redirect: domain, redirectStatusCode: 308 });
  return result;
}

export async function detachDomain(domain: string) {
  await removeDomain(`www.${domain}`);
  return removeDomain(domain);
}

function removeDomain(domain: string) {
  return vercel(`/v9/projects/:project/domains/${encodeURIComponent(domain)}`, { method: "DELETE" });
}
