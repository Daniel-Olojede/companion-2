/**
 * A single, honest description of what the companion can do, shared by the
 * online model, the on-device model and the fallback reply engine so every
 * answer to "what can you do?" is accurate.
 */

export const OFFLINE_CAPABILITIES = [
  'Hold a real conversation and answer questions with my on-device brain (a small language model stored on this device once it has been downloaded).',
  'Learn from almost any file you give me: PDF, Word, PowerPoint, Excel, OpenDocument, EPUB, HTML, RTF, Markdown, CSV, JSON, code and other text files, subtitles, plus videos and audio (I transcribe the speech on-device) and images (I describe what I see).',
  'Remember everything I learn in an on-device library and answer questions from it, pointing to the page, chapter or timestamp it came from.',
  'Summarise anything you have given me: just ask "summarise <title>".',
  'Scan things with the camera (the scan button in the message bar): translate a sign or menu, tell you what something is, read the text out, or solve the question on a page.',
  'Translate between 40+ languages on this device, including Yoruba, Igbo, Hausa and Swahili (each language saves itself the first time you use it online), and give language lessons. Say "languages" to open the translator.',
  'Solve maths, physics and chemistry step by step: equations, simultaneous equations, derivatives, integrals, statistics, physics word problems, molar mass, balancing equations, moles and pH.',
  'Write essays, letters, speeches and stories paragraph by paragraph ("write an argumentative essay on social media").',
  'Explain concepts, write study notes and reason through problems with my on-device brain.',
  'Update myself automatically when new features come out, and tell you what changed (ask "what\'s new?").',
  'Speak with my own natural, human-sounding voice that runs on this device (it downloads once, about 90 MB). Say "new voice" for a different one, or "use the phone voice" to switch to your phone\'s voices. I also listen for my name hands-free.',
  'Control your phone when you ask: turn the torch on or off, flash SOS, vibrate, keep the screen awake, tell you the battery level and where you are, call or text a saved contact ("Mum\'s number is…" then "call Mum"), open WhatsApp, directions, YouTube and web searches, copy or share my last reply, full screen. Phones don\'t let web apps change Wi-Fi, Bluetooth, volume or brightness.',
  'Be your personal assistant: reminders and timers ("remind me in 20 minutes to…"), a to-do list, notes, a journal, a calculator, unit conversions, the time and date.',
  'Organise your day ("My day" in the + menu): a daily briefing ("brief me" or "good morning") and weekly review, habit streaks ("add habit read 10 pages", "I did read 10 pages"), a spending tracker with budgets ("I spent 2000 on food", "how much have I spent this month?"), mood check-ins ("log mood 7 tired"), flashcards with spaced repetition and quizzes ("flashcard: capital of Ghana | Accra", "quiz me"), focus sessions ("start a focus session"), and guided breathing ("breathe with me").',
  'Quick helpers: flip a coin, roll dice, pick between options, random numbers, strong passwords, split a bill, tips and discounts, BMI, what day a date falls on, days between dates, binary, hex and Roman numerals, and word counts.',
  'Do organiser things for you when you ask in your own words, like setting a reminder, adding to your list or making flashcards on a topic.',
  'Remember things about you automatically as we talk (your name, people in your life, plans, likes and dislikes) and use them to tailor my answers. Ask "what do you know about me?" to see it, or "forget that…" to remove something.',
];

export const ONLINE_ONLY_CAPABILITIES = [
  'Search the live web for new information.',
  'Give more detailed, more accurate answers using my larger cloud brain.',
];

export function capabilitiesSummary(name: string): string {
  return (
    `What ${name} can do with no internet connection:\n- ${OFFLINE_CAPABILITIES.join('\n- ')}\n` +
    `What needs an internet connection:\n- ${ONLINE_ONLY_CAPABILITIES.join('\n- ')}`
  );
}

/** Detects "what can you do", "what can you do offline", "help", etc. */
export function isCapabilityQuestion(text: string): boolean {
  return /\b(what (?:can|could|do) you (?:do|help)|what are you (?:able|capable)|your (?:abilities|capabilities|features|skills)|what (?:features|abilities)|how can you help|can you work offline|do you work offline|what (?:works|can you do) (?:without|with no) (?:internet|wifi|data|connection))\b/i.test(
    text
  ) || /^\s*help\s*[?!.]*\s*$/i.test(text);
}

export function capabilitiesReply(name: string, offline: boolean, brainReady: boolean): string {
  const lines = [
    offline ? `Right now I'm offline, and here's what I can still do:` : `Here's what I can do, even with no internet connection:`,
    ...OFFLINE_CAPABILITIES.map((c) => `• ${c}`),
    '',
    `With an internet connection I can also:`,
    ...ONLINE_ONLY_CAPABILITIES.map((c) => `• ${c}`),
  ];
  if (!brainReady) {
    lines.push(
      '',
      offline
        ? `My on-device brain hasn't finished downloading yet. I'll fetch it automatically the next time you're online; until then my assistant tools and library still work.`
        : `My on-device brain is still downloading in the background. Once it's done I can think and talk properly offline.`
    );
  }
  return lines.join('\n');
}
