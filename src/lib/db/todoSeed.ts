/**
 * Default tasks for the admin To-do page (`/admin/todo`, stored in `settings/todo`).
 *
 * Groups a to d are copied word for word from the lead-leak report's
 * TODO-THIS-WEEK.md (week of 14 Dec 2026): 4 groups, 19 tasks, ids a1…d5. Do not
 * reword them here; the owner reads the same text in the report.
 * Groups e and f (Telegram control, social media in the admin) were added
 * 2026-12-13 at the owner's request: now 6 groups, 29 tasks, ids e1…e5, f1…f5.
 *
 * Bump TODO_SEED_VERSION when tasks are ADDED. Opening the page adds only the ids
 * the stored document is missing; existing tasks (done, note) are never reset.
 */

export const TODO_PEOPLE = ["Jaswanth", "Jay", "Claude"] as const;
export type TodoPerson = (typeof TODO_PEOPLE)[number];

export type TodoGroupId = "a" | "b" | "c" | "d" | "e" | "f";

export type TodoGroup = {
  id: TodoGroupId;
  title: string;
  /** Optional muted line under the group title. */
  note?: string;
};

export type TodoSeedTask = {
  id: string;
  group: TodoGroupId;
  order: number;
  title: string;
  who: TodoPerson[];
  why: string;
  /** "Nothing" = no blocker. Task ids (e.g. "b1") are linked to that task. */
  needs: string;
};

export const TODO_SEED_VERSION = 2;
/** Monday of the week the list is for (YYYY-MM-DD). */
export const TODO_WEEK_OF = "2026-12-14";

export const TODO_GROUPS: TodoGroup[] = [
  { id: "a", title: "Home page first screen", note: "Claude, about 2.5 hours, needs \"ship it\"" },
  { id: "b", title: "Prices, photos and a real person" },
  { id: "c", title: "Be found on Google (the biggest leak)" },
  { id: "d", title: "See the visitors and the calls" },
  {
    id: "e",
    title: "Run the digital media from Telegram",
    note: "One small step a day, not all at once. Website changes and images already work.",
  },
  { id: "f", title: "Social media in the admin page", note: "Upkeep and one dashboard, built step by step" },
];

const SHIP_IT = "\"ship it\"";

