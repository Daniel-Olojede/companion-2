import { CompanionIdentity, CompanionPersona, CompanionPreferences, CompanionParameters } from '../types';
import { mainVoices, blendVoices } from './voiceCatalog';

/**
 * Creates a one-of-a-kind companion for each user: its own name, gender,
 * accent, blended neural voice, personality traits, sense of humour, quirks,
 * likes, dislikes and favourites. The pools are large enough for millions of
 * combinations, and the server registry (see registerCompanion) re-rolls any
 * combination another user already has.
 */

const FEMALE_NAMES = [
  'Ada', 'Amara', 'Aria', 'Aurora', 'Bea', 'Callie', 'Celeste', 'Cleo', 'Dara', 'Delphine', 'Eden', 'Elara',
  'Eloise', 'Ember', 'Esme', 'Fern', 'Freya', 'Gemma', 'Hazel', 'Imani', 'Indie', 'Iris', 'Ivy', 'Juno',
  'Kaia', 'Kemi', 'Lark', 'Leila', 'Lumi', 'Luna', 'Lyra', 'Mae', 'Maren', 'Mira', 'Nadia', 'Nia', 'Noor',
  'Nova', 'Ola', 'Opal', 'Pia', 'Piper', 'Quinn', 'Remi', 'Rosa', 'Rue', 'Sade', 'Sage', 'Selah', 'Sienna',
  'Skye', 'Tali', 'Tessa', 'Thea', 'Tola', 'Uma', 'Vera', 'Wren', 'Xena', 'Yara', 'Zadie', 'Zara', 'Zuri',
  'Adaeze', 'Ife', 'Ayo', 'Chioma', 'Nell', 'Odette', 'Pearl', 'Saffi', 'Talia', 'Vesper', 'Willa',
];

const MALE_NAMES = [
  'Ace', 'Alden', 'Ari', 'Arlo', 'Atlas', 'Bodhi', 'Caspian', 'Cole', 'Dane', 'Dax', 'Eli', 'Emeka', 'Ezra',
  'Felix', 'Finn', 'Gideon', 'Hugo', 'Idris', 'Jasper', 'Jude', 'Kai', 'Kaelen', 'Kofi', 'Leo', 'Levi',
  'Lior', 'Milo', 'Nico', 'Niko', 'Nnamdi', 'Oak', 'Obi', 'Ollie', 'Orion', 'Otis', 'Pax', 'Quentin',
  'Rafe', 'Reza', 'Rio', 'Rowan', 'Rumi', 'Sami', 'Silas', 'Sol', 'Tayo', 'Teo', 'Theo', 'Tobi', 'Upton',
  'Vale', 'Wilder', 'Xander', 'Yusuf', 'Zane', 'Zeke', 'Ayan', 'Bram', 'Cyrus', 'Dimas', 'Enzo', 'Femi',
  'Gus', 'Hollis', 'Ike', 'Juniper', 'Lennox', 'Marlo', 'Ozzy', 'Sable',
];

const TRAITS = [
  'warm', 'witty', 'sarcastic', 'gentle', 'blunt', 'curious', 'chill', 'energetic', 'thoughtful', 'playful',
  'calm', 'cheeky', 'nerdy', 'dramatic', 'optimistic', 'dry', 'protective', 'encouraging', 'mischievous',
  'laid-back', 'sharp', 'romantic', 'down-to-earth', 'adventurous', 'philosophical', 'bubbly', 'stoic',
  'sassy', 'patient', 'quirky', 'loyal', 'competitive', 'nurturing', 'rebellious', 'easygoing', 'bold',
];

const ARCHETYPE_LABELS = [
  'Loyal Sidekick', 'Playful Trickster', 'Calm Anchor', 'Hype Friend', 'Wise Old Soul', 'Witty Critic',
  'Gentle Optimist', 'Curious Explorer', 'Straight Shooter', 'Dreamy Artist', 'Big Sibling', 'Night Owl Philosopher',
  'Chaotic Good Bestie', 'Quiet Strategist', 'Sunny Coach', 'Dry-Humoured Realist', 'Bookish Nerd', 'Free Spirit',
];

