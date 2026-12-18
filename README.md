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
| Monthly refresh job | `src/app/api/cron/monthly-refresh`, `vercel.json` |
| Payments | `src/app/api/checkout`, `src/app/api/stripe/webhook` |
| Hosting customer sites | `src/app/s/[slug]`, `src/app/hosted/[host]`, `src/lib/domains.ts` |
| Ownership transfers | `src/app/dashboard/actions.ts`, `src/app/transfer/[token]` |
| Legal pages (placeholders) | `src/app/terms`, `src/app/privacy`, `src/app/refunds` |
| Database schema | `supabase/migrations/0001_init.sql` |

## Plans

| Plan | Price | Sites | Billing |
| --- | --- | --- | --- |
| Standard | $36 | 1–3 | Monthly subscription, 3-day free trial (card up front, charged day 4) |
| Advanced | $192 | 1–8 | One payment, 6 months, custom domain + growth report |
| Professional | $348 | 1–20 | One payment, 12 months, white-label, store/bookings, quarterly redesign |
| Webster Unlimited | $650 | No limit | One payment, 12 months |

## Run it locally

1. `npm install`
2. Create a Supabase project, then run `supabase/migrations/0001_init.sql` in its SQL editor.
3. In Stripe (test mode) create four products: Standard as a **recurring monthly** $36 price, the other three as **one-time** prices. Copy the price IDs.
4. `cp .env.example .env.local` and fill in the values.
5. Forward Stripe webhooks while developing: `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put the printed secret in `STRIPE_WEBHOOK_SECRET`.
6. `npm run dev` and open http://localhost:3000.

## How customer sites are hosted

Every site is stored as one HTML page and served by this app:

- `/s/<slug>` always works.
- `<slug>.<SITES_ROOT_DOMAIN>` works once a wildcard domain points at the Vercel project.
- Custom domains (Advanced and up) are added to the Vercel project through its API; the customer then points DNS at Vercel.

Pages are served with a CSP sandbox so a site's scripts can't touch Webster's own cookies.

## Monthly refresh

Vercel Cron calls `/api/cron/monthly-refresh` daily. It refreshes up to 5 live sites that haven't been refreshed in 30 days and whose owner's plan is still active. Every version is saved, so owners can restore an older one from the dashboard.
