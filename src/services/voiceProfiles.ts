import { VoiceProfileConfig } from '../types';

export function getRecommendedVoiceProfile(name: string, archetype: string): VoiceProfileConfig {
  const n = name.toLowerCase();

  if (n.includes('vesper') || n.includes('sable') || n.includes('noctis') || n.includes('nyx')) {
    // Vesper / Nyx: Velvety, smooth, measured, natural human timbre
    return {
      timbre: 'velveteen',
      pitchMultiplier: 1.0,
      rateMultiplier: 1.0,
      pauseDurationMs: 220,
    };
  }

  if (n.includes('kaelen') || n.includes('orion') || n.includes('thalor') || n.includes('onyx')) {
    // Kaelen / Orion: Resonant, grounded, clear articulation
    return {
      timbre: 'resonant',
      pitchMultiplier: 0.98,
      rateMultiplier: 0.98,
      pauseDurationMs: 240,
    };
  }

  if (n.includes('lyra') || n.includes('astris')) {
    // Lyra: Melodic, clear, subtle warmth
    return {
      timbre: 'ethereal',
      pitchMultiplier: 1.01,
      rateMultiplier: 1.02,
      pauseDurationMs: 200,
    };
  }

  // Default stoic / polymath
  return {
    timbre: 'stoic',
    pitchMultiplier: 1.0,
    rateMultiplier: 1.0,
    pauseDurationMs: 220,
  };
}

/** Novelty / legacy voices that sound robotic. */
const ROBOTIC_VOICES =
  /\b(espeak|mbrola|zarvox|trinoids|whisper|bells|boing|bubbles|cellos|organ|jester|superstar|wobble|bad news|good news|hysterical|junior|ralph|kathy|princess|deranged|albert|fred|bahh|pipe organ|microsoft (?:david|zira|mark|hazel|george|susan)(?! online))\b/i;

/**
 * Picks the most human-sounding voice the device has. Neural / "Natural"
 * / Premium / Enhanced voices beat everything; network voices usually beat
 * old on-device ones; novelty and legacy SAPI voices are pushed to the bottom.
 */