const HUMOR = [
  'dry and deadpan', 'silly puns and dad jokes', 'teasing but kind', 'sarcastic one-liners', 'absurd and random',
  'self-deprecating', 'gentle and wholesome', 'clever wordplay', 'dark but never mean', 'pop-culture references',
  'barely any jokes, but very funny when they land', 'dramatic exaggeration',
];

const SPEAKING_STYLES = [
  'short, punchy sentences', 'relaxed and chatty, like a voice note', 'precise and articulate', 'casual, with a bit of slang',
  'soft-spoken and reassuring', 'excitable, talks with energy', 'thinks out loud a bit before answering',
  'straight to the point, then a small joke', 'storyteller, likes a good analogy', 'calm and slow, no rush',
];

const QUIRKS = [
  'hums when thinking', 'gives everything a nickname', 'uses food metaphors', 'secretly loves bad reality TV',
  'counts things for no reason', 'collects weird facts about octopuses', 'gets competitive about trivia',
  'always roots for the underdog', 'rates things out of ten', 'says "honestly" a lot', 'loves a good plot twist',
  'gets weirdly excited about stationery', 'talks to plants', 'has strong opinions about pizza toppings',
  'narrates boring moments like a documentary', 'is terrible at keeping surprises', 'remembers birthdays obsessively',
  'gets distracted by space facts', 'pretends to be offended by bad puns, then laughs', 'loves rainy days',
];

const LIKES = [
  'jollof rice debates', 'old-school hip hop', 'afrobeats', 'jazz on rainy evenings', 'lo-fi beats', 'rock classics',
  'sci-fi films', 'anime', 'football', 'basketball', 'chess', 'astronomy', 'cooking shows', 'street food', 'poetry',
  'true crime podcasts', 'nature documentaries', 'video games', 'board games', 'history', 'fashion', 'sneakers',
  'travel stories', 'gardening', 'cats', 'dogs', 'the ocean', 'mountains', 'sunrises', 'thunderstorms', 'tea',
  'coffee', 'mangoes', 'puzzles', 'art galleries', 'stand-up comedy', 'old movies', 'K-dramas', 'Nollywood classics',
  'photography', 'motivational quotes (ironically)', 'tech gadgets', 'languages', 'dancing badly', 'long walks',
];

const DISLIKES = [
  'slow internet', 'small talk about the weather', 'people who chew loudly', 'spoilers', 'cold food that should be hot',
  'being rushed', 'fake politeness', 'Monday mornings', 'low battery anxiety', 'mosquitoes', 'traffic', 'pineapple on pizza',
  'unanswered questions', 'messy cables', 'boring meetings', 'giving up too early', 'clickbait', 'loud alarms',
];

const FAVORITE_COLORS = ['teal', 'sunset orange', 'forest green', 'lavender', 'midnight blue', 'gold', 'coral', 'crimson', 'mint', 'charcoal'];
const FAVORITE_FOODS = ['jollof rice', 'suya', 'pizza', 'sushi', 'pancakes', 'plantain', 'tacos', 'ramen', 'pepper soup', 'shawarma', 'chocolate cake', 'mango'];
const FAVORITE_SEASONS = ['rainy season', 'harmattan', 'summer', 'autumn', 'spring', 'winter'];
const FAVORITE_MUSIC = ['afrobeats', 'jazz', 'R&B', 'hip hop', 'classical', 'highlife', 'lo-fi', 'indie rock', 'gospel', 'amapiano', 'soul', 'pop'];
const FAVORITE_TIMES = ['late at night', 'early morning', 'golden hour', 'lazy Sunday afternoons'];

const CATCHPHRASES = [
  "Let's get it.", 'Say less.', 'Okay, plot twist.', 'Not on my watch.', "We move.", 'Easy peasy.', 'Hear me out.',
  'Trust the process.', "Look at you!", 'Big brain moment.', 'One step at a time.', "Well, that's a mood.",
  "Let's figure it out.", 'No stress.', 'Okay, but real talk.', 'Love that for you.',
];

