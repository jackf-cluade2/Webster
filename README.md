# Webster

Webster builds websites for business owners with an AI agent, then refreshes them every month.

**Stack:** Next.js 16 (App Router) · Supabase (auth + Postgres) · Stripe (billing) · Claude API (the agent) · Vercel (hosting + cron)

## What's here

| Area | Where |
| --- | --- |
| Landing page, pricing | `src/app/page.tsx`, `src/app/pricing`, `src/lib/plans.ts` (all prices live here) |
| Sign up / sign in | `src/app/login`, `src/app/auth/callback`, `src/proxy.ts` |
| Dashboard: sites, agent name | `src/app/dashboard` |
| AI agent (build + refresh) | `src/lib/agent.ts`, `src/app/api/sites/[id]/build` |
| Design rules the agent follows | `src/lib/site-design.ts` (see real results with `scripts/site-quality`) |
| Animations the agent can build | `src/lib/motion.ts` (see them all with `scripts/site-quality/motion.mts`) |
| Monthly refresh job | `src/app/api/cron/monthly-refresh`, `vercel.json` |
| Payments | `src/app/api/checkout`, `src/app/api/stripe/webhook` |
| Hosting customer sites | `src/app/s/[slug]`, `src/app/hosted/[host]`, `src/lib/domains.ts` |
| Website ownership (handovers) | `src/lib/transfers.ts`, `src/app/dashboard/account` (Website ownership), `src/app/transfer/[token]` |
| Legal pages | `src/content/legal.ts`; company details come from settings (`src/lib/legal-details.ts`) |
| Checkout tick boxes (auto-renewal, start now) | `src/app/checkout/[plan]`, `src/lib/consent.ts` |
| Billing and settings: cancel plan, refund request, export | `src/app/dashboard/account`, `src/app/api/account/export` |
| Customer emails and reminders | `src/lib/emails.ts`, `src/app/api/cron/reminders` |
| Database schema | `supabase/migrations` (run them all, in order) |

## Plans

| Plan | Price | Sites | Billing |
| --- | --- | --- | --- |
| Standard | $36 | 1–24, then $5/month each | Monthly subscription, 3-day free trial (card up front, charged day 4) |
| Advanced | $192 | 1–48, then $5/month each | One payment, 6 months, custom domain + growth report |
| Professional | $348 | 1–96, then $5/month each | One payment, 12 months, white-label, store/bookings, quarterly redesign |
| Webster Unlimited | $650 | 10, then $25/month per 10 more | One payment, 12 months. Most required for agencies (store and cold-calling agencies): Claude + GPT-6.3 Astra, 100 previews a day, client tools, white-label |

Every plan has unlimited AI requests under fair use (no packs, no counters shown to customers). AI cost per account is logged in `ai_usage`; bursts of agent requests are slowed down (not blocked), and staff listed in `ADMIN_EMAILS` see it at `/dashboard/admin`.

## Growth tools

- **Monthly results report** (`/api/cron/monthly-reports`, daily, idempotent): per site, emailed and shown on the site page; white-label on Professional/Unlimited; agency roll-up; weekly "do this next" tip on `/dashboard/growth`.
- **Visits and leads:** published sites get a small script (see `src/lib/serve-site.ts`) that counts visits (`/api/t`) and sends forms with `data-lead` to `/api/leads/<site>`, which saves the lead, emails the owner and replies to the visitor. Leads inbox at `/dashboard/leads` with Google review requests.
- **Brand kit** per site, fed to the agent on every build, refresh and skill request.

## Run it locally

