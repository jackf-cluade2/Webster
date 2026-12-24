import "server-only";
import Stripe from "stripe";

let stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY is not set. Add it to .env.local (see .env.example).");
  }
  // STRIPE_API_BASE is only for local testing against stripe-mock, e.g. http://localhost:12111
  const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
  stripe ??= new Stripe(
    process.env.STRIPE_SECRET_KEY,
    base ? { host: base.hostname, port: Number(base.port), protocol: base.protocol.replace(":", "") as "http" | "https" } : undefined,
  );
  return stripe;
}

/**
 * For every payment to Webster: Stripe works out sales tax, VAT or GST from the billing address given at checkout and adds
 * it on top. It charges tax only in places registered under Stripe > Tax > Registrations. Subscriptions keep this setting
 * for each renewal. Sales in a customer's own store don't use it: that business is the seller.
 */
export const SALES_TAX = {
  automatic_tax: { enabled: true },
  customer_update: { address: "auto", name: "auto" },
} satisfies Partial<Stripe.Checkout.SessionCreateParams>;
