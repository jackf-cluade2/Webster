# Local test run

Runs every main flow end to end on your machine, with no real accounts:
local Supabase, [stripe-mock](https://github.com/stripe/stripe-mock) for Stripe, and a small stand-in for the Claude API and email.

```bash
npx supabase start                                  # local Supabase (needs Docker)
docker run -d -p 12111:12111 stripe/stripe-mock     # Stripe stand-in
node scripts/test-run/mock.mjs &                    # Claude + email stand-in on :4010
```

Put these in `.env.local` (plus the Supabase URL and keys that `supabase start` prints):

```
STRIPE_SECRET_KEY=sk_test_123
STRIPE_API_BASE=http://localhost:4010       # passes through to stripe-mock
STRIPE_WEBHOOK_SECRET=whsec_test_secret
STRIPE_PRICE_STANDARD=price_standard   # and the other three
ANTHROPIC_API_KEY=sk-ant-test
ANTHROPIC_BASE_URL=http://localhost:4010
OPENAI_API_KEY=sk-test
OPENAI_BASE_URL=http://localhost:4010/v1
NEXT_PUBLIC_SUPPORT_EMAIL=support@webster.test
RESEND_API_KEY=re_test
RESEND_API_URL=http://localhost:4010
CRON_SECRET=cron_test_secret
```

Then `npm run build && npm start`, and in another terminal:

```bash
npm i --no-save playwright-core
npx supabase db reset && node scripts/test-run/e2e.mjs
```

Screenshots and `results.json` land in `test-results/`.
