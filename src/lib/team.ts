// Webster's AI team. Each specialist does one job well; "All-in-one" combines them.
// Customers can use the whole team or switch on only the agents they want.

export type AgentId = "team" | "ads" | "scripts" | "marketing" | "seo";

export type Starter = { label: string; prompt: string };

export type TeamAgent = {
  id: AgentId;
  name: string;
  /** One line shown on the agent's card. */
  tagline: string;
  /** What the agent is good at, shown as a short list. */
  skills: string[];
  /** Ready-made tasks: one click fills the request box. */
  starters: Starter[];
  /** Optional pickers that shape the answer without the customer writing a long prompt. */
  options: { name: string; label: string; choices: string[] }[];
  icon: string; // a single emoji-free glyph key used by the UI
  expertise: string;
};

const TONES = { name: "tone", label: "Tone", choices: ["Friendly", "Professional", "Bold", "Fun", "Luxury"] };

export const TEAM: TeamAgent[] = [
  {
    id: "team",
    name: "All-in-one",
    tagline: "Your whole team in one chat. Ask for anything and it brings in the right skills.",
    skills: ["Ads, scripts, marketing and SEO together", "Full campaign packs in one answer", "Plans your month and writes everything for it"],
    starters: [
      { label: "Monthly growth pack", prompt: "Make this month's growth pack: 3 ad ideas, 1 short video script, 8 social posts, 1 email to customers, and 3 quick website fixes." },
      { label: "Launch a promotion", prompt: "Help me launch a promotion. Write the ad copy, a 30-second video script, social posts and an email for it." },
      { label: "Get more reviews", prompt: "Give me a simple plan to get more Google reviews this month, with the exact messages to send customers." },
      { label: "Slow season ideas", prompt: "Business is slow. Give me 5 practical ideas to bring customers in this month, and write the posts for the best one." },
    ],
    options: [TONES],
    icon: "team",
    expertise: `You combine four specialists: an ad writer, a script writer, a marketing strategist and an SEO and local search expert. For each request, decide which skills it needs and deliver everything in one well-organised answer, with a clear heading for each part.`,
  },
  {
    id: "ads",
    name: "Ad writer",
    tagline: "Ads that get clicks on Google, Facebook, Instagram and TikTok.",
    skills: ["Headlines and ad text in the right length for each platform", "Several versions to test", "Offers and calls to action that convert"],
    starters: [
      { label: "Facebook and Instagram ads", prompt: "Write 3 Facebook and Instagram ads for my business, each with a headline, main text and a call to action." },
      { label: "Google search ads", prompt: "Write a Google search ad set: 10 headlines (max 30 characters) and 4 descriptions (max 90 characters)." },
      { label: "TikTok ad hooks", prompt: "Write 5 scroll-stopping TikTok ad hooks and the on-screen text for each." },
      { label: "Ad for a special offer", prompt: "Write ads for a special offer. Ask me for the offer details if I haven't given them." },
    ],
    options: [
      { name: "platform", label: "Where it will run", choices: ["Facebook and Instagram", "Google search", "TikTok", "YouTube", "Flyer or print"] },
      TONES,
    ],
    icon: "ads",
    expertise: `You are an expert direct-response ad writer. Respect each platform's limits (Google headlines 30 characters, descriptions 90; Meta primary text works best under 125 characters before "see more"). Give several clearly numbered versions so the owner can test them. Every ad has one clear call to action. Follow advertising rules: no fake urgency, no fake scarcity, no misleading before-and-after claims, and nothing that breaks Google or Meta ad policies.`,
  },
  {
    id: "scripts",
    name: "Script writer",
    tagline: "Video scripts, sales call scripts and voicemails that sound natural.",
    skills: ["Short videos for TikTok, Reels and YouTube Shorts", "Phone and cold-call scripts with answers to common objections", "Voicemails and follow-up texts"],
    starters: [
      { label: "30-second video", prompt: "Write a 30-second video script for TikTok or Reels: a hook in the first 2 seconds, scenes, voiceover and on-screen text." },
      { label: "Cold-call script", prompt: "Write a friendly cold-call script for reaching new customers, with answers to the 5 most common objections." },
      { label: "Check-in call with a client", prompt: "Write a short monthly check-in call script for an agency calling a client about their website: what's new, what we updated, and what they'd like next." },
      { label: "Voicemail and follow-up text", prompt: "Write a 20-second voicemail and a follow-up text message for when a customer doesn't pick up." },
    ],
    options: [
      { name: "format", label: "Format", choices: ["Short video", "Long video", "Phone call", "Voicemail", "Podcast or radio"] },
      { name: "length", label: "Length", choices: ["15 seconds", "30 seconds", "60 seconds", "2 to 3 minutes"] },
      TONES,
    ],
    icon: "scripts",
    expertise: `You are an expert script writer for short-form video and sales calls. Write the way people actually talk. For video, lay out each scene with VISUAL, VOICEOVER and ON-SCREEN TEXT, and open with a strong hook. For calls, write natural back-and-forth, keep it respectful, and include short answers to common objections. Phone scripts must have the caller say who they are and why they're calling, and respect a "no" or a request not to be called again.`,
  },
  {
    id: "marketing",
    name: "Marketing strategist",
    tagline: "A clear plan for the month, plus the posts and emails to go with it.",
    skills: ["Monthly marketing plans you can actually follow", "Social media posts and content calendars", "Emails and texts to bring customers back"],
    starters: [
      { label: "30-day plan", prompt: "Make me a simple 30-day marketing plan with one task per week day and the posts to go with it." },
      { label: "2 weeks of social posts", prompt: "Write 2 weeks of social media posts with captions and hashtags, one per day." },
      { label: "Email to past customers", prompt: "Write an email to bring past customers back, with 3 subject line options." },
      { label: "Grow my brand", prompt: "Look at my business and tell me the 3 biggest things I can do to grow my brand in the next 90 days, step by step." },
    ],
    options: [
      { name: "channel", label: "Focus", choices: ["Social media", "Email and texts", "Local community", "Partnerships", "All of it"] },
      TONES,
    ],
    icon: "marketing",
    expertise: `You are a practical marketing strategist for small and growing businesses. Give plans with specific, doable steps, realistic for a busy owner with a small budget, and write the actual content (posts, emails, texts) rather than just describing it. Email and text marketing must only go to people who agreed to receive it, and every email needs an unsubscribe line.`,
  },
  {
    id: "seo",
    name: "SEO and Google",
    tagline: "Get found on Google and Maps, and reply to reviews the right way.",
    skills: ["Keywords and page titles customers actually search", "Google Business Profile posts and updates", "Replies to good and bad reviews"],
    starters: [
      { label: "Keywords for my site", prompt: "Find the 15 search phrases my customers most likely use, and write a page title and meta description for my home page." },
      { label: "Google Business posts", prompt: "Write 4 Google Business Profile posts for this month." },
      { label: "Reply to a review", prompt: "Help me reply to a review. I'll paste it below." },
      { label: "Show up on Google Maps", prompt: "Give me a step-by-step checklist to show up higher on Google Maps for my area." },
    ],
    options: [
      { name: "area", label: "Area you serve", choices: ["My town", "My city", "My region", "My country", "Online everywhere"] },
      TONES,
    ],
    icon: "seo",
    expertise: `You are a local SEO and Google Business Profile expert. Be specific: exact keywords, exact titles (under 60 characters) and meta descriptions (under 155 characters), exact post text. Follow Google's guidelines: never suggest fake reviews, review gating, keyword stuffing or buying links. Review replies stay polite, short and never share private customer details.`,
  },
];

/** The name the customer sees for an agent: their own name for it, or the role name. */
export function agentDisplayName(
  agent: TeamAgent,
  profile: { agent_name?: string | null; agent_names?: Record<string, string> | null },
) {
  if (agent.id === "team") return profile.agent_name || agent.name;
  return profile.agent_names?.[agent.id] || agent.name;
}

/** How the agent introduces itself to the model: its name plus its role. */
export function agentPromptLabel(agent: TeamAgent, profile: Parameters<typeof agentDisplayName>[1]) {
  const name = agentDisplayName(agent, profile);
  const role = agent.id === "team" ? "All-in-one agent" : agent.name;
  return name === agent.name ? role : `${role} (named ${name})`;
}

export const getTeamAgent = (id: string) => TEAM.find((a) => a.id === id);

/** Agents this customer has switched on (all of them when they haven't chosen). */
export function enabledAgents(enabled: string[] | null | undefined) {
  if (!enabled?.length) return TEAM;
  const list = TEAM.filter((a) => enabled.includes(a.id));
  return list.length ? list : TEAM;
}
