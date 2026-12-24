import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createServiceClient } from "@/lib/supabase/server";

// Logs what every AI call costs, per account, so Webster Unlimited stays profitable.
// Callers wrap work in withMeter({ userId, siteId, kind }, fn); agent.ts records each call's tokens.

/** US dollars per million tokens. Thinking and reasoning tokens are billed as output. Update when prices change. */
export const AI_PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "gpt-6.3-astra": { input: 8, output: 40 },
  "gpt-image-2.6-sunburst": { input: 5, output: 30 },
};

export type Meter = { userId: string | null; siteId?: string | null; kind: string };
const store = new AsyncLocalStorage<Meter>();

export function withMeter<T>(meter: Meter, fn: () => Promise<T>): Promise<T> {
  return store.run(meter, fn);
}

export function costUsd(model: string, input: number, output: number) {
  const p = AI_PRICES[model] ?? AI_PRICES["claude-opus-5-5"];
  return (input * p.input + output * p.output) / 1_000_000;
}

/** Saves one call's usage. Never throws: a logging problem must not break the customer's request. */
export async function recordUsage(call: { provider: "anthropic" | "openai"; model: string; input: number; output: number; kind?: string }) {
  const meter = store.getStore();
  try {
    await createServiceClient()
      .from("ai_usage")
      .insert({
        user_id: meter?.userId ?? null,
        site_id: meter?.siteId ?? null,
        kind: call.kind ?? meter?.kind ?? "other",
        provider: call.provider,
        model: call.model,
        input_tokens: call.input,
        output_tokens: call.output,
        cost_usd: costUsd(call.model, call.input, call.output),
      });
  } catch (err) {
    console.error("Couldn't record AI usage", err);
  }
}
