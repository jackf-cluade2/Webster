import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// The Webster AI agent: builds a full single-page site from a business brief,
// and refreshes an existing site each month.

const MODEL = process.env.WEBSTER_AGENT_MODEL ?? "claude-opus-5-5";

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it to .env.local (see .env.example).");
  }
  client ??= new Anthropic();
  return client;
}

export type SiteBrief = {
  businessName: string;
  industry: string;
  description: string;
  goals?: string;
  style?: string;
};

function systemPrompt(agentName: string) {
  return `You are ${agentName}, the website agent inside Webster. You design and code websites for business owners.

Output one complete, self-contained HTML document (inline CSS and JS, no external build step) and nothing else: start with <!DOCTYPE html> and end with </html>.

The site should look modern and premium: strong typography, generous spacing, tasteful scroll-triggered animations (IntersectionObserver), smooth hover states, and a responsive layout that works well on phones. Respect prefers-reduced-motion. Use semantic HTML, alt text and good color contrast. Write real, specific copy for this business; never lorem ipsum. Use placeholder images from https://images.unsplash.com only when an image clearly helps.

Keep the site honest and safe for the business to publish:
- Use only facts the owner gave you. Never invent customer reviews, testimonials, ratings, awards, certifications, client logos, years in business, statistics or guarantees.
- Where a detail is missing (phone, email, address, opening hours, prices), show a clearly marked placeholder such as "[Your phone number]" so the owner can fill it in.
- Don't make medical, legal or financial promises, and don't claim to be "the best" or "number one" unless the owner said so.
- Contact forms must not send data anywhere; use a mailto: link or a placeholder the owner can connect later.
- Add a simple footer with the business name and a © line.`;
}

async function runAgent(agentName: string, userPrompt: string): Promise<string> {
  const stream = getClient().beta.messages.stream({
    model: MODEL,
    max_tokens: 64000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemPrompt(agentName),
    messages: [{ role: "user", content: userPrompt }],
  });
  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") {
    throw new Error("The agent declined this request. Try rewording the brief.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new Error("The site was too long to finish in one pass. Try a shorter brief.");
  }

  const text = message.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
  const start = text.indexOf("<!DOCTYPE html>");
  const end = text.lastIndexOf("</html>");
  if (start === -1 || end === -1) throw new Error("Your agent's draft came back incomplete. Please try again.");
  return text.slice(start, end + "</html>".length);
}

export function buildSite(agentName: string, brief: SiteBrief) {
  return runAgent(
    agentName,
    `Build a website for this business.

Business name: ${brief.businessName}
Industry: ${brief.industry}
What they do: ${brief.description}
Goals: ${brief.goals || "Get more customers and make it easy to contact or buy."}
Style wishes: ${brief.style || "Your call: pick what fits the business."}`,
  );
}

export function refreshSite(agentName: string, brief: SiteBrief, currentHtml: string, notes?: string) {
  return runAgent(
    agentName,
    `It's time for this business's monthly refresh. Here is their current site. Produce an updated version that keeps their brand recognisable but feels fresh: improve the design, update seasonal or dated copy, tighten the calls to action, and add one new idea that could help them grow. Keep every fact the owner has filled in (contact details, prices, hours) exactly as it is.${notes ? `\n\nOwner's notes for this month: ${notes}` : ""}

Business name: ${brief.businessName}
Industry: ${brief.industry}

<current_site>
${currentHtml}
</current_site>`,
  );
}

/** A message that's safe and useful to show a customer. Technical details stay in the server logs. */
export function friendlyAgentError(err: unknown): string {
  if (err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError) {
    return "Your agent is very busy right now. Please try again in a few minutes.";
  }
  if (err instanceof Anthropic.APIError) {
    return "Your agent couldn't reach its AI service. We've been notified; please try again shortly.";
  }
  if (err instanceof Error && err.message.includes("ANTHROPIC_API_KEY")) {
    return "Your agent isn't switched on yet. Please contact support.";
  }
  if (err instanceof Error && !(err instanceof Anthropic.AnthropicError)) return err.message;
  return "Something went wrong while building. Please try again.";
}
