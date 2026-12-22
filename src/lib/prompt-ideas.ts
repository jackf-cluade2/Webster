// One-click requests for the customer's agent, in the words a shop owner would use.
// Parts in [brackets] are blanks: PromptBox selects them so the owner just types over them.

export type Idea = {
  label: string;
  prompt: string;
  /** "customize" ideas rework the whole look, so picking one also switches the editor to that mode. */
  mode?: "edit" | "customize";
};

export type IdeaGroup = { label: string; starters: Idea[] };

export const SITE_IDEAS: IdeaGroup[] = [
  {
    label: "Everyday",
    starters: [
      { label: "Opening hours", prompt: "Change our opening hours to [Mon to Fri 9am to 6pm, Sat 10am to 4pm]." },
      { label: "Prices", prompt: "Change the price of [item] to [new price]." },
      { label: "New item or service", prompt: "Add [name of the item or service] for [price]. It's [a short description]." },
      { label: "Phone or address", prompt: "Our new [phone number, email or address] is [write it here]. Update it everywhere on the site." },
      { label: "Closed for a holiday", prompt: "Show a notice at the top that we're closed [dates], and back on [date]." },
      { label: "Fix wording", prompt: "Change the text \"[the words on the site now]\" to \"[the new words]\"." },
      { label: "Use my new photos", prompt: "Use the new photos I uploaded in the places they fit best." },
    ],
  },
  {
    label: "Grow",
    starters: [
      { label: "Run a sale", prompt: "Add a banner for our sale: [20% off everything] until [date]." },
      { label: "Bigger contact button", prompt: "Make it easier to reach us: put a clear [Call us, Book now or Order] button at the top of every page and again at the bottom." },
      { label: "Answer common questions", prompt: "Add answers to the questions customers ask us most: [write 2 or 3 questions and their answers]." },
      { label: "Show our areas", prompt: "Say clearly which areas we serve: [towns or neighborhoods]." },
      { label: "Add an event", prompt: "Add our event: [name], on [date and time], at [place]. People can join by [how]." },
    ],
  },
  {
    label: "Look",
    starters: [
      { label: "New colors", prompt: "Change the colors to [dark green and cream]. Keep everything easy to read.", mode: "customize" },
      { label: "More modern", prompt: "Give the whole site a more modern look with big photos, lots of space and clean type.", mode: "customize" },
      { label: "Warm and cozy", prompt: "Make the whole site feel warm and cozy, like walking into our shop.", mode: "customize" },
      { label: "Dark and bold", prompt: "Make the whole site dark and bold, with large headlines and strong contrast.", mode: "customize" },
      { label: "Luxury", prompt: "Make the whole site feel high-end and elegant, with refined type and calm colors.", mode: "customize" },
      { label: "Like a site I love", prompt: "I love how [website or brand] looks. Make our site feel like that, but with our own colors and photos.", mode: "customize" },
      { label: "Move a section", prompt: "Move the [name of the section] section above the [name of another section] section." },
    ],
  },
  {
    label: "Animations",
    starters: [
      { label: "Photo fills the screen", prompt: "Make the big picture grow to fill the screen as people scroll." },
      { label: "Step-by-step story", prompt: "Tell how it works step by step, with the picture changing at each step." },
      { label: "Before and after wipe", prompt: "Wipe from one photo to another as people scroll." },
      { label: "3D first screen", prompt: "Make the first screen feel 3D, with layers that move with the mouse." },
      { label: "Water ripples", prompt: "Make the photo ripple like water when you touch it." },
      { label: "Wipe the dust off", prompt: "Cover the photo in dust that people can wipe clean." },
      { label: "Steam, snow or rain", prompt: "Add [steam, dust, rain, snow or embers] over the photo." },
      { label: "Draining water", prompt: "Fill the screen with water that drains away as people scroll." },
      { label: "Follow-me light", prompt: "Make a dark photo with a light that follows the mouse." },
      { label: "Headlines slide in", prompt: "Make the headlines slide up into place." },
      { label: "Words light up", prompt: "Make a sentence light up word by word as people scroll." },
      { label: "Numbers count up", prompt: "Make our prices and numbers count up." },
      { label: "Sideways gallery", prompt: "Make a gallery that slides sideways as people scroll." },
      { label: "Stacking cards", prompt: "Stack our services like cards as people scroll." },
      { label: "Line that draws itself", prompt: "Draw a line across the page as people scroll." },
      { label: "Photo on hover", prompt: "Show a photo when people move over each item in the list." },
    ],
  },
];

/** The blanks still left in a request, limited to ones that came from an idea (owners may type their own brackets). */
export function blanksIn(text: string, known: string[]) {
  return known.filter((b) => text.includes(b));
}

export const blanksOf = (prompt: string) => [...new Set(prompt.match(/\[[^\][]+\]/g) ?? [])];
