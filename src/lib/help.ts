// Help center articles. Keep answers short, plain and true to how the app works today.

export type HelpArticle = { id: string; q: string; a: string[] };
export type HelpTopic = { id: string; title: string; blurb: string; articles: HelpArticle[] };

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: "start",
    title: "Getting started",
    blurb: "Create your first website in a few minutes.",
    articles: [
      {
        id: "first-site",
        q: "How do I make my first website?",
        a: [
          "Go to My sites and fill in your business name, what you do and what you want the site to achieve.",
          "Press Build. Your AI agent designs and writes the whole site, usually in a few minutes.",
          "Look it over, ask for changes in plain words, and publish when you're happy.",
        ],
      },
      {
        id: "trial",
        q: "How does the free trial work?",
        a: [
          "Standard comes with a 3-day free trial. A card is needed to start, and you're charged on day 4 unless you cancel.",
          "We email you a reminder 24 hours before the trial ends. You can cancel any time from Billing.",
        ],
      },
      {
        id: "which-plan",
        q: "Which plan should I pick?",
        a: [
          "Standard suits one business trying Webster month to month. Advanced and Professional are paid once for 6 or 12 months and allow more sites and AI requests.",
          "Webster Unlimited is made for agencies: unlimited sites, client tools and the most advanced AI agent. Compare them on the Plans page.",
        ],
      },
    ],
  },
  {
    id: "agent",
    title: "Your AI agent",
    blurb: "Name it, ask it anything, and get ready-to-use work.",
    articles: [
      {
        id: "what-it-does",
        q: "What can my AI agent do?",
        a: [
          "It builds and refreshes your websites, and it also writes ads, video and call scripts, marketing posts and emails, and SEO work.",
          "You don't pick a tool. Just ask, and it switches to the right skill on its own. Each answer shows which skills it used.",
        ],
      },
      {
        id: "rename",
        q: "How do I rename my agent?",
        a: ["Open AI agent in the sidebar and press Customize name, right under its name. Any name of 2 to 24 characters works, as long as it's not offensive."],
      },
      {
        id: "basic-vs-advanced",
        q: "What's the difference between the basic and advanced AI agent?",
        a: [
          "Standard, Advanced and Professional include the basic AI agent, powered by Claude.",
          "Webster Unlimited includes the most advanced agent: Claude and OpenAI's GPT-6.3 Astra each work on your request, and the best of both comes back as one answer.",
        ],
      },
      {
        id: "limits",
        q: "How many AI requests do I get?",
        a: [
          "Standard 10, Advanced 50 and Professional 125 requests a month for ads, scripts, marketing and SEO. Webster Unlimited has no set limit (fair use).",
          "Requests reset on the 1st of each month. Building and refreshing your websites doesn't count toward them.",
        ],
      },
      {
        id: "is-it-ai",
        q: "Is my agent a real person?",
        a: ["No. Your agent is an AI, and it's labeled as AI everywhere in Webster. Always check its work before you publish or send it."],
      },
    ],
  },
  {
    id: "sites",
    title: "Websites and domains",
    blurb: "Updates, monthly refreshes and your own domain.",
    articles: [
      {
        id: "refresh",
        q: "What is the monthly refresh?",
        a: [
          "Once a month your agent prepares a fresh version of each live site and emails you. Nothing changes until you press Publish refresh.",
          "Every published version is saved, so you can restore an older one any time.",
        ],
      },
      {
        id: "domain",
        q: "Can I use my own domain?",
        a: ["Yes, on Advanced and above. Open the site, add your domain, and follow the DNS steps shown. It connects automatically once the records are in place."],
      },
      {
        id: "edit",
        q: "How do I change something on my site?",
        a: ["Open the site from My sites and describe the change in plain words, such as \"Add our new opening hours\". Updates are unlimited while your plan is active."],
      },
    ],
  },
  {
    id: "clients",
    title: "Clients and handovers",
    blurb: "Build for clients and hand sites over for free.",
    articles: [
      {
        id: "handover",
        q: "How do I hand a website to a client?",
        a: [
          "Go to Website ownership, pick one or more sites and enter your client's email. They get a link that works for 7 days, with a reminder before it ends.",
          "Your client previews the site and accepts. You can choose who pays for it afterwards and whether you keep access to help them.",
        ],
      },
      {
        id: "preview",
        q: "What is a free preview?",
        a: ["Enter any public website address and your agent rebuilds it as a modern Webster site. Use it to show a business owner what their site could look like. Daily limits depend on your plan."],
      },
      {
        id: "checkins",
        q: "How do monthly check-ins work?",
        a: ["The Clients page lists your client sites and when each is due a check-in. Log a note after you talk to them, and we'll remind you again next month."],
      },
    ],
  },
  {
    id: "billing",
    title: "Billing and plans",
    blurb: "Payments, cancelling and refunds.",
    articles: [
      {
        id: "cancel",
        q: "How do I cancel?",
        a: ["Open Billing and press Cancel plan. It takes one step, and you keep access until the end of the period you've paid for."],
      },
      {
        id: "renew",
        q: "Do the 6 and 12 month plans renew automatically?",
        a: ["No. Advanced, Professional and Webster Unlimited are paid once and don't renew on their own. We email you before your plan ends."],
      },
      {
        id: "refund",
        q: "Can I get a refund?",
        a: ["You can request one from Billing. Our Refund Policy explains when refunds apply, and we reply within 2 business days."],
      },
    ],
  },
  {
    id: "account",
    title: "Account and privacy",
    blurb: "Your profile, password and data.",
    articles: [
      {
        id: "password",
        q: "How do I change my password or name?",
        a: ["Open Settings at the bottom of the sidebar. You can change your name and password there. Forgot your password? Use \"Forgot password\" on the sign-in page."],
      },
      {
        id: "export",
        q: "Can I download my data?",
        a: ["Yes. In Settings, press Download my data to get your account details, every site and its full version history as one file."],
      },
    ],
  },
];
