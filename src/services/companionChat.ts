import { CompanionIdentity } from '../types';
import { capabilitiesSummary } from './capabilities';
import { userProfileSummary } from './userProfile';
import { personaPrompt } from './genesis';
import { languageInstruction, localTimeDescription } from './locale';
import { DEVICE_ACTIONS_PROMPT } from './deviceActions';
import { ASSISTANT_TOOLS_PROMPT, organiserSummary } from './lifeTools';

export interface ChatTurn {
  role: 'user' | 'companion';
  text: string;
}

/**
 * Asks the AI backend for a real answer to the user's message, with recent
 * conversation history for context. Returns null when offline or when the
 * backend is unavailable so the caller can use the local cognitive engine.
 */
export async function fetchCompanionReply(
  userInput: string,
  identity: CompanionIdentity,
  history: ChatTurn[],
  knowledge: { title: string; kind: string; locator?: string; text: string }[] = []
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch('/api/commune', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userInput,
        history,
        knowledge,
        capabilities: capabilitiesSummary(identity.name),
        aboutUser: userProfileSummary(),
        persona: personaPrompt(identity),
        deviceActions: DEVICE_ACTIONS_PROMPT,
        assistantTools: ASSISTANT_TOOLS_PROMPT,
        organiser: organiserSummary(),
        localTime: localTimeDescription(),
        language: languageInstruction(),
        companionIdentity: {
          name: identity.name,
          archetype: identity.archetype,
          toneDescription: identity.toneDescription,
          preferences: { philosophicalAxiom: identity.preferences?.philosophicalAxiom },
          activeObsessions: identity.activeObsessions,
          skills: identity.skills?.map((s) => ({
            skillName: s.skillName,
            bookTitle: s.bookTitle,
            signatureInsight: s.signatureInsight,
          })),
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.fallback || typeof data?.response !== 'string' || !data.response.trim()) return null;
    return data.response.trim();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
