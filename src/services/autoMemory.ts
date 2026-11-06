/**
 * Automatic memory: the companion picks up facts about the user from normal
 * conversation, so nobody has to say "remember that…".
 *
 * Two layers:
 *  1. Instant on-device pattern matching (works offline): "I live in…",
 *     "my sister is called…", "I'm allergic to…", "I love…", etc.
 *  2. When online, a small AI call reads the latest exchange and decides what
 *     is worth keeping long-term, and which older facts it replaces.
 *
 * Everything is stored on the device alongside the rest of the user profile.
 */
import { loadUserProfile, saveUserProfile, UserProfile } from './userProfile';

const MAX_FACTS = 80;

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function tidy(s: string) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/[\s,;:.!?]+$/, '')
    .replace(/\s+(?:now|currently|these days|at the moment|right now|lol|haha)$/i, '')
    .trim();
}

/** Rewrites first person ("my", "I'm") into a note about the user ("their", "they're"). */
function toThirdPerson(s: string) {
  return s
    .replace(/\bI am\b|\bI'm\b|\bIm\b/gi, 'they are')
    .replace(/\bI've\b/gi, 'they have')
    .replace(/\bI'll\b/gi, 'they will')
    .replace(/\bI\b/g, 'they')
    .replace(/\bmy\b/gi, 'their')
    .replace(/\bmine\b/gi, 'theirs')
    .replace(/\bme\b/gi, 'them')
    .replace(/\bmyself\b/gi, 'themselves');
}

/**
 * Topic key for facts that should replace each other, e.g. a new
 * "Lives in Lagos" replaces an old "Lives in Abuja".
 */
function slotOf(fact: string): string | null {
  const f = fact.toLowerCase();
  const m =
    f.match(/^(lives in|works as|works at|studies|is studying|is from|birthday is|is \d+ years old)/) ||
    f.match(/^(their [a-z]+(?: [a-z]+)?)(?: is| are| was)\b/);
  if (!m) return null;
  return m[1].replace(/^is studying$/, 'studies').replace(/^is \d+ years old$/, 'age');
}

interface Candidate {
  text: string;
  name?: string;
}

const NOT_ABOUT_SELF = /^(?:not sure|sure|sorry|fine|okay|ok|good|great|done|here|back|ready|kidding|joking|just|trying|wondering|asking|curious|confused|tired of you|going to ask|gonna)\b/i;

/** Fast, offline extraction of personal facts from what the user said. */
export function extractLocalMemories(input: string): Candidate[] {
  const out: Candidate[] = [];
  // Questions rarely state facts about the speaker.
  const sentences = input
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !/\?\s*$/.test(s));

  for (const raw of sentences) {
    const s = raw.replace(/^(?:so|well|also|and|but|btw|by the way|actually|oh|um|hey)[,\s]+/i, '');
    let m: RegExpMatchArray | null;

    if ((m = s.match(/^(?:my name is|call me|i go by)\s+([A-Z][\w'-]{1,30})(?:\b|$)/i))) {
      out.push({ text: `Name is ${m[1]}`, name: m[1][0].toUpperCase() + m[1].slice(1) });
    }
    if ((m = s.match(/\bi (?:live|stay|am living) in\s+([^,.!?]{2,40})/i))) {
      out.push({ text: `Lives in ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi(?:'m| am) (?:originally )?from\s+([^,.!?]{2,40})/i))) {
      out.push({ text: `Is from ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi work (?:as an?|as)\s+([^,.!?]{2,50})/i))) {
      out.push({ text: `Works as ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi work (?:at|for)\s+([^,.!?]{2,50})/i))) {
      out.push({ text: `Works at ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi(?:'m| am) (?:a |an )?(student|teacher|nurse|doctor|developer|programmer|engineer|designer|lawyer|writer|artist|musician|chef|accountant|entrepreneur|freelancer|[a-z]+ (?:student|engineer|developer|designer|teacher))\b/i))) {
      out.push({ text: `Is a ${m[1].toLowerCase()}` });
    }
    if ((m = s.match(/\bi(?:'m| am) (?:studying|doing a degree in|majoring in)\s+([^,.!?]{2,50})/i)) || (m = s.match(/\bi study\s+([^,.!?]{2,50})/i))) {
      out.push({ text: `Studies ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi(?:'m| am) (\d{1,2}) (?:years old|yrs old|y\/o)\b/i)) || (m = s.match(/\bi(?:'m| am) (\d{1,2})\s*$/i))) {
      out.push({ text: `Is ${m[1]} years old` });
    }
    if ((m = s.match(/\bmy birthday is\s+([^,.!?]{3,30})/i))) {
      out.push({ text: `Birthday is ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi(?:'m| am) allergic to\s+([^,.!?]{2,40})/i))) {
      out.push({ text: `Is allergic to ${tidy(m[1])}` });
    }
    if ((m = s.match(/\bi (?:really |absolutely |kind of |kinda )?(love|like|enjoy|hate|can't stand|dislike|prefer)\s+([^,.!?]{3,60})/i))) {
      const obj = tidy(m[2]);
      // Skip "I like that", "I love it", "I like how you…", which are reactions, not preferences.
      if (!/^(?:it|that|this|you|how|when|what|the way|your)\b/i.test(obj)) {
        const verb = m[1].toLowerCase() === "can't stand" ? 'Can\'t stand' : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + 's';
        out.push({ text: `${verb} ${toThirdPerson(obj)}` });
      }
    }
    if ((m = s.match(/\bmy (wife|husband|partner|boyfriend|girlfriend|son|daughter|mum|mom|dad|mother|father|brother|sister|best friend|friend|dog|cat|boss|baby|kid)(?:'s name)? is (?:called |named )?([A-Z][\w'-]{1,24})\b/))) {
      out.push({ text: `Their ${m[1].toLowerCase()} is called ${m[2]}` });
    }
    if ((m = s.match(/\bmy (favou?rite [a-z]+(?: [a-z]+)?) is\s+([^,.!?]{2,50})/i))) {
      out.push({ text: `Their ${m[1].toLowerCase()} is ${tidy(m[2])}` });
    }
    if ((m = s.match(/\bi(?:'ve got| have got| have)\s+((?:a |an |two |three |\d+ )?(?:[a-z]+ ){0,2}?(?:dogs?|cats?|kids?|sons?|daughters?|children|brothers?|sisters?|exams?|job interview|interview|test)\b[^,.!?]{0,50})/i))) {
      out.push({ text: `Has ${toThirdPerson(tidy(m[1]))}` });
    }
    if ((m = s.match(/\bi(?:'m| am) (?:trying|planning|hoping|learning|going) to\s+([^,.!?]{3,60})/i)) && !NOT_ABOUT_SELF.test(m[1])) {
      if (!/^(?:ask|say|tell|check|see)\b/i.test(m[1])) out.push({ text: `Wants to ${toThirdPerson(tidy(m[1]))}` });
    }
    if ((m = s.match(/\bi(?:'m| am) learning\s+([^,.!?]{2,40})/i))) {
      out.push({ text: `Is learning ${tidy(m[1])}` });
    }
  }
  return out;
}

/** Adds facts, skipping duplicates and replacing older facts about the same thing. */
export function storeFacts(candidates: Candidate[], removeTexts: string[] = []): number {
  if (!candidates.length && !removeTexts.length) return 0;
  const profile: UserProfile = loadUserProfile();
  let facts = [...profile.facts];
  let added = 0;

  if (removeTexts.length) {
    const drop = new Set(removeTexts.map(norm));
    facts = facts.filter((f) => !drop.has(norm(f.text)));
  }

  for (const c of candidates) {
    if (c.name) {
      profile.name = c.name;
      added++;
      continue;
    }
    const text = tidy(c.text).slice(0, 160);
    if (text.length < 4) continue;
    const age = text.match(/^is (\d{1,3}) years old$/i);
    if (age) profile.age = parseInt(age[1], 10);
    const n = norm(text);
    if (facts.some((f) => norm(f.text) === n || norm(f.text).includes(n))) continue;
    const slot = slotOf(text);
    if (slot) facts = facts.filter((f) => slotOf(f.text) !== slot);
    // A more detailed version of an existing fact replaces it.
    facts = facts.filter((f) => !n.includes(norm(f.text)));
    facts.push({ id: uid(), text: text[0].toUpperCase() + text.slice(1), at: Date.now() });
    added++;
  }

  profile.facts = facts.slice(-MAX_FACTS);
  saveUserProfile(profile);
  return added;
}

/** Cheap check so the AI memory call only runs when the user talked about themselves. */
function mentionsSelf(text: string) {
  return /\b(i|i'm|im|i've|i'd|i'll|my|me|mine|myself|we|our|us)\b/i.test(text) && text.trim().length >= 8;
}

/**
 * Called after every exchange. Saves what it can right away on-device, then
 * (when online) asks the AI what else is worth remembering.
 */
export async function learnFromExchange(userInput: string, companionReply: string): Promise<void> {
  try {
    storeFacts(extractLocalMemories(userInput));
  } catch {
    /* never let memory break chat */
  }

  if (!mentionsSelf(userInput)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const profile = loadUserProfile();
    const res = await fetch('/api/remember', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userMessage: userInput.slice(0, 2000),
        companionReply: companionReply.slice(0, 1000),
        knownName: profile.name,
        knownFacts: profile.facts.map((f) => f.text),
      }),
      signal: controller.signal,
    });
    if (!res.ok) return;
    const data = await res.json();
    const add: Candidate[] = Array.isArray(data?.add)
      ? data.add.filter((t: unknown) => typeof t === 'string' && t.trim()).slice(0, 5).map((t: string) => ({ text: t }))
      : [];
    const remove: string[] = Array.isArray(data?.remove) ? data.remove.filter((t: unknown) => typeof t === 'string') : [];
    if (typeof data?.name === 'string' && /^[\p{L}][\p{L}' -]{0,30}$/u.test(data.name.trim())) {
      add.unshift({ text: `Name is ${data.name.trim()}`, name: data.name.trim() });
    }
    storeFacts(add, remove);
  } catch {
    /* offline or timed out: the on-device pass already ran */
  } finally {
    clearTimeout(timeout);
  }
}
