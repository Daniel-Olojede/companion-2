/**
 * Release notes shown in the "What's new" screen after the app updates itself.
 *
 * HOW TO ADD A RELEASE: put a new entry at the TOP of RELEASES with a higher
 * version number. Every installed copy of the app picks up the new version
 * automatically (see src/main.tsx) and shows these notes once.
 */
export interface Release {
  version: number;
  date: string;
  title: string;
  features: { name: string; detail: string; tryIt?: string }[];
}

export const RELEASES: Release[] = [
  {
    version: 9,
    date: '2026-11-06',
    title: 'Your time, your language',
    features: [
      {
        name: 'Country and language',
        detail: "Pick your country and language and I keep to your local time and talk to you in your language, including reminders, briefings and the mic. When you're offline I use a language pack saved on your phone.",
        tryIt: 'Say "change my language"',
      },
      {
        name: 'Who I am',
        detail: "I chose my own gender and background, and I'm about your age, so it feels like talking to a friend. You can see it under About me.",
      },
    ],
  },
  {
    version: 8,
    date: '2026-11-06',
    title: 'I can organise your day now',
    features: [
      {
        name: 'My day',
        detail: 'A new screen in the + menu with your to-dos, reminders, habit streaks, spending, flashcards and mood in one place. Tap a habit or to-do to tick it off. Everything stays on your phone and works offline.',
        tryIt: 'Say "brief me" or "good morning"',
      },
      {
        name: 'Habits and streaks',
        detail: 'Tell me a habit you want to build and check in each day. I keep your streaks and cheer you on.',
        tryIt: 'Say "add habit read 10 pages", then "I did read 10 pages"',
      },
      {
        name: 'Spending and budgets',
        detail: 'Tell me what you spend and I sort it into food, transport, bills and so on, and warn you when you get close to your budget.',
        tryIt: 'Say "I spent 2500 on lunch" or "how much have I spent this month?"',
      },
      {
        name: 'Flashcards that stick',
        detail: 'Make flashcards and I quiz you. Cards you know come back less often, ones you miss come back soon, so revision takes less time. When my brain is ready I can make a set on any topic for you.',
        tryIt: 'Say "flashcard: capital of Ghana | Accra", then "quiz me"',
      },
      {
        name: 'Mood, focus and calm',
        detail: 'Quick mood check-ins with a two-week trend, focus sessions that tell you when to take a break, and guided breathing when things feel like a lot.',
        tryIt: 'Say "log mood 7 tired", "start a focus session" or "breathe with me"',
      },
      {
        name: 'Handy little tools',
        detail: 'Flip a coin, roll dice, pick for you, make a strong password, split a bill, tips and discounts, BMI, what day a date falls on, Roman numerals and binary, word counts and a weekly review.',
        tryIt: 'Say "split 9000 between 3 people"',
      },
      {
        name: 'I act on what you ask',
        detail: "Ask in your own words, like \"help me remember the planets\" or \"I need to call the bank later\", and I'll make the flashcards or set the reminder myself, online or offline.",
      },
    ],
  },
  {
    version: 7,
    date: '2026-11-06',
    title: 'A voice of my own, and phone control',
    features: [
      {
        name: 'A natural, human-sounding voice',
        detail: "I now speak with a neural voice that runs right on your phone instead of the robotic built-in one. It downloads once (about 90 MB) in the background and then works offline. My voice is a blend made just for me, so nobody else's companion sounds the same.",
        tryIt: 'Say "new voice" or "sound like a man"',
      },
      {
        name: 'Uniquely yours',
        detail: 'Every companion now has its own name, personality, sense of humour, quirks, likes, dislikes and favourites, and no two users get the same one. Tap my name at the top to see mine.',
        tryIt: 'Ask "what\'s your favourite food?"',
      },
      {
        name: 'Phone control by voice',
        detail: 'Ask me to turn the torch on or off, flash SOS, vibrate, keep the screen on, check the battery, find where you are, call or text someone you\'ve saved, open WhatsApp, get directions or play something on YouTube.',
        tryIt: 'Say "turn on the torch"',
      },
    ],
  },
  {
    version: 6,
    date: '2026-11-06',
    title: 'Scan, languages, science solver and essays',
    features: [
      {
        name: 'Scan anything',
        detail: 'Tap the camera in the message bar and point it at a sign, menu, page or object. Ask me to translate it, say what it is, read the text out, or solve the question in it. Reading and translating text work offline. Recognising objects offline needs a one-time 250 MB image download the first time you ask "What is this?" online.',
        tryIt: 'Tap the camera, then "Translate this"',
      },
      {
        name: 'Languages, offline',
        detail: 'Translate between 40+ languages, including Yoruba, Igbo, Hausa and Swahili, right on your phone. Each language saves itself the first time you use it, then works with no internet.',
        tryIt: 'Say "languages" or "translate good morning to French"',
      },
      {
        name: 'Maths, physics and chemistry solver',
        detail: 'Step-by-step working for equations, simultaneous equations, derivatives, integrals, statistics, physics word problems, molar mass, balancing equations, moles and pH. All offline.',
        tryIt: 'Ask "solve x^2 - 5x + 6 = 0" or "balance H2 + O2 -> H2O"',
      },
      {
        name: 'Essay writer',
        detail: 'I plan an essay (introduction, main points, conclusion) and write it paragraph by paragraph, offline.',
        tryIt: 'Say "write an argumentative essay on social media"',
      },
      {
        name: 'Automatic updates',
        detail: "I now update myself whenever there's something new and tell you what changed, like this.",
        tryIt: 'Say "what\'s new" any time',
      },
    ],
  },
];

export const APP_VERSION = RELEASES[0].version;
const SEEN_KEY = 'companion_seen_version';

/** Releases the user hasn't seen yet (newest first). */
export function unseenReleases(): Release[] {
  let seen = 0;
  try {
    seen = Number(localStorage.getItem(SEEN_KEY) || 0);
  } catch {
    /* ignore */
  }
  return RELEASES.filter((r) => r.version > seen);
}

export function markReleasesSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, String(APP_VERSION));
  } catch {
    /* ignore */
  }
}

export function isWhatsNewQuestion(text: string): boolean {
  return /\b(what'?s new|whats new|what is new|new features|what changed|latest update|release notes|changelog)\b/i.test(text);
}

export function whatsNewText(releases: Release[] = RELEASES.slice(0, 1)): string {
  return releases
    .map(
      (r) =>
        `${r.title}\n\n` +
        r.features.map((f) => `• ${f.name}: ${f.detail}${f.tryIt ? `\n  Try: ${f.tryIt}` : ''}`).join('\n\n')
    )
    .join('\n\n');
}