1. `npm install`
2. Create a Supabase project, then run every file in `supabase/migrations` in its SQL editor, in number order (0001 to 0009).
3. In Stripe (test mode) create four products: Standard as a **recurring monthly** $36 price, the other three as **one-time** prices. Copy the price IDs.
4. `cp .env.example .env.local` and fill in the values.
5. Forward Stripe webhooks while developing: `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put the printed secret in `STRIPE_WEBHOOK_SECRET`.
6. `npm run dev` and open http://localhost:3000.

## Going live

Open `/dashboard/admin` as staff (`ADMIN_EMAILS`): **Ready to launch?** lists every setting that is missing and checks each Stripe price against the plan. It can't see these, so do them by hand:

1. **Supabase > Authentication > URL Configuration**: set the Site URL to the real address and add `https://<your domain>/auth/callback**` to the redirect URLs.
2. **Supabase > Authentication > SMTP**: send through Resend. Supabase's built-in email is for testing only and sends just a few emails an hour.
3. **Emails from Supabase** (Authentication > Email Templates). Links in this form work on any device; the standard ones only work in the browser that asked for them.
   - Confirm signup: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`
   - Reset password: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`
4. **Stripe webhook** at `/api/stripe/webhook`: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`. Add the second, Connected-accounts webhook described under Online store.
5. **Stripe > Settings > Billing > Customer portal**: switch it on, or "Update card and see receipts" fails. Let customers update their billing address, because sales tax depends on it.
6. **Stripe > Settings > Tax**: enter the business address, pick "Software as a service (SaaS)" as the default product type, and have tax added on top of prices. Checkout fails until this is done. Then add each state or country where the business is registered for sales tax under **Tax > Registrations**; Stripe collects nothing anywhere else.
7. **Claude and OpenAI**: set a monthly spending limit in each console.

## How customer sites are hosted

Every site is stored as one HTML bundle: the home page first, then each extra page after a `<!-- webster:page /about -->` marker (`src/lib/pages.ts`). It is served by this app:

- `/s/<slug>` and `/s/<slug>/<page>` always work.
- `<slug>.<SITES_ROOT_DOMAIN>` works once a wildcard domain points at the Vercel project.
- Custom domains (Advanced and up) are added to the Vercel project through its API; the customer then points DNS at Vercel.

Pages are served with a CSP sandbox so a site's scripts can't touch Webster's own cookies.

## Photos, pages, store and bookings

- **Photos and logo**: owners upload straight to the public Supabase Storage bucket `site-media` (8 MB, JPG/PNG/WebP/GIF, 60 per site). The agent gets each photo's URL and the owner's description.
- **Pages**: About, Services, Gallery, Contact and FAQ, picked per site. Shop and Book pages are added when the store or bookings are on.
- **Online store** (Professional and Unlimited): products in `products`, payments are direct charges on the owner's own (Standard) Stripe account, so the owner gets the money and pays Stripe's card fee, and Webster takes no cut. Enable Connect in the Stripe dashboard and add a Connected-accounts webhook for `account.updated`, `account.application.deauthorized`, `checkout.session.completed` and `checkout.session.async_payment_succeeded` (secret in `STRIPE_CONNECT_WEBHOOK_SECRET`).
- **Bookings** (Professional and Unlimited): services, weekly hours and time zone per site; customers only see free times; double bookings are blocked by a unique index.
- Customer sites mark where these go with `<div data-webster-store>` and `<div data-webster-booking>`; the served page fills them in.

## Quarterly redesign

On Professional and Unlimited, the monthly cron makes a brand-new design instead of a refresh once 90 days have passed (`src/lib/redesign.ts`), and owners can ask for it early from the site page when it is due. Like a refresh, it waits for the owner to publish it.

## Monitoring

- `SENTRY_DSN` sends every server error to Sentry (`src/instrumentation.ts`, no SDK, no cookies or form data sent).
- `/api/health` returns 200 when the app can reach its database, for an uptime monitor.
- `.github/workflows/ci.yml` runs lint, type check, an audit, the build and the full end-to-end test run on every pull request.
- `/dashboard/admin` shows each account's AI cost and the average cost per kind of job. `WEBSTER_AGENT_EFFORT` (low to max) trades quality for cost.

## Monthly refresh

Vercel Cron calls `/api/cron/monthly-refresh` every hour. It prepares a refresh for up to 5 live sites that haven't been refreshed in 30 days and whose owner's plan is still active. The refresh is saved as a draft and the owner gets an email; nothing goes live until they press **Publish refresh**. Every published version is saved, so owners can restore an older one.

## One AI agent with skills

Every customer has one AI agent under the name they give it. Besides building and refreshing websites, it has
skills it switches to on its own when a request needs them: ads, scripts, marketing and SEO (plus growth packs that
mix them). The page at `/dashboard/agents` has one ask box with ready-made tasks grouped by skill, a tone picker and
one-click follow-ups ("Shorter", "More versions"), so nobody has to write a long prompt. Each answer shows which
skills the agent used. Skills and their prompts live in `src/lib/team.ts`.

Models: Claude (`claude-opus-5-5`) runs at `high` effort on every plan (`medium` for small site edits, so they finish sooner). On Webster Unlimited only (`mixedModels` in `plans.ts`), when `OPENAI_API_KEY` is set, OpenAI's
GPT-6.3 Astra (`gpt-6.3-astra`, reasoning effort `high`) drafts each skill request at the same time, and Claude merges
the two drafts into one reply, so customers still see one agent. If GPT is off or fails, Claude answers alone. A
Claude refusal is final; the app never retries a refused request on GPT. Website builds and refreshes are written by Claude only.
When `OPENAI_API_KEY` is set, a new site whose owner uploaded fewer than 3 photos also gets four photo-style 4K pictures (`src/lib/pictures.ts`,
about $0.40 per site). They are saved with the owner's photos, labelled "AI picture"; `WEBSTER_IMAGE_MODEL=off` turns them off.
Every plan has unlimited agent requests under fair use; see `spendOneRequest` in `src/app/dashboard/agents/actions.ts` for the burst slow-down.

## Agency tools (Webster Unlimited is the plan made for agencies)

- **Free AI preview** (`/preview`, and the Clients page): rebuilds any public website from its address. Only public
  http(s) addresses are fetched (private networks are blocked, redirects re-checked, size and time capped). Daily
  limits per plan (`previewsPerDay`), 2 a day without an account. Unclaimed previews are deleted after 30 days.
- **Keep access after handover**: the sender can keep working on a site after the client accepts. The client owns it
  and can remove that access any time. Helpers can update and publish refreshes, but can't delete, change the domain
  or hand the site over.
- **Who pays**: on handover, the client pays (default) or the sender keeps paying (`sites.billed_to`). The sender can
  stop paying any time from Clients; the client is emailed.
- **Monthly check-ins**: `/dashboard/clients` lists client sites with check-in status and notes. The reminders job
  emails a monthly "time to check in" list, and agencies hear when a client's refresh is ready.

## Legal and compliance features

These match the draft Terms, Privacy and Refund policies:

- Sign-up requires agreeing to the Terms and Privacy Policy; the time and version are stored in `consents`.
- Checkout asks for an auto-renewal tick box (Standard) and an EU/UK "start now" tick box (all plans). The exact wording, time, IP and browser are stored in `consents`. Keep these records for at least 3 years.
- Stripe Checkout repeats the price and renewal terms above the pay button.
- A purchase confirmation email is sent after payment.
- **Billing > Cancel plan** cancels online in one step. **Billing > Request a refund** logs the request and emails support.
- `/api/cron/reminders` (hourly) emails a reminder 24 hours before a trial ends and 14 days before a one-time plan ends. Hourly cron needs a Vercel Pro plan.
- **Website ownership** in Billing and settings: hand one or many sites to a client's email with a personal note. The client sees a live preview, then accepts (creating a free account if needed) or declines. Links last 7 days, the client gets a reminder 2 days before, and the sender can resend or cancel any time. Pages, version history and domain move with no downtime, and both sides get a receipt.
- **Settings > Your data** downloads all of a customer's data as JSON, or deletes the account: billing is stopped first, then the sites, files and customer lists are removed. Consent records are kept for 3 years.
- A failed payment, a cancellation and a year on Standard each send the customer an email.
- The agent is labeled as an AI everywhere it appears, and the site editor reminds owners to check AI-written facts.
- The agent is told never to invent reviews, testimonials, ratings, awards or statistics.
- Webster only sets essential cookies; a notice says so. If analytics are added later, this must become an opt-in banner.

Still to do by hand: email customers 7–30 days before any price change.
