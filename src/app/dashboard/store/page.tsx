import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { PlanGate, SitePicker } from "@/components/SitePicker";
import { SubmitButton } from "@/components/SubmitButton";
import { workableSites } from "@/lib/access";
import { loadMedia } from "@/lib/media";
import { CURRENCIES, DELIVERY_COUNTRIES, money, planHasStore, readStoreSettings } from "@/lib/store";
import { getStripe } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { deleteProduct, markOrder, saveProduct, saveStoreSettings, toggleFeature } from "./actions";

export const metadata = { title: "Online store · Webster" };
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
const when = (d: string) => new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

export default async function StorePage({ searchParams }: PageProps<"/dashboard/store">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/store");

  const sites = await workableSites(user.id);
  const db = createServiceClient();
  let { data: me } = await db.from("profiles").select("stripe_connect_id, stripe_connect_ready").eq("id", user.id).single();

  // Back from Stripe: check whether the setup is finished.
  if (me?.stripe_connect_id && !me.stripe_connect_ready && str(sp.connect)) {
    try {
      const a = await getStripe().accounts.retrieve(me.stripe_connect_id);
      const ready = !!(a.charges_enabled && a.details_submitted);
      await db.from("profiles").update({ stripe_connect_ready: ready }).eq("id", user.id);
      me = { ...me, stripe_connect_ready: ready };
    } catch (err) {
      console.error("Couldn't check Stripe account", err);
    }
  }

  const siteId = sites.find((s) => s.id === str(sp.site))?.id ?? sites[0]?.id;
  const site = siteId ? (await db.from("sites").select("*").eq("id", siteId).single()).data : null;
  const owner = site?.owner_id === user.id;

  return (
    <DashboardShell>
      <h1 className="text-3xl font-bold text-white">Online store</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Sell products right on your website. Customers pay by card, the money goes to your own Stripe account and is paid out to your bank. Webster takes no cut; Stripe&apos;s normal card fee applies.
      </p>
      <div className="mt-6"><Notice error={str(sp.error)} saved={str(sp.saved)} /></div>
      {!site ? (
        <p className={`${card} mt-6 text-slate-300`}>Create a site first, then come back to add your products. <Link href="/dashboard" className="text-emerald hover:underline">Go to My sites</Link></p>
      ) : (
        <StoreForSite site={site} sites={sites} owner={owner} me={me} />
      )}
    </DashboardShell>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
async function StoreForSite({ site, sites, owner, me }: { site: Record<string, any>; sites: { id: string; name: string }[]; owner: boolean; me: { stripe_connect_id: string | null; stripe_connect_ready: boolean } | null }) {
  const allowed = await planHasStore(site as { owner_id: string; billed_to: string | null });
  const db = createServiceClient();
  const [{ data: products }, { data: orders }, media, ownerProfile] = await Promise.all([
    db.from("products").select("*").eq("site_id", site.id).order("sort").order("created_at"),
    db.from("orders").select("*").eq("site_id", site.id).order("created_at", { ascending: false }).limit(50),
    loadMedia(site.id),
    owner ? Promise.resolve(me) : db.from("profiles").select("stripe_connect_id, stripe_connect_ready").eq("id", site.owner_id).single().then((r) => r.data),
  ]);
  const photos = media.filter((m) => m.kind === "photo");
  const ready = !!ownerProfile?.stripe_connect_ready;
  const how = readStoreSettings(site.store_settings);

  const productFields = (p?: Record<string, string | number | boolean | null>) => (
    <>
      <input type="hidden" name="site_id" value={site.id} />
      {p && <input type="hidden" name="product_id" value={String(p.id)} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem_6rem]">
        <label className="block text-sm text-slate-300">Name<input name="name" required defaultValue={String(p?.name ?? "")} placeholder="Sourdough loaf" className={input} /></label>
        <label className="block text-sm text-slate-300">Price<input name="price" required inputMode="decimal" defaultValue={p ? (Number(p.price_cents) / 100).toFixed(2) : ""} placeholder="8.50" className={input} /></label>
        <label className="block text-sm text-slate-300">Currency
          <select name="currency" defaultValue={String(p?.currency ?? "usd")} className={input}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm text-slate-300">Description (optional)<textarea name="description" rows={2} defaultValue={String(p?.description ?? "")} placeholder="Baked fresh every morning with a 48-hour ferment." className={input} /></label>
      <label className="block text-sm text-slate-300">Photo
        <select name="image_url" defaultValue={String(p?.image_url ?? "")} className={input}>
          <option value="">No photo</option>
          {photos.map((m) => <option key={m.id} value={m.url}>{m.label || "Uploaded photo"}</option>)}
          {p?.image_url && !photos.some((m) => m.url === p.image_url) && <option value={String(p.image_url)}>Current photo</option>}
        </select>
        <span className="mt-1 block text-xs text-slate-400">Upload photos on <Link href={`/dashboard/sites/${site.id}#photos`} className="text-emerald hover:underline">the site&apos;s page</Link>, then pick one here.</span>
      </label>
      {p && (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" name="active" value="on" defaultChecked={p.active !== false} className="accent-emerald" />
          <input type="hidden" name="active" value="off" />
          Show on my site
        </label>
      )}
    </>
  );

  return (
    <>
      <SitePicker sites={sites} current={site.id} base="/dashboard/store" />
      {!allowed ? (
        <PlanGate what="The online store and bookings" />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <section className={card} id="products">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-white">Products on {site.name}</h2>
                <span className="text-sm text-slate-400">{products?.length ?? 0} {products?.length === 1 ? "product" : "products"}</span>
              </div>
              <ul className="mt-4 space-y-3">
                {(products ?? []).map((p) => (
                  <li key={p.id} className="rounded-xl border border-white/10 bg-obsidian/40" data-product-row>
                    <details>
                      <summary className="flex cursor-pointer list-none items-center gap-4 p-3">
                        {p.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- owner's uploaded photo
                          <img src={p.image_url} alt="" className="h-14 w-14 rounded-lg object-cover" />
                        ) : (
                          <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/5 text-xs text-slate-400">No photo</span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-white">{p.name}</span>
                          <span className="text-sm text-slate-400">{money(p.price_cents, p.currency)}{!p.active && " · Hidden"}</span>
                        </span>
                        <span className="text-sm text-emerald">Edit</span>
                      </summary>
                      <div className="border-t border-white/10 p-4">
                        <form action={saveProduct} className="space-y-3">
                          {productFields(p)}
                          <SubmitButton pendingText="Saving…" className={primaryBtn}>Save product</SubmitButton>
                        </form>
                        <form action={deleteProduct} className="mt-3">
                          <input type="hidden" name="site_id" value={site.id} />
                          <input type="hidden" name="product_id" value={p.id} />
                          <button className="text-sm text-red-300 hover:underline">Delete this product</button>
                        </form>
                      </div>
                    </details>
                  </li>
                ))}
                {!products?.length && <li className="text-sm text-slate-400">No products yet. Add your first one below.</li>}
              </ul>
              <form action={saveProduct} className="mt-6 space-y-3 border-t border-white/10 pt-5">
                <h3 className="font-semibold text-white">Add a product</h3>
                {productFields()}
                <SubmitButton pendingText="Adding…" className={primaryBtn}>Add product</SubmitButton>
              </form>
            </section>

            <section className={card} id="fulfillment">
              <h2 className="text-xl font-semibold text-white">Pickup and delivery</h2>
              <p className="mt-1 text-sm text-slate-400">Customers choose at checkout. Delivery orders ask for their address and phone number, and every order emails you right away with what to do.</p>
              <form action={saveStoreSettings} className="mt-4 space-y-4">
                <input type="hidden" name="site_id" value={site.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <fieldset className="space-y-2 rounded-xl border border-white/10 p-4">
                    <label className="flex items-center gap-2 font-medium text-white"><input type="checkbox" name="pickup" defaultChecked={how.pickup} className="accent-emerald" /> Pickup</label>
                    <label className="block text-sm text-slate-300">Where and when (shown at checkout)<input name="pickup_note" defaultValue={how.pickup_note} placeholder="12 Main St, ready in 30 minutes" className={input} /></label>
                  </fieldset>
                  <fieldset className="space-y-2 rounded-xl border border-white/10 p-4">
                    <label className="flex items-center gap-2 font-medium text-white"><input type="checkbox" name="delivery" defaultChecked={how.delivery} className="accent-emerald" /> Delivery</label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-sm text-slate-300">Fee<input name="delivery_fee" inputMode="decimal" defaultValue={(how.delivery_fee_cents / 100).toFixed(2)} className={input} /></label>
                      <label className="block text-sm text-slate-300">Country
                        <select name="delivery_country" defaultValue={how.delivery_country} className={input}>{DELIVERY_COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select>
                      </label>
                    </div>
                    <label className="block text-sm text-slate-300">Area and timing (shown at checkout)<input name="delivery_note" defaultValue={how.delivery_note} placeholder="Within 5 miles, same day" className={input} /></label>
                  </fieldset>
                </div>
                <SubmitButton pendingText="Saving…" className={primaryBtn}>Save pickup and delivery</SubmitButton>
              </form>
            </section>

            <section className={card} id="orders">
              <h2 className="text-xl font-semibold text-white">Orders</h2>
              {orders?.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="stack w-full text-left text-sm">
                    <thead className="text-slate-400">
                      <tr><th className="py-2 pr-4 font-medium">When</th><th className="py-2 pr-4 font-medium">Customer</th><th className="py-2 pr-4 font-medium">Item</th><th className="py-2 pr-4 font-medium">Paid</th><th className="py-2 font-medium">Status</th></tr>
                    </thead>
                    <tbody className="text-slate-200">
                      {orders.map((o) => (
                        <tr key={o.id} className="border-t border-white/5" data-order-row>
                          <td data-label="When" className="py-2 pr-4 whitespace-nowrap">{when(o.created_at)}</td>
                          <td data-label="Customer" className="py-2 pr-4">{o.customer_name || "—"}<span className="block text-xs text-slate-400">{o.customer_email}</span>{o.customer_phone && <a href={`tel:${o.customer_phone}`} className="block text-xs text-emerald hover:underline">{o.customer_phone}</a>}</td>
                          <td data-label="Item" className="py-2 pr-4">
                            {o.quantity} × {o.product_name}
                            {o.fulfillment && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${o.fulfillment === "delivery" ? "bg-sky-400/15 text-sky-200" : "bg-white/10 text-slate-200"}`}>{o.fulfillment === "delivery" ? "Delivery" : "Pickup"}</span>}
                            {o.delivery_address && <span className="block text-xs text-slate-400">{o.delivery_address}</span>}
                          </td>
                          <td data-label="Paid" className="py-2 pr-4">{money(o.amount_cents, o.currency)}</td>
                          <td data-label="Status" className="py-2">
                            <form action={markOrder} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="site_id" value={site.id} />
                              <input type="hidden" name="order_id" value={o.id} />
                              <input type="hidden" name="status" value={o.status === "fulfilled" ? "paid" : "fulfilled"} />
                              <span className={o.status === "fulfilled" ? "text-emerald" : "text-amber-200"}>{o.status === "fulfilled" ? (o.fulfillment === "pickup" ? "Picked up" : o.fulfillment === "delivery" ? "Delivered" : "Sent") : o.fulfillment === "pickup" ? "To get ready" : o.fulfillment === "delivery" ? "To deliver" : "To send"}</span>
                              <button className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5">{o.status === "fulfilled" ? "Undo" : o.fulfillment === "pickup" ? "Mark picked up" : o.fulfillment === "delivery" ? "Mark delivered" : "Mark sent"}</button>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-400">No orders yet. When someone buys, you&apos;ll get an email and the order shows here and in your leads inbox.</p>
              )}
            </section>
          </div>

          <div className="space-y-6">
            <section className={card}>
              <h2 className="font-semibold text-white">1. Get paid</h2>
              {ready ? (
                <>
                  <p className="mt-2 text-sm text-emerald">Payouts are on. Card payments go to your Stripe account.</p>
                  {owner && (
                    <form action="/api/store/connect" method="post" className="mt-3">
                      <input type="hidden" name="action" value="dashboard" />
                      <button className={ghostBtn}>Open my Stripe account</button>
                    </form>
                  )}
                </>
              ) : owner ? (
                <>
                  <p className="mt-2 text-sm text-slate-300">
                    {me?.stripe_connect_id ? "Your Stripe setup isn't finished yet." : "Connect a free Stripe account so customers' payments reach your bank."} It takes about 5 minutes.
                  </p>
                  <form action="/api/store/connect" method="post" className="mt-3">
                    <input type="hidden" name="action" value="setup" />
                    <SubmitButton pendingText="Opening Stripe…" className={primaryBtn}>{me?.stripe_connect_id ? "Finish Stripe setup" : "Set up payouts"}</SubmitButton>
                  </form>
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-300">The site&apos;s owner needs to connect their Stripe account here before the store can take payments.</p>
              )}
            </section>

            <section className={card}>
              <h2 className="font-semibold text-white">2. Show the store on your site</h2>
              <p className="mt-2 text-sm text-slate-300">
                {site.store_enabled
                  ? "The store is on. Your site has a Shop page with your live products and Buy buttons."
                  : "Turn it on and your agent adds a Shop page with your products the next time you update the site."}
              </p>
              <form action={toggleFeature} className="mt-3">
                <input type="hidden" name="site_id" value={site.id} />
                <input type="hidden" name="feature" value="store" />
                <input type="hidden" name="on" value={site.store_enabled ? "0" : "1"} />
                <SubmitButton pendingText="Saving…" className={site.store_enabled ? ghostBtn : primaryBtn}>{site.store_enabled ? "Turn the store off" : "Turn the store on"}</SubmitButton>
              </form>
              {site.store_enabled && !(site.html ?? "").includes("data-webster-store") && (
                <Link href={`/dashboard/sites/${site.id}`} className="mt-3 block text-sm text-emerald hover:underline">Update the site to add the Shop page →</Link>
              )}
              {!ready && site.store_enabled && <p className="mt-3 text-xs text-amber-200">Products show on your site once payouts are set up.</p>}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
