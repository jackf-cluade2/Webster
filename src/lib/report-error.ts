// Sends server errors to Sentry when SENTRY_DSN is set, without the Sentry SDK.
// Only the error, the page path and the route go out: no cookies, headers, form data or customer details.

type Where = { path?: string; method?: string; route?: string; kind?: string };

function parseDsn(dsn: string) {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, "").split("/").pop();
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, dsn };
  } catch {
    return null;
  }
}

function frames(stack: string | undefined) {
  return (stack ?? "")
    .split("\n")
    .slice(1, 30)
    .map((l) => l.trim().replace(/^at\s+/, ""))
    .filter(Boolean)
    .reverse()
    .map((l) => {
      const m = l.match(/^(.*?)\s*\(?([^()]+?):(\d+):(\d+)\)?$/);
      return m ? { function: m[1] || "?", filename: m[2], lineno: Number(m[3]), colno: Number(m[4]) } : { function: l };
    });
}

export async function reportError(err: unknown, where: Where = {}) {
  const target = process.env.SENTRY_DSN ? parseDsn(process.env.SENTRY_DSN) : null;
  if (!target) return;
  const e = err instanceof Error ? err : new Error(String(err));
  const digest = typeof err === "object" && err && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  if (digest?.startsWith("NEXT_")) return; // redirects and not-found pages aren't errors
  const id = crypto.randomUUID().replace(/-/g, "");
  const event = {
    event_id: id,
    timestamp: Date.now() / 1000,
    platform: "node",
    level: "error",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    // Strip the query string: it can hold tokens or emails.
    transaction: where.route ?? where.path?.split("?")[0],
    tags: { method: where.method, kind: where.kind, digest },
    request: where.path ? { url: where.path.split("?")[0], method: where.method } : undefined,
    exception: { values: [{ type: e.name, value: e.message.slice(0, 1000), stacktrace: { frames: frames(e.stack) } }] },
  };
  const body = [JSON.stringify({ event_id: id, dsn: target.dsn, sent_at: new Date().toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify(event)].join("\n");
  try {
    await fetch(target.url, { method: "POST", headers: { "Content-Type": "application/x-sentry-envelope" }, body, signal: AbortSignal.timeout(3000) });
  } catch {
    // Never let error reporting break a request.
  }
}
