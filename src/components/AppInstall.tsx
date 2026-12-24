"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

// "Add Webster to your Home Screen" directions, and the notifications switch.
// On iPhone the app is installed from Safari's Share menu, and notifications only work
// once Webster is opened from the Home Screen (iOS 16.4 or later).

type Platform = "ios" | "android" | "desktop";
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}
function useInstallPrompt() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => deferred,
    () => null,
  );
}

function detect(): { platform: Platform; installed: boolean; safari: boolean } {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return { platform: ios ? "ios" : android ? "android" : "desktop", installed, safari };
}

function useDevice() {
  const [d, setD] = useState<ReturnType<typeof detect> | null>(null);
  useEffect(() => {
    // Read after mount so the server render and the first client render match.
    const t = setTimeout(() => setD(detect()), 0);
    return () => clearTimeout(t);
  }, []);
  return d;
}

/** Registers the service worker on Webster's own pages (it shows notifications). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" aria-label="Share" className="inline h-5 w-5 fill-none stroke-current stroke-2 align-[-4px]" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);
const PlusIcon = () => (
  <svg viewBox="0 0 24 24" aria-label="Add" className="inline h-5 w-5 fill-none stroke-current stroke-2 align-[-4px]" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);
const DotsIcon = () => (
  <svg viewBox="0 0 24 24" aria-label="Menu" className="inline h-5 w-5 fill-current align-[-4px]">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
);

const STEPS: Record<Platform, { title: string; steps: React.ReactNode[] }> = {
  ios: {
    title: "iPhone and iPad",
    steps: [
      <>Open Webster in <strong className="text-white">Safari</strong> and tap the Share button <ShareIcon /> at the bottom of the screen.</>,
      <>Scroll down and tap <strong className="text-white">Add to Home Screen</strong> <PlusIcon />.</>,
      <>Tap <strong className="text-white">Add</strong>. Webster is now on your Home Screen with its own icon.</>,
      <>Open Webster from the icon and turn on notifications to hear about new bookings and orders.</>,
    ],
  },
  android: {
    title: "Android",
    steps: [
      <>Open Webster in <strong className="text-white">Chrome</strong> and tap the menu <DotsIcon /> in the top corner.</>,
      <>Tap <strong className="text-white">Add to Home screen</strong> (or <strong className="text-white">Install app</strong>).</>,
      <>Tap <strong className="text-white">Install</strong>. Webster is now on your Home Screen with its own icon.</>,
      <>Open Webster from the icon and turn on notifications to hear about new bookings and orders.</>,
    ],
  },
  desktop: {
    title: "Computer",
    steps: [
      <>In Chrome or Edge, click the install icon at the right end of the address bar. In Safari on a Mac, choose <strong className="text-white">File, Add to Dock</strong>.</>,
      <>Click <strong className="text-white">Install</strong>. Webster opens in its own window, like any other app.</>,
      <>Turn on notifications in Settings to hear about new bookings and orders.</>,
    ],
  },
};

function Steps({ platform }: { platform: Platform }) {
  return (
    <ol className="space-y-3">
      {STEPS[platform].steps.map((s, i) => (
        <li key={i} className="flex gap-3 text-slate-300">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald/15 text-sm font-semibold text-emerald">{i + 1}</span>
          <span className="pt-0.5">{s}</span>
        </li>
      ))}
    </ol>
  );
}

function InstallButton({ label = "Install Webster" }: { label?: string }) {
  const prompt = useInstallPrompt();
  if (!prompt) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        await prompt.prompt();
        await prompt.userChoice.catch(() => null);
        deferred = null;
        listeners.forEach((l) => l());
      }}
      className="rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark"
    >
      {label}
    </button>
  );
}

const AppIcon = ({ className = "h-16 w-16" }: { className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/icons/apple-touch-icon.png" alt="Webster app icon" className={`${className} rounded-[22%] shadow-lg shadow-emerald/10 ring-1 ring-white/10`} />
);

/**
 * Directions after someone buys a plan (and on the dashboard until they install it).
 * `welcome` shows it big right after checkout; otherwise it's a small card they can close.
 */
