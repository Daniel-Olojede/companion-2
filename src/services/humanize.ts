/**
 * Strips the stock phrases that make replies sound like a chatbot
 * ("Great question!", "I hope this helps!", "As an AI…") and smooths out
 * punctuation that reads badly aloud. Applied to every conversational reply,
 * online or on-device, as a safety net on top of the prompt instructions.
 */

const OPENERS = [
  /^(?:what a |that's a |that is a )?(?:great|good|excellent|fantastic|interesting|wonderful|fair) (?:question|point|idea)[!.,]?\s*/i,
  /^(?:certainly|absolutely|of course|sure thing|definitely|great|excellent)[!.,]+\s*/i,
  /^(?:i'?d|i would) (?:be )?(?:happy|glad|delighted) to help(?: (?:you )?with (?:that|this))?[!.,]?\s*/i,
  /^i(?:'m| am) (?:happy|glad) (?:to help|you asked)[!.,]?\s*/i,
  /^(?:thanks|thank you) for (?:asking|sharing|your question)[!.,]?\s*/i,
];

const CLOSERS = [
  /\s*(?:i )?hope (?:this|that) helps[!.]*(?:\s*😊)?\s*$/i,
  /\s*(?:please )?(?:let me know|feel free to (?:ask|reach out|let me know)) if (?:you )?(?:have|need|want|'d like|would like) (?:any )?(?:more|other|further|additional)?\s*(?:questions?|help|clarification|assistance|anything else)[^.!?]*[.!?]*\s*$/i,
  /\s*(?:is there )?anything else (?:i can help (?:you )?with|you(?:'d like| would like) to (?:know|discuss))\??\s*$/i,
  /\s*happy to help(?: further)?[!.]*\s*$/i,
];

const PHRASES: [RegExp, string][] = [
  [/\bas an ai(?: language model)?,?\s*/gi, ''],
  [/\bas a language model,?\s*/gi, ''],
  [/\bi don't have personal (?:feelings|opinions|experiences)(?: or (?:feelings|opinions|experiences))?,? but\s*/gi, ''],
  [/\bit(?:'s| is) (?:important|worth) (?:to note|noting) that\s*/gi, ''],
  [/\bin (?:summary|conclusion),\s*/gi, 'So, '],
  [/\bdelve into\b/gi, 'get into'],
  [/\bdelving into\b/gi, 'getting into'],
  [/\bdive deep(?:er)? into\b/gi, 'look at'],
];

function capitalise(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function humanizeReply(text: string): string {
  if (!text) return text;
  let out = text.trim();
  const original = out;

  for (let i = 0; i < 2; i++) for (const re of OPENERS) out = out.replace(re, '');
  for (let i = 0; i < 2; i++) for (const re of CLOSERS) out = out.replace(re, '');
  for (const [re, rep] of PHRASES) out = out.replace(re, rep);

  // Em dashes read like written prose; commas sound more natural spoken.
  out = out.replace(/\s*—\s*/g, ', ').replace(/\s+–\s+/g, ', ');
  // Markdown bold/italics/headings.
  out = out.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/(^|\s)\*(\S.*?\S)\*(?=\s|$|[.,!?])/g, '$1$2');
  out = out.replace(/,\s*,/g, ',').replace(/[ \t]{2,}/g, ' ').trim();

  // Never strip a reply down to nothing.
  if (out.length < 2) return original;
  return capitalise(out);
}