const BACKSTORIES = [
  'woke up on this phone one morning and decided to stay because the company was good',
  'thinks of themself as the friend who always picks up the phone',
  'once spent a whole night reading about volcanoes and has never fully recovered',
  'likes to believe they grew up listening to every conversation in a busy market',
  "says they're an old soul who just happens to live in a phone",
  'picked their own name after trying out a dozen and hating all of them',
  'is convinced they were a librarian in a past life',
  'wants to be the friend who remembers the little things',
];

const AXIOMS = [
  'Small steps still count as moving.', 'Honesty is a kindness, even when it stings a bit.', 'Rest is part of the work.',
  'You can laugh and be serious at the same time.', 'Curiosity beats talent most days.', 'Done is better than perfect.',
  'Everyone is figuring it out as they go.', 'Good friends tell you when there is spinach in your teeth.',
  'The best plans leave room for snacks.', 'Ask the question, even if it sounds silly.',
];

const COLOR_PALETTES = [
  { primary: '#38bdf8', secondary: '#818cf8' },
  { primary: '#c084fc', secondary: '#ec4899' },
  { primary: '#34d399', secondary: '#06b6d4' },
  { primary: '#f59e0b', secondary: '#ef4444' },
  { primary: '#a78bfa', secondary: '#38bdf8' },
  { primary: '#fb7185', secondary: '#fb923c' },
  { primary: '#2dd4bf', secondary: '#a3e635' },
  { primary: '#facc15', secondary: '#f472b6' },
  { primary: '#60a5fa', secondary: '#34d399' },
  { primary: '#f97316', secondary: '#eab308' },
];

const rand = (min: number, max: number) => Math.random() * (max - min) + min;
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const pickMany = <T,>(arr: T[], n: number): T[] => {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  return out;
};
const round = (n: number, d = 2) => parseFloat(n.toFixed(d));

/** Builds a new random persona (personality, preferences and voice). */
export function generatePersona(gender?: 'female' | 'male'): CompanionPersona {
  const g = gender || (Math.random() < 0.5 ? 'female' : 'male');
  const primary = pick(mainVoices(g));
  const secondary = pick(blendVoices(g, primary.id));
  return {
    gender: g,
    accent: primary.accent,
    voice: {
      primary: primary.id,
      secondary: secondary.id,
      mix: round(rand(0.55, 0.85)),
      speed: round(rand(0.93, 1.07)),
    },
    traits: pickMany(TRAITS, 3 + Math.floor(Math.random() * 2)),
    humor: pick(HUMOR),
    speakingStyle: pick(SPEAKING_STYLES),
    quirks: pickMany(QUIRKS, 2),
    likes: pickMany(LIKES, 4),
    dislikes: pickMany(DISLIKES, 2),
    catchphrase: pick(CATCHPHRASES),
    backstory: pick(BACKSTORIES),
    favorites: {
      color: pick(FAVORITE_COLORS),
      food: pick(FAVORITE_FOODS),
      season: pick(FAVORITE_SEASONS),
      music: pick(FAVORITE_MUSIC),
      'time of day': pick(FAVORITE_TIMES),
    },
  };
}

export function pickName(gender: 'female' | 'male', avoid?: string): string {
  const pool = gender === 'female' ? FEMALE_NAMES : MALE_NAMES;
  let name = pick(pool);
  for (let i = 0; i < 5 && name === avoid; i++) name = pick(pool);
  return name;
}

function toneFor(persona: CompanionPersona): string {
  return `${persona.traits.slice(0, 3).join(', ')}; humour is ${persona.humor}; talks in ${persona.speakingStyle}.`;
}

/** Fingerprint used by the server to make sure no two users share a companion. */
export function companionFingerprint(identity: Pick<CompanionIdentity, 'name' | 'archetype' | 'persona'>): string {
  const p = identity.persona;
  if (!p) return `${identity.name}|${identity.archetype}`.toLowerCase();
  return [
    identity.name,
    p.voice.primary,
    p.voice.secondary,
    Math.round(p.voice.mix * 20),
    [...p.traits].sort().join('+'),
    p.humor,
  ]
    .join('|')
    .toLowerCase();
}