export function InstallBanner({ welcome = false }: { welcome?: boolean }) {
  const d = useDevice();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setHidden(!welcome && localStorage.getItem("webster-install-hidden") === "1"), 0);
    return () => clearTimeout(t);
  }, [welcome]);
  if (!d || d.installed || hidden) return null;
  return (
    <section data-testid="install-banner" className={`mb-8 rounded-2xl border ${welcome ? "p-6" : "p-5"} ${welcome ? "border-emerald/50 bg-emerald/5" : "border-white/10 bg-charcoal/60"}`}>
      <div className="flex items-start gap-4">
        <AppIcon className={`${welcome ? "h-14 w-14" : "h-11 w-11"} shrink-0`} />
        <div className="min-w-0 flex-1">
          <h2 className={`${welcome ? "text-xl" : ""} font-semibold text-white`}>{welcome ? "One more step: put Webster on your Home Screen" : "Get the Webster app"}</h2>
          <p className={`mt-1 text-slate-400 ${welcome ? "" : "text-sm"}`}>
            {welcome
              ? "It gets the Webster icon, opens full-screen like a real app, and pings you the moment someone books or buys. It's free and takes 10 seconds."
              : "Get a ping the moment someone books or buys. Free, takes 10 seconds."}
          </p>
        </div>
        {!welcome && (
          <button
            type="button"
            aria-label="Close"
            onClick={() => {
              localStorage.setItem("webster-install-hidden", "1");
              setHidden(true);
            }}
            className="rounded-full p-1 text-slate-500 hover:bg-white/5 hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current stroke-2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      <details open={welcome} className="mt-4">
        <summary className={welcome ? "hidden" : "w-fit text-sm font-medium text-emerald hover:underline"}>Show me how</summary>
        <div className="mt-4">
        {d.platform === "ios" && !d.safari && (
          <p className="mb-3 rounded-lg bg-white/5 p-3 text-sm text-slate-300">On iPhone, open this page in Safari first, then follow these steps.</p>
        )}
        <p className="mb-3 text-sm font-medium uppercase tracking-widest text-emerald">{STEPS[d.platform].title}</p>
        <Steps platform={d.platform} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <InstallButton />
          <a href="/app" className="text-sm text-emerald hover:underline">
            Directions for other devices
          </a>
        </div>
        </div>
      </details>
    </section>
  );
}

/** The full directions for every device, on the landing page and /app. The visitor's own device comes first. */
export function InstallGuide() {
  const d = useDevice();
  const order: Platform[] = d?.platform === "android" ? ["android", "ios", "desktop"] : ["ios", "android", "desktop"];
  return (
    <div>
      {d?.installed && (
        <p className="mb-6 rounded-lg bg-emerald/10 p-3 text-center text-emerald">You&apos;re using the Webster app. You&apos;re all set.</p>
      )}
      <div className="grid gap-6 md:grid-cols-3">
        {order.map((p) => (
          <div key={p} className={`reveal rounded-2xl border p-6 ${d?.platform === p ? "border-emerald bg-charcoal" : "border-white/10 bg-charcoal/40"}`}>
            <h3 className={`text-lg font-semibold ${d?.platform === p ? "text-emerald" : "text-white"}`}>
              {STEPS[p].title}
              {d?.platform === p && <span className="ml-2 rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium">Your device</span>}
            </h3>
            <div className="mt-4">
              <Steps platform={p} />
            </div>
            {d?.platform === p && (
              <div className="mt-4">
                <InstallButton />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function b64ToBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

type PushState = "loading" | "unsupported" | "needs-install" | "old-ios" | "denied" | "off" | "on" | "no-server";

/** Settings: turn notifications for new bookings and orders on or off for this device, and send a test. */
export function NotificationSettings({ vapidKey }: { vapidKey: string }) {
  const d = useDevice();
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!d) return;
    let stop = false;
    (async () => {
      let next: PushState;
      if (!vapidKey) next = "no-server";
      else if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone only offers notifications to web apps opened from the Home Screen.
        next = d.platform === "ios" ? (d.installed ? "old-ios" : "needs-install") : "unsupported";
      } else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        const sub = await reg.pushManager.getSubscription();
        next = sub ? "on" : "off";
      }
      if (!stop) setState(next);
    })().catch(() => !stop && setState("unsupported"));
    return () => {
      stop = true;
    };
  }, [d, vapidKey]);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
      const device = d?.platform === "ios" ? "iPhone or iPad" : d?.platform === "android" ? "Android phone" : "Computer";
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...sub.toJSON(), device }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't turn on notifications.");
      setState("on");
      setMsg({ ok: true, text: "Notifications are on for this device." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || "Couldn't turn on notifications. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off");
      setMsg({ ok: true, text: "Notifications are off for this device." });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/push/test", { method: "POST" });
    const j = await res.json().catch(() => ({}));
    setMsg(res.ok ? { ok: true, text: "Sent. It should pop up in a few seconds." } : { ok: false, text: j.error ?? "Couldn't send a test." });
    setBusy(false);
  }

  const btn = "rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark disabled:opacity-60";
  const ghost = "rounded-full border border-white/15 px-5 py-2 text-white transition hover:bg-white/5 disabled:opacity-60";
  return (
    <div data-testid="notifications" data-state={state}>
      <ul className="space-y-1 text-sm text-slate-400">
        <li>
          <span className="text-emerald">✓</span> New bookings, reservations and call requests
        </li>
        <li>
          <span className="text-emerald">✓</span> New store orders (pickup and delivery)
        </li>
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {state === "loading" && <p className="text-slate-500">Checking this device…</p>}
        {state === "off" && (
          <button type="button" onClick={turnOn} disabled={busy} className={btn}>
            {busy ? "Turning on…" : "Turn on notifications"}
          </button>
        )}
        {state === "on" && (
          <>
            <span className="rounded-full bg-emerald/15 px-3 py-1 text-sm font-medium text-emerald">On for this device</span>
            <button type="button" onClick={test} disabled={busy} className={btn}>
              Send a test notification
            </button>
            <button type="button" onClick={turnOff} disabled={busy} className={ghost}>
              Turn off
            </button>
          </>
        )}
        {state === "needs-install" && (
          <p className="text-slate-300">
            On iPhone, notifications work once Webster is on your Home Screen. Tap Share <ShareIcon />, then <strong className="text-white">Add to Home Screen</strong>, then open Webster from the icon and come back here.
          </p>
        )}
        {state === "old-ios" && <p className="text-slate-300">Notifications need iOS 16.4 or later. Update your iPhone in Settings, General, Software Update.</p>}
        {state === "denied" && (
          <p className="text-slate-300">
            Notifications are blocked for Webster on this device. {d?.platform === "ios" ? "Turn them on in your iPhone's Settings, Notifications, Webster." : "Allow them in your browser's site settings, then reload this page."}
          </p>
        )}
        {state === "unsupported" && <p className="text-slate-300">This browser can&apos;t show notifications. Try Chrome, Edge, Firefox or Safari.</p>}
        {state === "no-server" && <p className="text-slate-300">Notifications aren&apos;t switched on for Webster yet. You&apos;ll still get an email for every booking and order.</p>}
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}
