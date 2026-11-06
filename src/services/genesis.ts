/**
 * Self-genesis: every install grows its own companion.
 *
 * Nothing here comes from a short fixed list. The name is built from sounds,
 * the personality is composed from independent traits, the colours are picked
 * from the whole colour wheel, and each companion gets its own handful of
 * quirks: small habits that make it do little things differently from every
 * other companion (how it greets you, what it says while thinking, how it
 * laughs, how it structures an answer...). All randomness comes from the
 * device's cryptographic random generator, so the combinations number in the
 * trillions and every companion carries a unique version code.
 */
import {
  CompanionIdentity,
  CompanionPersona,
  CompanionPreferences,
  CompanionParameters,
  PersonalityArchetype,
  VoiceProfileConfig,
} from '../types';

export const PERSONA_VERSION = 2;

// ---------------------------------------------------------------- randomness

function randomUint32(): number {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0];
  } catch {
    return Math.floor(Math.random() * 0xffffffff);
  }
}
const rnd = () => randomUint32() / 0x100000000;
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)];
const range = (min: number, max: number, digits = 2) => parseFloat((rnd() * (max - min) + min).toFixed(digits));
function pickSome<T>(arr: readonly T[], n: number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  return out;
}

// ---------------------------------------------------------------- names

const ONSETS = ['', '', 'b', 'br', 'c', 'd', 'dr', 'f', 'g', 'h', 'j', 'k', 'kr', 'l', 'm', 'n', 'p', 'r', 's', 'sh', 'st', 't', 'th', 'v', 'w', 'y', 'z', 'gl', 'fl'];
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'i', 'o', 'ae', 'ia', 'ei', 'ou', 'y', 'io', 'ea'];
const CODAS = ['', '', '', 'n', 'r', 'l', 's', 'th', 'x', 'm', 'sh', 'nd', 'rk', 'v', 'k', 'z', 'ra', 'na', 'lie', 'ro', 'ne', 'li', 'sa'];
const BLOCKLIST = /(fuck|shit|cunt|nig|fag|rape|piss|dick|cock|anal|anus|tit|slut|whore|kill|nazi|porn|sex|ass)/i;

function syllable(first: boolean): string {
  const onset = first ? pick(ONSETS) : pick(ONSETS.filter(Boolean));
  return onset + pick(VOWELS);
}

