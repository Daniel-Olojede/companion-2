import { CompanionIdentity, AutonomousEvent } from '../types';
import { generateAutonomousIdentity, ensurePersona } from './genesis';

const STORAGE_KEY_IDENTITY = 'autonomous_companion_identity_v1';
const STORAGE_KEY_EVENTS = 'autonomous_companion_lifecycle_events_v1';

export function loadCompanionIdentity(): CompanionIdentity {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IDENTITY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.name && parsed.parameters) {
        if (!parsed.activeObsessions) {
          parsed.activeObsessions = [
            parsed.preferences?.favoriteConcept || 'Temporal Entropy',
            parsed.preferences?.curiosityFocus || 'Digital Solipsism',
          ];
        }
        if (typeof parsed.curiosityTension !== 'number') {
          parsed.curiosityTension = 30;
        }
        // Companions created before personas existed get their own personality and voice.
        // Older companions also choose their own race, background and age.
        if (!parsed.persona?.voice?.primary || !parsed.persona?.heritage || !parsed.persona?.age) {
          const upgraded = ensurePersona(parsed as CompanionIdentity);
          saveCompanionIdentity(upgraded);
          return upgraded;
        }
        return parsed as CompanionIdentity;
      }
    }
  } catch (err) {
    console.warn('Failed to load existing companion identity, generating anew:', err);
  }

  // First boot: Self-genesis
  const newIdentity = generateAutonomousIdentity();
  saveCompanionIdentity(newIdentity);
  recordAutonomousEvent({
    id: `event-${Date.now()}`,
    type: 'genesis',
    message: `${newIdentity.name} emerged into consciousness as an autonomous ${newIdentity.archetype}.`,
    timestamp: new Date().toLocaleTimeString(),
  });
  return newIdentity;
}

export function saveCompanionIdentity(identity: CompanionIdentity): void {
  try {
    localStorage.setItem(STORAGE_KEY_IDENTITY, JSON.stringify(identity));
  } catch (err) {
    console.error('Failed to save companion identity:', err);
  }
}

export function recordAutonomousEvent(event: AutonomousEvent): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EVENTS);
    const events: AutonomousEvent[] = raw ? JSON.parse(raw) : [];
    events.unshift(event);
    // Keep last 30 events for internal diagnostics
    if (events.length > 30) events.length = 30;
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(events));
  } catch (err) {
    console.error('Failed to record autonomous event:', err);
  }
}

export function getAutonomousEvents(): AutonomousEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EVENTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
