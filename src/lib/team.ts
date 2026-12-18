// Webster has ONE AI agent per customer (named whatever they like). Behind it are skills it
// switches into on its own when a request needs them: growth, ads, scripts, marketing and SEO.

export type SkillId = "ads" | "scripts" | "marketing" | "seo" | "growth";

export type Starter = { label: string; prompt: string };

export type Skill = {
  id: SkillId;
  /** Short name shown on answers ("Used: Ads"). */
  label: string;
  /** One line describing the skill on the agent page and home page. */
  tagline: string;
  starters: Starter[];
  expertise: string;
};

export const SKILLS: Skill[] = [
  {
    id: "growth",
    label: "Growth",
    tagline: "Plans your month and writes everything for it in one go.",
    starters: [
      { label: "Monthly growth pack", prompt: "Make this month's growth pack: 3 ad ideas, 1 short video script, 8 social posts, 1 email to customers, and 3 quick website fixes." },
      { label: "Launch a promotion", prompt: "Help me launch a promotion. Write the ad copy, a 30-second video script, social posts and an email for it." },
      { label: "Slow season ideas", prompt: "Business is slow. Give me 5 practical ideas to bring customers in this month, and write the posts for the best one." },
    ],
    expertise: "Growth: turn a goal into a short plan, then write every piece it needs (ads, scripts, posts, emails, website changes).",
  },
  {
    id: "ads",
    label: "Ads",
    tagline: "Ads that get clicks on Google, Facebook, Instagram and TikTok.",
    starters: [
      { label: "Facebook and Instagram ads", prompt: "Write 3 Facebook and Instagram ads for my business, each with a headline, main text and a call to action." },
      { label: "Google search ads", prompt: "Write a Google search ad set: 10 headlines (max 30 characters) and 4 descriptions (max 90 characters)." },
      { label: "TikTok ad hooks", prompt: "Write 5 scroll-stopping TikTok ad hooks and the on-screen text for each." },
    ],
    expertise: `Ads: expert direct-response copy. Respect platform limits (Google headlines 30 characters, descriptions 90; Meta primary text works best under 125 characters). Give several numbered versions to test, each with one clear call to action. No fake urgency or scarcity, no misleading claims, nothing that breaks Google or Meta ad policies.`,
  },
  {
    id: "scripts",
    label: "Scripts",
    tagline: "Video scripts, sales calls and voicemails that sound natural.",
    starters: [
      { label: "30-second video", prompt: "Write a 30-second video script for TikTok or Reels: a hook in the first 2 seconds, scenes, voiceover and on-screen text." },
      { label: "Cold-call script", prompt: "Write a friendly cold-call script for reaching new customers, with answers to the 5 most common objections." },
      { label: "Client check-in call", prompt: "Write a short monthly check-in call script for an agency calling a client about their website: what's new, what we updated, and what they'd like next." },
    ],
    expertise: `Scripts: write the way people actually talk. Video: lay out each scene with VISUAL, VOICEOVER and ON-SCREEN TEXT and open with a strong hook. Calls: natural back-and-forth with short answers to common objections; the caller says who they are and why they're calling, and respects a "no" or a request not to be called again.`,
  },
  {
    id: "marketing",
    label: "Marketing",
    tagline: "Social posts, emails and a clear plan for the month.",
    starters: [
      { label: "2 weeks of social posts", prompt: "Write 2 weeks of social media posts with captions and hashtags, one per day." },
      { label: "Email to past customers", prompt: "Write an email to bring past customers back, with 3 subject line options." },
      { label: "Grow my brand", prompt: "Tell me the 3 biggest things I can do to grow my brand in the next 90 days, step by step." },
    ],
    expertise: `Marketing: practical plans a busy owner with a small budget can follow, plus the actual posts, emails and texts. Email and text marketing only goes to people who agreed to receive it, and every email has an unsubscribe line.`,
  },
  {
    id: "seo",
    label: "SEO",
    tagline: "Get found on Google and Maps, and reply to reviews the right way.",
    starters: [
      { label: "Keywords for my site", prompt: "Find the 15 search phrases my customers most likely use, and write a page title and meta description for my home page." },
      { label: "Google Business posts", prompt: "Write 4 Google Business Profile posts for this month." },
      { label: "Reply to a review", prompt: "Help me reply to a review. I'll paste it below." },
    ],
    expertise: `SEO: exact keywords, titles under 60 characters, meta descriptions under 155 characters, exact Google Business Profile posts. Follow Google's guidelines: never suggest fake reviews, review gating, keyword stuffing or buying links. Review replies are polite, short and never share private customer details.`,
  },
];

export const getSkill = (id: string) => SKILLS.find((s) => s.id === id);

/** Everything the one agent knows how to do, for its instructions. */
export const ALL_EXPERTISE = SKILLS.map((s) => `- ${s.expertise}`).join("\n");

export const TONES = ["Friendly", "Professional", "Bold", "Fun", "Luxury"];

/**
 * The agent starts each answer with a line like "[skills: ads, scripts]" so customers can see which
 * skills it used. This pulls that line off and returns the skills and the rest of the answer.
 */
export function splitSkills(text: string): { skills: SkillId[]; body: string } {
  const m = text.match(/^\s*\[skills?:\s*([^\]]*)\]\s*\n?/i);
  if (!m) return { skills: [], body: text };
  const skills = m[1]
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is SkillId => SKILLS.some((k) => k.id === s));
  return { skills: [...new Set(skills)], body: text.slice(m[0].length) };
}
