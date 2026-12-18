// Customers can rename their AI agent. Keep names short, plain and clean.
// This is a first-pass word filter; extend BLOCKED as needed.
const BLOCKED = [
  "fuck", "shit", "bitch", "cunt", "dick", "cock", "pussy", "nigg", "fag",
  "slut", "whore", "rape", "nazi", "hitler", "porn", "sex", "kill", "retard",
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };

export const DEFAULT_AGENT_NAME = "Webster";

export function validateAgentName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24) return { ok: false, error: "Use 2 to 24 characters." };
  if (!/^[\p{L}\p{N} '\-]+$/u.test(name)) return { ok: false, error: "Letters, numbers, spaces, ' and - only." };
  const squashed = name
    .toLowerCase()
    .split("")
    .map((c) => LEET[c] ?? c)
    .join("")
    .replace(/[^a-z]/g, "");
  if (BLOCKED.some((w) => squashed.includes(w))) return { ok: false, error: "Please pick a different name." };
  return { ok: true, name };
}
