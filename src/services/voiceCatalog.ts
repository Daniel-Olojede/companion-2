/**
 * The on-device neural voices (Kokoro). Each companion blends two voices of
 * the same gender and accent family at its own ratio and speed, so no two
 * companions sound exactly alike.
 */
export interface NeuralVoiceInfo {
  id: string;
  label: string;
  gender: 'female' | 'male';
  accent: 'american' | 'british';
  /** Higher sounds more natural. Only good voices are used as the main voice. */
  quality: number;
}

export const NEURAL_VOICES: NeuralVoiceInfo[] = [
  { id: 'af_heart', label: 'Heart', gender: 'female', accent: 'american', quality: 10 },
  { id: 'af_bella', label: 'Bella', gender: 'female', accent: 'american', quality: 9 },
  { id: 'af_nicole', label: 'Nicole', gender: 'female', accent: 'american', quality: 7 },
  { id: 'af_aoede', label: 'Aoede', gender: 'female', accent: 'american', quality: 6 },
  { id: 'af_kore', label: 'Kore', gender: 'female', accent: 'american', quality: 6 },
  { id: 'af_sarah', label: 'Sarah', gender: 'female', accent: 'american', quality: 6 },
  { id: 'af_nova', label: 'Nova', gender: 'female', accent: 'american', quality: 5 },
  { id: 'af_alloy', label: 'Alloy', gender: 'female', accent: 'american', quality: 5 },
  { id: 'af_sky', label: 'Sky', gender: 'female', accent: 'american', quality: 4 },
  { id: 'bf_emma', label: 'Emma', gender: 'female', accent: 'british', quality: 7 },
  { id: 'bf_isabella', label: 'Isabella', gender: 'female', accent: 'british', quality: 5 },
  { id: 'am_fenrir', label: 'Fenrir', gender: 'male', accent: 'american', quality: 6 },
  { id: 'am_michael', label: 'Michael', gender: 'male', accent: 'american', quality: 6 },
  { id: 'am_puck', label: 'Puck', gender: 'male', accent: 'american', quality: 6 },
  { id: 'am_echo', label: 'Echo', gender: 'male', accent: 'american', quality: 3 },
  { id: 'am_eric', label: 'Eric', gender: 'male', accent: 'american', quality: 3 },
  { id: 'am_liam', label: 'Liam', gender: 'male', accent: 'american', quality: 3 },
  { id: 'bm_george', label: 'George', gender: 'male', accent: 'british', quality: 5 },
  { id: 'bm_fable', label: 'Fable', gender: 'male', accent: 'british', quality: 5 },
  { id: 'bm_lewis', label: 'Lewis', gender: 'male', accent: 'british', quality: 3 },
];

export const NEURAL_VOICE_IDS = new Set(NEURAL_VOICES.map((v) => v.id));

export function voiceInfo(id: string): NeuralVoiceInfo | undefined {
  return NEURAL_VOICES.find((v) => v.id === id);
}

/** Voices that are good enough to be the main voice for a gender. */
export function mainVoices(gender: 'female' | 'male'): NeuralVoiceInfo[] {
  return NEURAL_VOICES.filter((v) => v.gender === gender && v.quality >= 5);
}

/** Voices that can be blended in as the secondary voice. */
export function blendVoices(gender: 'female' | 'male', primary: string): NeuralVoiceInfo[] {
  return NEURAL_VOICES.filter((v) => v.gender === gender && v.id !== primary);
}

/** Language code the phonemizer should use for a voice ("a" American, "b" British). */
export function voiceLang(id: string): 'a' | 'b' {
  return id.startsWith('b') ? 'b' : 'a';
}
