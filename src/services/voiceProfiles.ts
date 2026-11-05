import { VoiceProfileConfig } from '../types';

export function getRecommendedVoiceProfile(name: string, archetype: string): VoiceProfileConfig {
  const n = name.toLowerCase();

  if (n.includes('vesper') || n.includes('sable') || n.includes('noctis') || n.includes('nyx')) {
    // Vesper / Nyx: Velvety, smooth, measured, natural human timbre
    return {
      timbre: 'velveteen',
      pitchMultiplier: 0.98,
      rateMultiplier: 0.95,
      pauseDurationMs: 80,
    };
  }

  if (n.includes('kaelen') || n.includes('orion') || n.includes('thalor') || n.includes('onyx')) {
    // Kaelen / Orion: Resonant, grounded, clear articulation
    return {
      timbre: 'resonant',
      pitchMultiplier: 0.96,
      rateMultiplier: 0.94,
      pauseDurationMs: 90,
    };
  }

  if (n.includes('lyra') || n.includes('astris')) {
    // Lyra: Melodic, clear, subtle warmth
    return {
      timbre: 'ethereal',
      pitchMultiplier: 1.01,
      rateMultiplier: 0.96,
      pauseDurationMs: 75,
    };
  }

  // Default stoic / polymath
  return {
    timbre: 'stoic',
    pitchMultiplier: 1.0,
    rateMultiplier: 0.95,
    pauseDurationMs: 85,
  };
}

/**
 * Intelligent voice selector that prioritizes high-fidelity natural neural voices over robotic defaults.
 */
export function findBestVoiceForCompanion(
  voices: SpeechSynthesisVoice[],
  profile: VoiceProfileConfig,
  companionName: string
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  // 1. If user or companion explicitly picked a preferred voice name
  if (profile.preferredVoiceName) {
    const exact = voices.find(v => v.name.toLowerCase() === profile.preferredVoiceName?.toLowerCase());
    if (exact) return exact;
  }

  const englishVoices = voices.filter(v => v.lang.startsWith('en'));
  if (englishVoices.length === 0) return voices[0] || null;

  // Score candidate voices
  const scored = englishVoices.map(voice => {
    const vName = voice.name.toLowerCase();
    let score = 0;

    // Highest priority: Natural / Neural / Enhanced / Studio / Online voices
    if (vName.includes('online (natural)') || vName.includes('(natural)')) score += 80;
    if (vName.includes('natural') || vName.includes('neural')) score += 60;
    if (vName.includes('enhanced') || vName.includes('studio') || vName.includes('premium')) score += 45;

    // High quality known natural voices on iOS / Android / Windows
    if (vName.includes('google uk english female') || vName.includes('google us english')) score += 50;
    if (vName.includes('serena') || vName.includes('samantha') || vName.includes('daniel') || vName.includes('victoria')) score += 40;
    if (vName.includes('jenny') || vName.includes('aria') || vName.includes('guy') || vName.includes('ryan')) score += 40;

    // Accent matching based on companion name and archetype
    if (profile.timbre === 'velveteen' || profile.timbre === 'ethereal') {
      if (vName.includes('uk') || vName.includes('british') || vName.includes('female') || vName.includes('serena')) {
        score += 25;
      }
    }

    if (profile.timbre === 'resonant' || profile.timbre === 'stoic') {
      if (vName.includes('male') || vName.includes('daniel') || vName.includes('guy') || vName.includes('arthur')) {
        score += 25;
      }
    }

    // Heavy penalty for known metallic / robotic legacy voices
    if (vName === 'microsoft david' || vName === 'microsoft zira' || vName.includes('desktop') || vName.includes('sample')) {
      score -= 50;
    }

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice || englishVoices[0];
}

/**
 * Natural speech formatter: cleans text and removes robotisms
 */
export function formatNaturalSpeechPhrases(text: string): string[] {
  // Strip code, markdown, brackets, and robotic formatting
  const clean = text
    .replace(/[*_#`~>]/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return [];

  // Break by sentences for natural phrasing
  const rawSentences = clean.split(/(?<=[.!?])\s+/);
  const phrases: string[] = [];

  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;

    // If a sentence is very long, split gently at comma/semicolon for natural breath
    if (trimmed.length > 70 && trimmed.includes(',')) {
      const parts = trimmed.split(/(?<=[,;])\s+/);
      for (const p of parts) {
        if (p.trim()) phrases.push(p.trim());
      }
    } else {
      phrases.push(trimmed);
    }
  }

  return phrases.length > 0 ? phrases : [clean];
}