export const TODO_SEED: TodoSeedTask[] = [
  // A. Home page first screen
  {
    id: "a1",
    group: "a",
    order: 1,
    title: "Show the phone number and the opening hours on the home page first screen",
    who: ["Claude"],
    why: "The name checker and the stuck-door homeowner look for these first. 57% of visits land on the home page.",
    needs: SHIP_IT,
  },
  {
    id: "a2",
    group: "a",
    order: 2,
    title: "Show \"5.0 on Google, 77 reviews\" on the first screen of every page, and fix the count (the site says 24)",
    who: ["Claude"],
    why: "The name checker typed \"reviews\" and saw no stars.",
    needs: SHIP_IT,
  },
  {
    id: "a3",
    group: "a",
    order: 3,
    title: "Lead the home page with garage repair and add \"Text a photo of the door\"",
    who: ["Claude"],
    why: "The stuck-door homeowner reads nothing else.",
    needs: SHIP_IT,
  },
  {
    id: "a4",
    group: "a",
    order: 4,
    title: "Remove the drawn \"Trusted by\" logo tiles",
    who: ["Claude"],
    why: "They read as fake to someone checking the company.",
    needs: SHIP_IT,
  },
  {
    id: "a5",
    group: "a",
    order: 5,
    title: "Put the review \"2 hours from call to finished\" beside the call button",
    who: ["Claude"],
    why: "It is the only proof of speed the site has.",
    needs: SHIP_IT,
  },

  // B. Prices, photos and a real person
  {
    id: "b1",
    group: "b",
    order: 1,
    title: "Send 6 real photos: Jay, the van, 4 finished jobs (at least 1 camera install)",
    who: ["Jaswanth", "Jay"],
    why: "Every photo on the site is stock. The checker saw no face.",
    needs: "Nothing",
  },
  {
    id: "b2",
    group: "b",
    order: 2,
    title: "Give price ranges: garage repair \"from\", opener installed \"from\", 2 or 3 camera packages",
    who: ["Jaswanth", "Jay"],
    why: "The camera planner and the door planner left because they could not compare a \"free quote\".",
    needs: "Nothing",
  },
  {
    id: "b3",
    group: "b",
    order: 3,
    title: "Confirm 3 facts: is there a warranty, can you usually come the same day, and by what time you call back a form sent after hours",
    who: ["Jaswanth"],
    why: "The stuck-door homeowner wanted to know how soon.",
    needs: "Nothing",
  },
  {
    id: "b4",
    group: "b",
    order: 4,
    title: "Add the prices and the real photos to the garage, opener and camera pages",
    who: ["Claude"],
    why: "Same visitors as b2.",
    needs: `b1, b2, ${SHIP_IT}`,
  },
  {
    id: "b5",
    group: "b",
    order: 5,
    title: "About page with Jay's name and photo, and a call-back time on the quote form",
    who: ["Claude"],
    why: "\"Who is coming to my house?\"",
    needs: `b1, b3, ${SHIP_IT}`,
  },

  // C. Be found on Google (the biggest leak)
  {
    id: "c1",
    group: "c",
    order: 1,
    title: "Upload the real photos to the Google Business Profile",
    who: ["Jaswanth"],
    why: "Google Maps showed the profile only 129 times in 90 days.",
    needs: "b1",
  },
  {
    id: "c2",
    group: "c",
    order: 2,
    title: "Write 4 weekly posts for the Google profile",
    who: ["Claude"],
    why: "A live profile ranks better in the map.",
    needs: "Jaswanth approves each post",
  },
  {
    id: "c3",
    group: "c",
    order: 3,
    title: "Open accounts on HomeStars, Yelp, Bing Places and BBB (Claude writes the text)",
    who: ["Jaswanth"],
    why: "Garage searches are mostly directory pages. JD is on none.",
    needs: "Nothing",
  },
  {
    id: "c4",
    group: "c",
    order: 4,
    title: "Add jdgaragedoors.ca to Google Search Console and submit its sitemap",
    who: ["Claude"],
    why: "The garage-only site is how JD gets off page 2.",
    needs: "Jaswanth verifies the domain",
  },

  // D. See the visitors and the calls
  {
    id: "d1",
    group: "d",
    order: 1,
    title: "Say yes or no to two switches: Google Signals (age and gender) and Microsoft Clarity (replays of real visits)",
    who: ["Jaswanth"],
    why: "Without them nobody can see age, gender or what people look at.",
    needs: "Nothing",
  },
  {
    id: "d2",
    group: "d",
    order: 2,
    title: "Add 3 tick boxes on the Leads page: age band, man or woman, \"how did you find us\"",
    who: ["Claude"],
    why: "With about 7 leads a month this is the most reliable source.",
    needs: SHIP_IT,
  },
  {
    id: "d3",
    group: "d",
    order: 3,
    title: "Clean the counting: stop counting the admin panel, Toronto time, remove the fake \"conversion\", turn on the own-visits filter",
    who: ["Claude"],
    why: "A third of the counted visits are not customers.",
    needs: "Jaswanth's OK",
  },
  {
    id: "d4",
    group: "d",
    order: 4,
    title: "Write down every phone call this week on the Leads page, missed calls too",
    who: ["Jay"],
    why: "23 call taps on Google, 11 calls logged. Nobody knows how many were missed.",
    needs: "Nothing",
  },
  {
    id: "d5",
    group: "d",
    order: 5,
    title: "Call 5 past customers and ask: why did you choose us, and what almost stopped you?",
    who: ["Jay"],
    why: "Five real answers beat every guess in the report.",
    needs: "Nothing",
  },
  // E. Run the digital media from Telegram
  {
    id: "e1",
    group: "e",
    order: 1,
    title: "Ask the Telegram bot for the numbers: visitors, calls and leads this week",
    who: ["Claude"],
    why: "You get the week's numbers in one message, without opening Google Analytics.",
    needs: "Nothing",
  },
  {
    id: "e2",
    group: "e",
    order: 2,
    title: "Search leads from Telegram: \"leads this week\" or \"find lead\" with a name or phone number",
    who: ["Claude"],
    why: "You and Jay can look up a customer from the phone in seconds.",
    needs: "Your yes to a read-only key for the leads",
  },
  {
    id: "e3",
    group: "e",
    order: 3,
    title: "Instagram and Facebook posts from Telegram: the bot drafts the picture and caption, you reply \"post it\"",
    who: ["Claude", "Jaswanth"],
    why: "Posting takes one message. Nothing goes out without your \"post it\".",
    needs: "You connect the JD Home Instagram and Facebook once",
  },
  {
    id: "e4",
    group: "e",
    order: 4,
    title: "Emails from Telegram: the bot drafts the email to a lead or customer, you reply \"send it\"",
    who: ["Claude", "Jaswanth"],
    why: "Follow-ups and quotes go out the same day. Nothing is sent without your \"send it\".",
    needs: "You choose the sending email address and connect it once",
  },
  {
    id: "e5",
    group: "e",
    order: 5,
    title: "One \"help\" message in Telegram that lists everything the bot can do",
    who: ["Claude"],
    why: "You and your client do not have to remember the commands.",
    needs: "e1",
  },
  // F. Social media in the admin page
  {
    id: "f1",
    group: "f",
    order: 1,
    title: "New \"Social\" page in the admin: followers, posts and reach for Instagram and Facebook",
    who: ["Claude"],
    why: "One place to see if the social media is growing.",
    needs: "e3",
  },
  {
    id: "f2",
    group: "f",
    order: 2,
    title: "Post calendar on the Social page: what is planned, what is waiting for your yes, what is posted",
    who: ["Claude"],
    why: "You see the whole month at a glance and nothing is posted twice.",
    needs: "f1",
  },
  {
    id: "f3",
    group: "f",
    order: 3,
    title: "Approve or reject a drafted post from the admin page",
    who: ["Claude", "Jaswanth"],
    why: "Same yes or no as in Telegram, from the computer.",
    needs: "f2",
  },
  {
    id: "f4",
    group: "f",
    order: 4,
    title: "Google reviews and Google profile numbers on the Social page",
    who: ["Claude"],
    why: "Reviews bring more calls than posts. New reviews should not sit unanswered.",
    needs: "f1",
  },
  {
    id: "f5",
    group: "f",
    order: 5,
    title: "Weekly upkeep list on the Social page: comments, messages and reviews waiting for an answer",
    who: ["Claude", "Jay"],
    why: "Upkeep becomes a short list to tick, not something to remember.",
    needs: "f1",
  },
];

/**
 * Short labels used when another task names this one in "Needs" (e.g. b4 needs
 * b1 → "b1 · 6 real photos"). Display only; the task title is unchanged.
 */
export const TODO_SHORT_TITLES: Record<string, string> = {
  a1: "Phone + hours",
  a2: "Google stars",
  a3: "Garage repair first",
  a4: "Remove logo tiles",
  a5: "Speed review",
  b1: "6 real photos",
  b2: "Price ranges",
  b3: "3 facts",
  b4: "Prices + photos on pages",
  b5: "About page",
  c1: "Photos on Google profile",
  c2: "4 Google posts",
  c3: "Directory accounts",
  c4: "Search Console",
  d1: "Two switches",
  d2: "3 tick boxes",
  d3: "Clean the counting",
  d4: "Log every call",
  d5: "Call 5 customers",
  e1: "Weekly numbers",
  e3: "Social posts",
  f1: "Social page",
  f2: "Post calendar",
};