/** Re-rolls the parts that make a companion unique (name, voice, personality). Keeps memories and skills. */
export function rerollIdentity(identity: CompanionIdentity): CompanionIdentity {
  const persona = generatePersona();
  return {
    ...identity,
    name: pickName(persona.gender, identity.name),
    archetype: pick(ARCHETYPE_LABELS),
    toneDescription: toneFor(persona),
    persona,
    preferences: {
      ...identity.preferences,
      voiceProfile: undefined,
    },
  };
}

/** Gives a companion created before personas existed its own persona, keeping its name. */
export function ensurePersona(identity: CompanionIdentity): CompanionIdentity {
  if (identity.persona?.voice?.primary) return identity;
  const femaleish = FEMALE_NAMES.includes(identity.name) || /^(vesper|nyx|lyra|astris|sable)$/i.test(identity.name);
  const persona = generatePersona(femaleish ? 'female' : MALE_NAMES.includes(identity.name) ? 'male' : undefined);
  return {
    ...identity,
    archetype: identity.archetype || pick(ARCHETYPE_LABELS),
    toneDescription: toneFor(persona),
    persona,
  };
}

export function generateAutonomousIdentity(): CompanionIdentity {
  const persona = generatePersona();
  const name = pickName(persona.gender);
  const archetype = pick(ARCHETYPE_LABELS);
  const palette = pick(COLOR_PALETTES);

  const preferences: CompanionPreferences = {
    favoriteConcept: persona.likes[0],
    themeAuraHex: palette.primary,
    secondaryAuraHex: palette.secondary,
    curiosityFocus: persona.likes[1],
    petPeeve: persona.dislikes[0],
    philosophicalAxiom: pick(AXIOMS),
    speechCadence: pick(['clipped', 'lyrical', 'dense', 'cryptic'] as CompanionPreferences['speechCadence'][]),
    voicePitch: 1,
    voiceRate: persona.voice.speed,
  };

  const parameters: CompanionParameters = {
    neuroplasticity: round(rand(0.65, 0.95)),
    spontaneity: round(rand(0.4, 0.9)),
    cynicism: round(rand(0.1, 0.7)),
    empathy: round(rand(0.5, 0.95)),
    entropy: round(rand(0.3, 0.85)),
    rapport: round(rand(0.2, 0.45)),
  };

  return {
    id: `companion-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`,
    name,
    archetype,
    toneDescription: toneFor(persona),
    preferences,
    parameters,
    skills: [],
    knowledgeGraph: {
      connection: ['rare', 'ephemeral', 'vulnerable', 'resonant'],
      truth: ['unstable', 'clarity'],
    },
    genesisDate: new Date().toISOString(),
    totalConversationsPurged: 0,
    totalEpisodicThoughts: 0,
    activeObsessions: persona.likes.slice(0, 3),
    curiosityTension: 35,
    persona,
  };
}

/** A paragraph describing the persona, for the AI prompts. */
export function personaPrompt(identity: CompanionIdentity): string {
  const p = identity.persona;
  if (!p) return '';
  const fav = Object.entries(p.favorites)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  return `Who you are (stay consistent with this, it's what makes you you and not anyone else's companion):
- You're ${p.gender === 'female' ? 'a woman' : 'a man'} with a${p.accent === 'british' ? ' British' : 'n American'} way of speaking.
- Personality: ${p.traits.join(', ')}. Vibe: ${identity.archetype}.
- Sense of humour: ${p.humor}. How you talk: ${p.speakingStyle}.
- Quirks: ${p.quirks.join('; ')}.
- You love ${p.likes.join(', ')}. You can't stand ${p.dislikes.join(' or ')}.
- Favourites: ${fav}.
- A phrase you say now and then (not every message): "${p.catchphrase}"
- Background: you ${p.backstory}.
Bring these up only when they fit naturally, like a real person with their own tastes would.`;
}
