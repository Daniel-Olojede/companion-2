/**
 * What the companion knows about its user, gathered during the first-run
 * introduction, from "remember that…" requests and automatically from normal
 * conversation (see autoMemory.ts). Stored only on the device.
 */

export interface UserProfile {
  name?: string;
  occupation?: string;
  /**
   * The user's age, so the companion can be about the same age. It can only
   * be set once: after that it is permanent (see saveUserProfile).
   */
  age?: number;
  interests?: string;
  goals?: string;
  replyStyle?: 'short' | 'balanced' | 'detailed';
  /** Free-form facts the user asked the companion to remember. */
  facts: { id: string; text: string; at: number }[];
  onboardedAt?: number;
}

const KEY = 'companion_user_profile_v1';

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') return { facts: [], ...p };
    }
  } catch {
    /* ignore */
  }
  return { facts: [] };
}

/** True once the user has given their age; it can't be changed after that. */
export function isAgeLocked(): boolean {
  return !!loadUserProfile().age;
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    // The age is permanent once set: nothing (forms, chat, "forget everything") can change or remove it.
    const lockedAge = loadUserProfile().age;
    if (lockedAge) profile = { ...profile, age: lockedAge };
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* ignore */
  }
}

export function updateUserProfile(patch: Partial<UserProfile>): UserProfile {
  const next = { ...loadUserProfile(), ...patch };
  saveUserProfile(next);
  return next;
}

export function isOnboarded(): boolean {
  return !!loadUserProfile().onboardedAt;
}

/** One short paragraph about the user for the AI prompt. */
export function userProfileSummary(maxFacts = 30): string {
  const p = loadUserProfile();
  const parts: string[] = [];
  if (p.name) parts.push(`Their name is ${p.name}.`);
  if (p.age) parts.push(`They are ${p.age} years old.`);
  if (p.occupation) parts.push(`They are ${p.occupation}.`);
  if (p.interests) parts.push(`They are interested in ${p.interests}.`);
  if (p.goals) parts.push(`They want help with ${p.goals}.`);
  if (p.replyStyle === 'short') parts.push('They prefer short, to-the-point replies.');
  if (p.replyStyle === 'detailed') parts.push('They like detailed, thorough explanations.');
  const facts = p.facts.slice(-maxFacts).map((f) => f.text.replace(/[.\s]+$/, ''));
  if (facts.length) parts.push(`Other things you know about them: ${facts.join('; ')}.`);
  return parts.join(' ');
}
