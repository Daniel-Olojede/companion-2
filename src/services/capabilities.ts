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
  'Scan anything with the camera: say "what is this?", "translate this", "read this" or "solve this", or tap the scan button. I read the text in the photo and describe what I see on-device, then translate it, explain it or solve it.',
  'Solve maths and physics problems step by step (equations are solved exactly), write essays, stories, letters and reports, explain concepts, translate, write study notes and teach language phrases (with my on-device brain).',
  'Use the phone for you: call or text someone ("text Mum I\'m on my way"), open apps ("open WhatsApp"), get directions, turn the flashlight on or off, set alarms, check the battery, keep the screen on, copy or share things. System switches like Wi-Fi or volume have to be flipped by you, but I can open settings.',
  'Speak my replies aloud with your device voices and listen for my name hands-free.',
  'Be your personal assistant: reminders and timers ("remind me in 20 minutes to…"), a to-do list, notes, a journal, a calculator, unit conversions, the time and date.',
  'Remember things about you automatically as we talk (your name, people in your life, plans, likes and dislikes) and use them to tailor my answers. Ask "what do you know about me?" to see it, or "forget that…" to remove something.',
];

export const ONLINE_ONLY_CAPABILITIES = [
  'Search the live web for new information.',
  'Give more detailed, more accurate answers using my larger cloud brain.',
  'Read photos even more accurately using my cloud vision.',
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
        : `I'm still waking up, so give me a minute before the big questions.`
    );
  }
  return lines.join('\n');
}
