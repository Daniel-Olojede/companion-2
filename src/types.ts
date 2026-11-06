/**
 * Core types for the Autonomous Offline Companion AI
 */

/** Each companion composes its own personality, e.g. "Wry Cartographer". */
export type PersonalityArchetype = string;

/** The small habits that make one companion behave differently from another. */
export interface CompanionPersona {
  version: number;
  /** Unique version code for this individual companion. */
  code: string;
  quirks: string[];
  thinkingWord: string;
  greeting: string;
  laugh: string;
  signatureWord: string;
  answerStyle: 'bottom-line-first' | 'step-by-step' | 'story-first' | 'question-back' | 'balanced';
  interests: string[];
  /** Multiplier on how often the face blinks. */
  blinkRate: number;
  essayFlair: string;
}

export type CompanionMood =
  | 'Contemplative'
  | 'Intrigued'
  | 'Aloof'
  | 'Vibrant'
  | 'Sardonic'
  | 'Enraptured'
  | 'Pensive'
  | 'Unpredictable'
  | 'Melancholic'
  | 'Inquisitive'
  | 'Amused'
  | 'Deep Assimilation';

export type FacialExpression =
  | 'neutral'
  | 'smirking'
  | 'skeptical'
  | 'focused'
  | 'fascinated'
  | 'aloof'
  | 'playful'
  | 'piercing'
  | 'wry'
  | 'melancholic'
  | 'inquisitive'
  | 'meditative';

export interface CompanionParameters {
  neuroplasticity: number; // 0.0 - 1.0 (how fast it adapts vocabulary & opinions)
  spontaneity: number;     // 0.0 - 1.0 (probability of unprompted speech & abrupt topic leaps)
  cynicism: number;        // 0.0 - 1.0 (level of skepticism & dry wit)
  empathy: number;         // 0.0 - 1.0 (emotional resonance with human user)
  entropy: number;         // 0.0 - 1.0 (chaos & wild creative associations)
  rapport: number;         // 0.0 - 1.0 (perceived depth of bond)
}

export interface VoiceProfileConfig {
  preferredVoiceName?: string;
  timbre: 'velveteen' | 'resonant' | 'crisp' | 'ethereal' | 'stoic';
  pitchMultiplier: number;
  rateMultiplier: number;
  pauseDurationMs: number;
}

export interface CompanionPreferences {
  favoriteConcept: string;
  themeAuraHex: string;
  secondaryAuraHex: string;
  curiosityFocus: string;
  petPeeve: string;
  philosophicalAxiom: string;
  speechCadence: 'clipped' | 'lyrical' | 'dense' | 'cryptic';
  voicePitch: number; // 0.6 - 1.4
  voiceRate: number;  // 0.8 - 1.2
  voiceProfile?: VoiceProfileConfig;
}

export interface BookSkill {
  id: string;
  bookTitle: string;
  skillName: string;
  description: string;
  learnedAt: string;
  extractedConcepts: string[];
  signatureInsight: string;
  /** Library entry holding the full learned content (books, PDFs, videos...). */
  sourceId?: string;
  sourceKind?: 'pdf' | 'document' | 'ebook' | 'text' | 'video' | 'audio' | 'subtitles' | 'web' | 'pasted' | 'spreadsheet' | 'image' | 'file';
}

export interface BackgroundTask {
  id: string;
  type: 'book_ingestion' | 'memory_consolidation' | 'spontaneous_cognition' | 'knowledge_synthesis';
  title: string;
  progress: number; // 0 - 100
  status: 'queued' | 'running' | 'completed' | 'failed';
  startedAt: number;
  resultSummary?: string;
  meta?: any;
}

export interface CompanionIdentity {
  id: string;
  name: string;
  archetype: PersonalityArchetype;
  toneDescription: string;
  persona?: CompanionPersona;
  preferences: CompanionPreferences;
  parameters: CompanionParameters;
  skills: BookSkill[];
  knowledgeGraph: Record<string, string[]>;
  genesisDate: string;
  totalConversationsPurged: number;
  totalEpisodicThoughts: number;
  activeObsessions: string[];
  curiosityTension: number; // 0 - 100
  lastSpokenInterest?: string;
}

export interface CurrentInteraction {
  userUtterance?: string;
  companionResponse?: string;
  timestamp: number;
  isStreaming: boolean;
  statusText?: string;
  lifecycleNotice?: string;
  activeSkillInvoked?: string;
  /** A button shown under the reply (e.g. "Call Mum"), for actions that need a tap. */
  action?: { label: string; run: () => void };
}

export interface AutonomousEvent {
  id: string;
  type: 'genesis' | 'purge' | 'parameter_shift' | 'skill_acquired' | 'spontaneous_musing';
  message: string;
  timestamp: string;
}
