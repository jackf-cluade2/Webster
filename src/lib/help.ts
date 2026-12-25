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
          "Press New website on My sites and answer two questions: the business name and what you do. The rest is optional.",
          "Add your logo and photos if you have them, then press Build my site. Your AI agent designs and writes the whole site, usually in a few minutes.",
          "Look it over, ask for changes in plain words, then share your link.",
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
          "Standard suits one business trying Webster month to month. Advanced and Professional are paid once for 6 or 12 months and allow more sites. Every plan has unlimited AI requests (fair use).",
          "Webster Unlimited is made for agencies: 10 active sites included (then $25 a month per 10 more), client tools and the most advanced AI agent. Compare them on the Plans page.",
        ],
      },
    ],
  },
  {
    id: "editing",
    title: "Changing your site",
    blurb: "Fix words yourself, see changes first, and look good on Google.",
    articles: [
      {
        id: "edit-words",
        q: "How do I fix a word, link or picture myself?",
        a: [
          "Open the site and press Edit words and pictures above the preview. Click what you want to change, type the new words or pick another photo, then press Save and publish.",
          "It's instant and doesn't use the AI. For anything bigger, like a new section, ask your agent.",
        ],
      },
      {
        id: "see-first",
        q: "Can I see a change before my visitors do?",
        a: ["Yes. Tick Show me first before you send your request. The new version waits as a draft, and visitors keep seeing your current site until you press Publish."],
      },
      {
        id: "google",
        q: "How do I change what Google shows?",
        a: ["Open the site, then Settings, then Google and sharing. Set the title, the description and the picture people see when your link is shared. Google can take a few days to update."],
      },
      {
        id: "offline",
        q: "Can I take my site offline for a while?",
        a: ["Yes. Open the site, then Settings, then Take the site offline. Nothing is deleted, and one click puts it back."],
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
          "There's no monthly limit on any plan. Ask for as much as your business needs: ads, scripts, marketing, SEO and website changes.",
          "It's under fair use, meaning normal use by people for their own business or their clients. If requests arrive in automated bursts, they may be slowed down. Monthly refreshes are included too.",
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
          "Monthly refreshes are included in every plan.",
        ],
      },
      {
        id: "report",
        q: "What's in the monthly results report?",
        a: [
          "On Advanced and above, each site gets a report at the start of every month, by email and on the site's page: what your agent changed, visits, leads, bookings and sales, the most viewed part of the site, and one suggestion for next month.",
          "The report has a button to approve next month's refresh, where you can tell your agent what you'd like in it. Agencies also get one email with all their client sites. On Professional and Webster Unlimited, reports show your company name instead of Webster (set it in Settings).",
        ],
      },
      {
        id: "leads",
        q: "Where do messages from my website go?",
        a: [
          "Every contact, booking and order form on your sites sends to Leads in the sidebar. You get an email straight away, and the person gets an instant thank-you in your business's name. You can write your own thank-you in the site's brand kit.",
          "From Leads you can mark each one replied or done, and ask a happy customer for a Google review in one click (add your Google review link to the brand kit first).",
        ],
      },
      {
        id: "phone-and-reviews",
        q: "How do I add my phone number and a review button?",
        a: [
          "Open the site, pick Business and brand, and fill in Phone number and Google review link in the brand kit. Your site shows a Call button and a Leave a review button within about 10 minutes.",
          "To get your review link, open your Google Business Profile, choose Ask for reviews and copy the link. Reviews are written on Google, so everyone who looks you up there can see them.",
        ],
      },
      {
        id: "brand-kit",
        q: "What is the brand kit?",
        a: ["Each site has a brand kit: your logo, colors, fonts, tone of voice and current offers. Your agent follows it every time it builds, refreshes or writes anything for that business. Open the site and pick Business and brand."],
      },
      {
        id: "pages",
        q: "Can my site have more than one page?",
        a: [
          "Yes. Open the site, pick Photos and pages, and tick the pages you want: About, Services, Gallery, Contact and FAQ. Then go to Edit site and press Update my site, and your agent builds them in the same style as your home page, with links between them.",
          "Use the page buttons above the preview to look at each page before you share it.",
        ],
      },
      {
        id: "photos",
        q: "How do I add my own photos and logo?",
        a: [
          "Open the site and pick Photos and pages. Drag in your pictures (JPG, PNG, WebP or GIF, up to 8 MB each) and say what each one shows, like \"our shop front\". Your agent puts them in the right places the next time you update the site.",
          "Upload your logo in the same place. It's saved to the brand kit, so every page and refresh uses it.",
        ],
      },
      {
        id: "store",
        q: "How does the online store work?",
        a: [
          "On Professional and Webster Unlimited, open Online store in the sidebar. First press Set up payouts and connect a free Stripe account (about 5 minutes), so customers' card payments go to your bank. Then add your products and turn the store on.",
          "Update your site and your agent adds a Shop page with your products and Buy buttons. You get an email for every order, and you can mark orders as sent. Webster takes no cut of your sales; Stripe's normal card fees apply.",
        ],
      },
      {
        id: "bookings",
        q: "How do online bookings work?",
        a: [
          "On Professional and Webster Unlimited, open Bookings in the sidebar. Add the services people can book, your opening hours and your time zone, then turn bookings on and update your site. Your agent adds a Book page.",
          "Customers only see free times inside your hours. You both get an email when they book, and you can cancel a booking from the same page, with an email to the customer.",
        ],
      },
      {
        id: "redesign",
        q: "What is the quarterly redesign?",
        a: [
          "On Professional and Webster Unlimited, every 3 months your agent gives each site a brand-new look while keeping your business details, photos and pages. We email you when it's ready.",
          "Like a monthly refresh, nothing changes until you press Publish new design, and you can keep your current site instead. The site's page shows when your next one is due.",
        ],
      },
      {
        id: "domain",
        q: "Can I use my own domain?",
        a: ["Yes, on Advanced and above. Open the site, pick Settings, add your domain, and follow the DNS steps shown. It connects automatically once the records are in place."],
      },
      {
        id: "ask-well",
        q: "How do I ask for changes the easy way?",
        a: [
          "Say it like you'd say it to a person: what to change, where, and what it should be instead. \"Change the price of the oil change to $49\" is plenty.",
          "Or press a ready-made idea under the box, such as Opening hours or Run a sale. Type over the marked parts and press Tab to jump to the next one. The Animations tab has 16 effects you can add.",
          "One request can hold several changes. For exact spots, press Comment on a spot and click the place on the preview.",
        ],
      },
      {
        id: "edit",
        q: "How do I change something on my site?",
        a: [
          "Open the site from My sites and pick Update anytime for small details, such as \"Add our new opening hours\". Your design stays the same. Pick Customize everything when you want a whole new look for the site or store.",
          "To point at something exact, press Comment on a spot, click that place on the preview and type what should change there. Your agent sees where each pin is. Updates are unlimited while your plan is active.",
          "You can also ask from the box on My sites. Changes go live as soon as they're ready. If you don't like one, press Undo above the preview, or pick any earlier version under History.",
        ],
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
        id: "extras",
        q: "How do extra sites work?",
        a: [
          "Standard, Advanced and Professional: past your plan's sites, each extra active site is $5 a month.",
          "Webster Unlimited includes 10 active sites. Past that, extra sites come in blocks of 10 for $25 a month, rounded up (11 to 20 sites is one block).",
          "Extra sites are billed monthly until you remove them. Change the number any time in Billing.",
        ],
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
