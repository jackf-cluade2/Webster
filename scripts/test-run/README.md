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

## The Webster app (Home Screen and notifications)

`app.mjs` checks the install files, the Add to Home Screen directions on iPhone, Android and computers,
and notifications for new bookings and orders. It needs VAPID keys in `.env.local`
(`npx web-push generate-vapid-keys`) and a local certificate the app trusts, because push services are https only:

```bash
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -keyout /tmp/push-key.pem \
  -out /tmp/push-cert.pem -days 30 -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1
NODE_EXTRA_CA_CERTS=/tmp/push-cert.pem npm start
node scripts/test-run/app.mjs      # after e2e.mjs
```

Apple's and Google's push services can't be reached from a test, so a local stand-in takes their place.
The script checks Webster's signature on each push, decrypts it with the device's key and hands it to the
service worker, which must show the notification.
