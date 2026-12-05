/**
 * Core types for the Autonomous Offline Companion AI
 */

/** A short label for the companion's overall personality, e.g. "Playful Trickster". */
export type PersonalityArchetype = string;

/** A neural voice: two on-device voices blended together so every companion sounds unique. */
export interface PersonaVoice {
  /** Main voice, e.g. "af_heart". */
  primary: string;
  /** Second voice blended in for a unique timbre. */
  secondary: string;
  /** How much of the primary voice to use (0.5 - 0.9). */
  mix: number;
  /** Speaking speed (0.9 - 1.1). */
  speed: number;
}

/** Small facial details drawn on the companion's face. */
export interface CompanionLook {
  glasses?: 'round' | 'rectangle' | 'cat-eye' | 'visor';
  freckles?: boolean;
  /** Changes the freckle pattern from companion to companion. */
  freckleSeed?: number;
  /** Position of a mole / beauty mark on the face drawing, if any. */
  mole?: { x: number; y: number };
}

/** Everything that makes one user's companion different from everyone else's. */
export interface CompanionPersona {
  /** Chosen by the companion itself at creation, never from the user. */
  gender: 'female' | 'male';
  /** Broad race the companion chose for itself, e.g. "Black". Never from the user. */
  race?: string;
  /** More specific background, e.g. "Ghanaian". */
  heritage?: string;
  /** Kept close to the user's own age once the companion knows it. */
  age?: number;
  accent: 'american' | 'british';
  voice: PersonaVoice;
  /** Three or four core traits, e.g. ["warm", "sarcastic", "curious"]. */
  traits: string[];
  humor: string;
  speakingStyle: string;
  quirks: string[];
  likes: string[];
  dislikes: string[];
  catchphrase: string;
  backstory: string;
  favorites: Record<string, string>;
  /** Glasses, freckles, a mole... Missing on older companions (derived from their id instead). */
  look?: CompanionLook;
  /** Legacy flag from the first uniqueness check (voice + personality only). */
  registered?: boolean;
  /** True once this companion's name and personality are confirmed unique across all users. */
  uniqueChecked?: boolean;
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
  /** Unique personality, preferences and voice. Older companions get one on load. */
  persona?: CompanionPersona;
}

export interface CurrentInteraction {
  userUtterance?: string;
  companionResponse?: string;
  timestamp: number;
  isStreaming: boolean;
  statusText?: string;
  lifecycleNotice?: string;
  activeSkillInvoked?: string;
}

export interface AutonomousEvent {
  id: string;
  type: 'genesis' | 'purge' | 'parameter_shift' | 'skill_acquired' | 'spontaneous_musing';
  message: string;
  timestamp: string;
}
