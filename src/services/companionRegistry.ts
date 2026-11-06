/**
 * Makes sure this user's companion is one of a kind. The companion's
 * fingerprint (name + blended voice + personality) is registered on the
 * server; if another user already has the same one, the companion is
 * re-rolled before the user gets attached to it. Works silently offline:
 * the check simply runs the next time the app is online.
 */
import { CompanionIdentity } from '../types';
import { companionFingerprint, rerollIdentity } from './genesis';

async function claim(identity: CompanionIdentity): Promise<'ok' | 'taken' | 'error'> {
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
      }),
    });
    if (!res.ok) return 'error';
    const data = await res.json();
    if (data?.ok) return 'ok';
    if (data?.taken) return 'taken';
    return 'error';
  } catch {
    return 'error';
  }
}

/**
 * Registers the companion and returns a (possibly changed) unique identity,
 * or null when nothing changed. `canRename` is false once the user has met
 * their companion, so only the voice/personality blend is re-rolled then.
 */
export async function ensureUniqueCompanion(identity: CompanionIdentity, canRename: boolean): Promise<CompanionIdentity | null> {
  if (identity.persona?.registered) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  let current = identity;
  let changed = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    const result = await claim(current);
    if (result === 'error') return changed ? current : null;
    if (result === 'ok') {
      return { ...current, persona: current.persona ? { ...current.persona, registered: true } : current.persona };
    }
    changed = true;
    current = canRename
      ? rerollIdentity(current)
      : { ...rerollIdentity(current), name: current.name, archetype: current.archetype };
  }
  return changed ? current : null;
}