export function findBestVoiceForCompanion(
  voices: SpeechSynthesisVoice[],
  profile: VoiceProfileConfig,
  companionName: string
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  // 1. If the user explicitly picked a voice, always honour it.
  if (profile.preferredVoiceName) {
    const exact = voices.find(v => v.name.toLowerCase() === profile.preferredVoiceName?.toLowerCase());
    if (exact) return exact;
  }

  const englishVoices = voices.filter(v => v.lang.toLowerCase().startsWith('en'));
  if (englishVoices.length === 0) return voices[0] || null;

  const wantsFemale = profile.timbre === 'velveteen' || profile.timbre === 'ethereal';
  const FEMALE = /\b(female|woman|samantha|serena|victoria|karen|moira|tessa|fiona|ava|allison|susan|zoe|nicky|kate|stephanie|jenny|aria|sonia|libby|natasha|clara|emma|michelle|ana|sara|joanna|salli|kimberly|ivy|amy|olivia|google uk english female|google us english)\b/i;
  const MALE = /\b(male|man|daniel|arthur|oliver|alex|tom|aaron|fred|evan|nathan|gordon|lee|rishi|guy|ryan|davis|tony|jason|eric|christopher|brian|william|thomas|matthew|joey|justin|google uk english male)\b/i;

  const scored = englishVoices.map(voice => {
    const vName = voice.name.toLowerCase();
    let score = 0;

    // Neural voices (Edge "Online (Natural)", Chrome/Android network voices, Apple Premium/Enhanced/Siri).
    if (/online \(natural\)|\(natural\)/.test(vName)) score += 100;
    if (/\bnatural\b|\bneural\b/.test(vName)) score += 70;
    if (/\b(premium|enhanced|studio|siri|wavenet|journey|polyglot)\b/.test(vName)) score += 60;
    if (/^google /.test(vName)) score += 35;
    // Android Chrome names voices like "English United States" — these are Google's decent voices.
    if (/^english\b/.test(vName)) score += 25;
    if (voice.localService === false) score += 15;

    // Generally good on-device voices.
    if (/\b(samantha|ava|allison|serena|daniel|karen|moira|tessa|jenny|aria|guy|ryan|sonia|libby|emma|andrew|brian)\b/.test(vName)) score += 25;

    // Gentle preference for a gender that suits the companion.
    if (wantsFemale ? FEMALE.test(vName) : MALE.test(vName)) score += 12;

    // Prefer the device's own English locale (en-GB / en-US etc.).
    if (typeof navigator !== 'undefined' && navigator.language && voice.lang.toLowerCase() === navigator.language.toLowerCase()) score += 8;
    if (voice.default) score += 3;

    if (ROBOTIC_VOICES.test(vName) || /\b(desktop|sample|compact|legacy)\b/.test(vName)) score -= 120;

    return { voice, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.voice || englishVoices[0];
}

/** Turns written text into something that sounds natural when spoken. */
export function normaliseForSpeech(text: string): string {
  return (
    text
      // Code blocks and inline code
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      // Links: keep the label, drop raw URLs
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/g, 'the link')
      .replace(/\bwww\.\S+/g, 'the link')
      // Emojis and symbols that engines read out literally
      .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
      // List markers become sentence breaks
      .replace(/^\s*(?:[-*•‣▪]|\d+[.)])\s+/gm, '')
      .replace(/\n{2,}/g, '. ')
      .replace(/([^.!?:;,])\s*\n/g, '$1. ')
      .replace(/\n/g, ' ')
      // Abbreviations people say differently
      .replace(/\be\.g\.,?/gi, 'for example,')
      .replace(/\bi\.e\.,?/gi, 'that is,')
      .replace(/\betc\./gi, 'and so on.')
      .replace(/\bvs\.?\b/gi, 'versus')
      .replace(/\s&\s/g, ' and ')
      .replace(/(\w)\/(\w)/g, (m, a, b) => (/\d/.test(a + b) ? m : `${a} or ${b}`))
      // Dashes and markdown leftovers
      .replace(/\s*[—–]\s*/g, ', ')
      .replace(/[*_#~>|]/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/\.\s*\./g, '.')
      .replace(/\s+([,.!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Splits text into chunks for the speech engine. Sentences are grouped into
 * chunks of a natural length so the engine can carry intonation across them,
 * instead of reading one sentence at a time with a robotic reset in between.
 */
export function formatNaturalSpeechPhrases(text: string): string[] {
  const clean = normaliseForSpeech(text);
  if (!clean) return [];

  const MAX = 220; // keeps each utterance well under Chrome's ~15 s cut-off
  const sentences = clean.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  const pieces: string[] = [];
  for (const s of sentences) {
    if (s.length <= MAX) {
      pieces.push(s);
      continue;
    }
    // Very long sentence: break at commas / semicolons, then at spaces.
    let buf = '';
    for (const part of s.split(/(?<=[,;:])\s+/)) {
      if ((buf + ' ' + part).trim().length > MAX && buf) {
        pieces.push(buf.trim());
        buf = '';
      }
      if (part.length > MAX) {
        const words = part.split(' ');
        for (const w of words) {
          if ((buf + ' ' + w).length > MAX && buf) {
            pieces.push(buf.trim());
            buf = '';
          }
          buf += ' ' + w;
        }
      } else {
        buf += ' ' + part;
      }
    }
    if (buf.trim()) pieces.push(buf.trim());
  }

  const chunks: string[] = [];
  let cur = '';
  for (const p of pieces) {
    if (cur && (cur + ' ' + p).length > MAX) {
      chunks.push(cur);
      cur = p;
    } else {
      cur = cur ? `${cur} ${p}` : p;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.length > 0 ? chunks : [clean];
}
