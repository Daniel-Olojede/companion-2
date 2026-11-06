/**
 * Makes sure this user's companion is one of a kind. Its name and its
 * personality are each registered on the server and must be unique across
 * all users; if another user already has either, the companion is re-rolled
 * before the user meets it. Works silently offline: the check simply runs the
 * next time the app is online.
 */
import { CompanionIdentity } from '../types';
import { companionFingerprint, personalityKey, rerollIdentity, rerollName, rerollPersonality } from './genesis';

type ClaimResult = { status: 'ok' } | { status: 'taken'; reason?: string } | { status: 'error' };

async function claim(identity: CompanionIdentity, grandfathered: boolean): Promise<ClaimResult> {
  try {
    const res = await fetch('/api/register-companion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companionId: identity.id,
        name: identity.name,
        archetype: identity.archetype,
        voiceId: `${identity.persona?.voice.primary}+${identity.persona?.voice.secondary}@${identity.persona?.voice.mix}`,
        fingerprint: companionFingerprint(identity),
        personalityKey: personalityKey(identity),
        grandfathered,
      }),
    });
    if (!res.ok) return { status: 'error' };
    const data = await res.json();
    if (data?.ok) return { status: 'ok' };
    if (data?.taken) return { status: 'taken', reason: data.reason };
    return { status: 'error' };
  } catch {
    return { status: 'error' };
  }
}

const markChecked = (identity: CompanionIdentity): CompanionIdentity => ({
  ...identity,
  persona: identity.persona ? { ...identity.persona, registered: true, uniqueChecked: true } : identity.persona,
});

/**
 * Registers the companion and returns a (possibly changed) unique identity,
 * or null when nothing changed. `canRename` is false once the user has met
 * their companion: it then keeps its name and personality (they stay
 * reserved so no new companion can copy them).
 */
export async function ensureUniqueCompanion(identity: CompanionIdentity, canRename: boolean): Promise<CompanionIdentity | null> {
  if (identity.persona?.uniqueChecked) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  if (!canRename) {
    const result = await claim(identity, true);
    return result.status === 'ok' ? markChecked(identity) : null;
  }

  let current = identity;
  let changed = false;
  for (let attempt = 0; attempt < 14; attempt++) {
    const result = await claim(current, false);
    if (result.status === 'error') return changed ? current : null;
    if (result.status === 'ok') return markChecked(current);
    changed = true;
    if (result.reason === 'name') current = rerollName(current, attempt);
    else if (result.reason === 'personality') current = rerollPersonality(current);
    else current = rerollIdentity(current, attempt);
  }
  return changed ? current : null;
}
