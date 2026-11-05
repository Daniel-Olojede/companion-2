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
  'Reason through maths and logic problems step by step, explain concepts, translate, write study notes and teach language phrases (with my on-device brain).',
  'Speak my replies aloud with your device voices and listen for my name hands-free.',
];

export const ONLINE_ONLY_CAPABILITIES = [
  'Search the live web for new information.',
  'Give more detailed, more accurate answers using my larger cloud brain.',
  'Read the text inside photos and scanned images (offline I can only give a short caption).',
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
      `My on-device brain isn't downloaded yet, so offline I can only answer from what I've learned. Tap the brain button at the top while you're connected to download it once (about 500 MB), then I can think, reason and talk properly offline. The same download also fetches my speech and image models.`
    );
  }
  return lines.join('\n');
}