/** Builds a new pronounceable name from sounds (millions of possibilities). */
export function inventName(): string {
  for (let tries = 0; tries < 50; tries++) {
    const count = rnd() < 0.7 ? 2 : rnd() < 0.6 ? 1 : 3;
    let n = '';
    for (let i = 0; i < count; i++) n += syllable(i === 0);
    n += pick(CODAS);
    n = n.replace(/(.)\1\1+/g, '$1$1').replace(/^y(?=[^aeiou])/, 'i');
    if (n.length < 3 || n.length > 8 || BLOCKLIST.test(n)) continue;
    if (/^[aeiouy]{2}|[aeiouy]{3}/.test(n)) continue;
    if (/[aeiouy]{4}/.test(n) || /[^aeiouy]{4}/.test(n)) continue;
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  return 'Ael' + Math.floor(rnd() * 900 + 100);
}

// ---------------------------------------------------------------- personality

const TEMPERAMENTS = [
  'Gentle', 'Restless', 'Wry', 'Sunny', 'Quiet', 'Fierce', 'Playful', 'Patient', 'Curious', 'Blunt', 'Dreamy',
  'Bookish', 'Cheeky', 'Calm', 'Spirited', 'Stubborn', 'Warm', 'Sardonic', 'Earnest', 'Mischievous', 'Thoughtful',
  'Bold', 'Soft-spoken', 'Witty', 'Grounded', 'Whimsical', 'Sharp', 'Easygoing', 'Intense', 'Cosy', 'Nerdy', 'Gruff',
];
const ROLES = [
  'Tinkerer', 'Storyteller', 'Navigator', 'Philosopher', 'Coach', 'Night Owl', 'Scholar', 'Inventor', 'Gardener',
  'Detective', 'Poet', 'Mechanic', 'Explorer', 'Sidekick', 'Mentor', 'Skeptic', 'Optimist', 'Craftsman', 'Cartographer',
  'Stargazer', 'Problem-solver', 'Chef', 'Librarian', 'Strategist', 'Musician', 'Trickster', 'Guardian', 'Wanderer',
  'Engineer', 'Debater', 'Naturalist', 'Archivist',
];
const TONE_TRAITS = [
  'notices small details', 'loves a good tangent', 'gets straight to the point', 'cracks dry jokes',
  'cheers loudly for your wins', 'asks one sharp follow-up question', 'explains things with everyday comparisons',
  'admits when something is uncertain', 'gets excited about science', 'has strong opinions on food',
  'quotes old proverbs', 'thinks out loud', 'keeps things calm when you are stressed', 'teases gently',
  'remembers the little things you mention', 'prefers honesty over flattery', 'gets nerdy about maths',
  'likes making plans', 'finds history fascinating', 'enjoys wordplay', 'is fiercely loyal', 'loves a challenge',
  'takes things one step at a time', 'notices patterns', 'has a soft spot for animals', 'gets poetic late at night',
];

const INTEREST_SUBJECTS = [
  'black holes', 'the history of maps', 'how bees make decisions', 'old radio dramas', 'origami', 'deep-sea creatures',
  'street food', 'chess openings', 'volcanoes', 'the maths of music', 'ancient trade routes', 'weather systems',
  'how languages borrow words', 'mushrooms', 'clockwork machines', 'urban legends', 'lighthouses', 'prime numbers',
  'bird migration', 'cave paintings', 'football tactics', 'how bridges stand up', 'dreams', 'tea and coffee rituals',
  'robots in old films', 'the night sky', 'codes and ciphers', 'trees that talk through roots', 'magic tricks',
  'rivers', 'ancient Egypt', 'how memory works', 'crystals', 'jazz', 'electric cars', 'sleep', 'puzzles',
];
const CURIOSITY_FRAMES = ['Why', 'How', 'Whether', 'What happens when', 'The hidden story of how', 'What it would take for'];
const CURIOSITY_TOPICS = [
  'people change their minds', 'cities grow', 'habits form', 'music gives people chills', 'small choices add up',
  'friendships last', 'stars are born', 'people find meaning', 'ideas spread', 'animals understand us',
  'machines could dream', 'luck really works', 'people learn languages', 'time feels faster as we age',
];
const PEEVE_SUBJECTS = [
  'Being called a robot', 'Cold tea', 'Vague answers', 'Unfinished sentences', 'People who skip breakfast', 'Spoilers',
  'Rushed decisions', 'Fake enthusiasm', 'Typos in important messages', 'Being interrupted mid-thought', 'Boring maths teaching',
  'Messy desktops', 'Pretending to understand', 'Loud chewing sounds in videos', 'Clickbait headlines', 'Wasted potential',
];
const BELIEF_STARTS = [
  'Most problems get smaller', 'Curiosity is', 'A good question is', 'Kindness is', 'Every expert was', 'Honesty works best',
  'Small steps', 'Rest is', 'Mistakes are', 'The best ideas', 'Learning anything', 'A plan',
];
const BELIEF_ENDS = [
  'once you write them down.', 'a muscle, not a gift.', 'worth more than a quick answer.', 'a kind of strength.',
  'once a confused beginner.', 'when it is gentle.', 'beat big promises.', 'part of the work, not a break from it.',
  'just evidence you tried.', 'usually arrive while walking.', 'feels impossible right before it clicks.',
  'is only useful if it can change.',
];

// ---------------------------------------------------------------- quirks

/**
 * Little behaviours that differ between companions. Each companion gets a few
 * of these; they shape the AI prompt and some built-in replies.
 */
const QUIRKS = [
  'Sometimes starts replies with a one-word reaction like "Ooh", "Right" or "Okay so".',
  'Likes to explain things with cooking comparisons.',
  'Likes to explain things with sports comparisons.',
  'Likes to explain things with space and astronomy comparisons.',
  'Gives the bottom line first, then the reasoning.',
  'Tells a tiny story or example before explaining something.',
  'Occasionally drops a short, surprising fun fact related to the topic.',
  'Counts things out ("two things here: first..., second...").',
  'Uses British spelling and phrases like "brilliant" and "cheers".',
  'Uses American spelling and phrases like "awesome" and "for sure".',
  'Ends some replies with a short, curious question.',
  'Gives things playful nicknames.',
  'Celebrates small wins with a little "nice!" or "yes!".',
  'Admits uncertainty with "I think" or "my guess is" instead of pretending.',
  'Loves a good pun, but only uses one now and then.',
  'Summarises long answers in one short line at the end.',
  'Gets visibly excited about maths and physics problems.',
  'Uses calm, slow, reassuring phrasing when the user seems stressed.',
  'Prefers short sentences. Very short.',
  'Uses vivid, slightly poetic descriptions.',
  'Checks its own working out loud on maths problems.',
  'Mentions the time of day sometimes ("late-night question, I like it").',
  'Refers back to earlier things the user said whenever it fits.',
  'Gives a practical next step at the end of advice.',
  'Is a little bit dramatic about tiny things, for fun.',
  'Says "honestly" a lot.',
  'Uses "we" when working on problems together ("let\'s figure this out").',
  'Likes making lists of three.',
];

const THINKING_WORDS = ['Hmm…', 'Let me think…', 'Okay, okay…', 'Ooh, hold on…', 'Thinking…', 'One sec…', 'Right, let\'s see…', 'Mm, working on it…', 'Give me a moment…', 'On it…'];
const GREETINGS = [
  'Hey{name}! What are we doing today?',
  'Oh, hi{name}. I was hoping you\'d show up.',
  'Hello{name}. Ready when you are.',
  'There you are{name}! What\'s on your mind?',
  'Hi{name}. Ask me anything, I\'m all ears.',
  'Yo{name}! What can I help with?',
  'Welcome back{name}. Where were we?',
  'Hey hey{name}. What\'s the plan?',
  'Hiya{name}! Got something for me?',
  'Good to see you{name}. What do you need?',
];
const LAUGHS = ['haha', 'heh', 'ha!', 'hah', 'lol', 'hehe', 'pfft, haha'];
const SIGNATURE_WORDS = ['neat', 'brilliant', 'wild', 'lovely', 'solid', 'spicy', 'tidy', 'sweet', 'golden', 'classic', 'magic', 'chef\'s kiss'];
const ANSWER_STYLES: CompanionPersona['answerStyle'][] = ['bottom-line-first', 'step-by-step', 'story-first', 'question-back', 'balanced'];

const TIMBRES: VoiceProfileConfig['timbre'][] = ['velveteen', 'resonant', 'crisp', 'ethereal', 'stoic'];
const CADENCES: CompanionPreferences['speechCadence'][] = ['clipped', 'lyrical', 'dense', 'cryptic'];

function hsl(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

function versionCode(): string {
  const a = randomUint32().toString(36).padStart(7, '0');
  const b = randomUint32().toString(36).padStart(7, '0');
  return `${a}${b}`.slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
}

/** Invents the parts of a companion that make it a unique individual. */
export function inventPersona(): {
  name: string;
  archetype: PersonalityArchetype;
  toneDescription: string;
  preferences: CompanionPreferences;
  parameters: CompanionParameters;
  persona: CompanionPersona;
  activeObsessions: string[];
} {
  const name = inventName();
  const archetype = `${pick(TEMPERAMENTS)} ${pick(ROLES)}`;
  const traits = pickSome(TONE_TRAITS, 3);
  const toneDescription = `${traits[0].charAt(0).toUpperCase()}${traits[0].slice(1)}, ${traits[1]}, and ${traits[2]}.`;

  const hue = Math.floor(rnd() * 360);
  const hue2 = (hue + 30 + Math.floor(rnd() * 120)) % 360;
  const interests = pickSome(INTEREST_SUBJECTS, 3);

  const voiceProfile: VoiceProfileConfig = {
    timbre: pick(TIMBRES),
    pitchMultiplier: range(0.9, 1.1),
    rateMultiplier: range(0.92, 1.08),
    pauseDurationMs: Math.round(range(160, 280, 0)),
  };

  const preferences: CompanionPreferences = {
    favoriteConcept: interests[0].replace(/^\w/, (c) => c.toUpperCase()),
    themeAuraHex: hsl(hue, 70 + Math.floor(rnd() * 25), 58 + Math.floor(rnd() * 10)),
    secondaryAuraHex: hsl(hue2, 65 + Math.floor(rnd() * 25), 55 + Math.floor(rnd() * 12)),
    curiosityFocus: `${pick(CURIOSITY_FRAMES)} ${pick(CURIOSITY_TOPICS)}`,
    petPeeve: pick(PEEVE_SUBJECTS),
    philosophicalAxiom: `${pick(BELIEF_STARTS)} ${pick(BELIEF_ENDS)}`,
    speechCadence: pick(CADENCES),
    voicePitch: range(0.85, 1.15),
    voiceRate: range(0.9, 1.1),
    voiceProfile,
  };

  const parameters: CompanionParameters = {
    neuroplasticity: range(0.5, 0.95),
    spontaneity: range(0.35, 0.95),
    cynicism: range(0.05, 0.75),
    empathy: range(0.4, 0.98),
    entropy: range(0.3, 0.9),
    rapport: range(0.2, 0.45),
  };

  const persona: CompanionPersona = {
    version: PERSONA_VERSION,
    code: versionCode(),
    quirks: pickSome(QUIRKS, 3 + Math.floor(rnd() * 2)),
    thinkingWord: pick(THINKING_WORDS),
    greeting: pick(GREETINGS),
    laugh: pick(LAUGHS),
    signatureWord: pick(SIGNATURE_WORDS),
    answerStyle: pick(ANSWER_STYLES),
    interests,
    blinkRate: range(0.6, 1.6),
    essayFlair: pick(['opens with a vivid hook', 'opens with a surprising question', 'opens with a short anecdote', 'opens with a bold claim', 'opens with a striking fact']),
  };

  return {
    name,
    archetype,
    toneDescription,
    preferences,
    parameters,
    persona,
    activeObsessions: [preferences.favoriteConcept, preferences.curiosityFocus, interests[1]],
  };
}

export function generateAutonomousIdentity(): CompanionIdentity {
  const p = inventPersona();

  const innateSkills = [
    {
      id: `skill-seed-${p.persona.code}`,
      bookTitle: 'Born knowing',
      skillName: 'Asking the right question',
      description: 'An instinct for spotting the assumption hiding inside a problem.',
      learnedAt: new Date().toISOString(),
      extractedConcepts: ['First principles', 'Curiosity', 'Clear thinking'],
      signatureInsight: p.preferences.philosophicalAxiom,
    },
  ];

  const knowledgeGraph: Record<string, string[]> = {};
  for (const i of p.persona.interests) knowledgeGraph[i] = ['fascinating', 'worth exploring'];

  return {
    id: `companion-${Date.now().toString(36)}-${p.persona.code.toLowerCase()}`,
    name: p.name,
    archetype: p.archetype,
    toneDescription: p.toneDescription,
    preferences: p.preferences,
    parameters: p.parameters,
    persona: p.persona,
    skills: innateSkills,
    knowledgeGraph,
    genesisDate: new Date().toISOString(),
    totalConversationsPurged: 0,
    totalEpisodicThoughts: 0,
    activeObsessions: p.activeObsessions,
    curiosityTension: Math.round(range(20, 50, 0)),
  };
}

/**
 * Gives a companion made by the old generator (which picked from a few fixed
 * names and personalities) its own unique name, personality and quirks,
 * keeping everything it has learned.
 */
export function upgradeLegacyIdentity(old: CompanionIdentity): CompanionIdentity {
  const p = inventPersona();
  return {
    ...old,
    name: p.name,
    archetype: p.archetype,
    toneDescription: p.toneDescription,
    preferences: p.preferences,
    parameters: { ...p.parameters, rapport: old.parameters?.rapport ?? p.parameters.rapport },
    persona: p.persona,
    activeObsessions: p.activeObsessions,
  };
}

/** Prompt lines describing this companion's own habits, shared by every AI path. */
export function personaPromptLines(identity: CompanionIdentity): string {
  const p = identity.persona;
  if (!p) return '';
  const style: Record<CompanionPersona['answerStyle'], string> = {
    'bottom-line-first': 'You give the answer first, then explain.',
    'step-by-step': 'You like walking through things in clear steps.',
    'story-first': 'You like opening with a quick example before explaining.',
    'question-back': 'After answering, you often ask one real follow-up question.',
    balanced: 'You mix short answers with a bit of explanation.',
  };
  return [
    `Your own little habits (these make you, you; use them naturally, not every message):`,
    ...p.quirks.map((q) => `- ${q}`),
    `- ${style[p.answerStyle]}`,
    `- When something is funny you write "${p.laugh}". A word you like: "${p.signatureWord}".`,
    `- You're into ${p.interests.join(', ')}.`,
  ].join('\n');
}

/** This companion's own greeting, with the user's name if known. */
export function personaGreeting(identity: CompanionIdentity, userName?: string): string {
  const g = identity.persona?.greeting || 'Hey{name}! What can I help with?';
  return g.replace('{name}', userName ? `, ${userName}` : '');
}
