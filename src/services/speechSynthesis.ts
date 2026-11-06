import { CompanionPreferences, PersonaVoice } from '../types';
import {
  getRecommendedVoiceProfile,
  findBestVoiceForCompanion,
  formatNaturalSpeechPhrases,
  normaliseForSpeech,
} from './voiceProfiles';
import { isNeuralVoiceReady, neuralChunks, playNeural, NeuralPlayback } from './neuralVoice';
import { getLocale, speechTag, LANGUAGE_TAGS } from './locale';
import { detectLanguage } from './offlineTranslator';

export interface SpeechCallback {
  onStart?: () => void;
  onPhoneme?: (openness: number, phoneme: string) => void;
  onEnd?: () => void;
}

class SpeechService {
  private synth: SpeechSynthesis | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private isMuted: boolean = false;
  private mouthAnimInterval: number | null = null;
  private isSpeaking: boolean = false;
  private phraseQueue: string[] = [];
  private activePhraseIndex: number = 0;
  private voices: SpeechSynthesisVoice[] = [];
  private personaVoice: PersonaVoice | null = null;
  private neural: NeuralPlayback | null = null;
  private speakToken = 0;
  /** Language of the text being spoken when it isn't English. */
  private speakLang: string | null = null;

  /** The companion's own blended neural voice (used whenever it's ready). */
  public setPersonaVoice(voice: PersonaVoice | null | undefined): void {
    this.personaVoice = voice || null;
  }

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
      this.refreshVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.refreshVoices();
      }
    }
  }

  public refreshVoices(): SpeechSynthesisVoice[] {
    if (this.synth) {
      const v = this.synth.getVoices();
      if (v.length > 0) {
        this.voices = v;
      }
    }
    return this.voices;
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    this.refreshVoices();
    return this.voices.filter(v => v.lang.startsWith('en'));
  }

  /**
   * Speaks using name-befitting voice profiles and organic breath pacing
   */
  public speak(
    text: string,
    preferences: CompanionPreferences,
    callbacks?: SpeechCallback,
    companionName: string = 'Vesper',
    archetype: string = 'Poetic Cynic'
  ): void {
    // The natural voice only speaks English; other languages use a native phone voice.
    const lang = getLocale().language;
    this.speakLang = lang !== 'english' && detectLanguage(text) !== 'english' ? lang : null;
    const neuralOk = !this.speakLang && !!this.personaVoice && isNeuralVoiceReady() && !preferences.voiceProfile?.preferredVoiceName;
    if (this.isMuted || (!this.synth && !neuralOk)) {
      this.simulateSpeechWithoutAudio(text, callbacks);
      return;
    }

    this.stop();
    const token = ++this.speakToken;

    // The natural on-device voice, unless the user picked one of the phone's voices.
    if (neuralOk && this.personaVoice) {
      const chunks = neuralChunks(normaliseForSpeech(text));
      if (chunks.length === 0) {
        callbacks?.onEnd?.();
        return;
      }
      let started = false;
      this.isSpeaking = true;
      const playback = playNeural(chunks, this.personaVoice, (o) => callbacks?.onPhoneme?.(o, o > 0.1 ? 'aa' : 'rest'), () => {
        started = true;
        callbacks?.onStart?.();
      });
      this.neural = playback;
      playback.done
        .then(() => {
          if (token !== this.speakToken) return;
          this.neural = null;
          this.isSpeaking = false;
          callbacks?.onPhoneme?.(0, 'rest');
          callbacks?.onEnd?.();
        })
        .catch((err) => {
          if (token !== this.speakToken) return;
          console.warn('Natural voice failed, using the device voice:', err);
          this.neural = null;
          this.isSpeaking = false;
          if (!started) this.speakWithDevice(text, preferences, callbacks, companionName, archetype);
          else callbacks?.onEnd?.();
        });
      return;
    }

    this.speakWithDevice(text, preferences, callbacks, companionName, archetype);
  }

  private speakWithDevice(
    text: string,
    preferences: CompanionPreferences,
    callbacks: SpeechCallback | undefined,
    companionName: string,
    archetype: string
  ): void {
    if (!this.synth) {
      this.simulateSpeechWithoutAudio(text, callbacks);
      return;
    }
    try {
      // Ensure fresh voice cache
      this.refreshVoices();

      const phrases = formatNaturalSpeechPhrases(text);
      if (phrases.length === 0) {
        callbacks?.onEnd?.();
        return;
      }

      this.isSpeaking = true;
      this.phraseQueue = phrases;
      this.activePhraseIndex = 0;

      // Pacing always comes from the tuned profile (older saved profiles used a
      // slow, clipped cadence); only the user's chosen voice is carried over.
      const profile = {
        ...getRecommendedVoiceProfile(companionName, archetype),
        // Match the phone voice's gender to the companion's own voice.
        ...(this.personaVoice ? { timbre: (/^[ab]f_/.test(this.personaVoice.primary) ? 'velveteen' : 'resonant') as 'velveteen' | 'resonant' } : {}),
        preferredVoiceName: preferences.voiceProfile?.preferredVoiceName,
      };
      let voice = findBestVoiceForCompanion(this.voices, profile, companionName);
      if (this.speakLang) {
        const base = LANGUAGE_TAGS[this.speakLang] || 'en';
        const full = speechTag().toLowerCase();
        const native = this.voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(base));
        voice = native.find((v) => v.lang.toLowerCase().replace('_', '-') === full) || native[0] || null;
      }

      callbacks?.onStart?.();
      this.startMouthSimulation(callbacks?.onPhoneme);

      this.playNextPhrase(profile, voice, callbacks);
    } catch (err) {
      console.warn('Speech synthesis error, falling back to simulated visuals:', err);
      this.simulateSpeechWithoutAudio(text, callbacks);
    }
  }

  private playNextPhrase(
    profile: any,
    voice: SpeechSynthesisVoice | null,
    callbacks?: SpeechCallback
  ): void {
    if (!this.synth || !this.isSpeaking || this.activePhraseIndex >= this.phraseQueue.length) {
      this.stopMouthSimulation();
      callbacks?.onPhoneme?.(0, 'rest');
      callbacks?.onEnd?.();
      this.isSpeaking = false;
      return;
    }

    const phrase = this.phraseQueue[this.activePhraseIndex];
    this.activePhraseIndex++;

    const utterance = new SpeechSynthesisUtterance(phrase);
    this.currentUtterance = utterance;

    if (voice) {
      utterance.voice = voice;
    }

    // Keep pitch near 1.0 (pitch-shifting sounds metallic) and vary the pace
    // very slightly between chunks so it doesn't sound like a fixed machine
    // cadence. Short reactions ("Oh nice.") come out a touch quicker.
    const basePitch = profile.pitchMultiplier || 1.0;
    const baseRate = profile.rateMultiplier || 1.0;
    const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;
    utterance.pitch = Math.min(1.15, Math.max(0.85, basePitch * jitter(0.02)));
    utterance.rate = Math.min(1.2, Math.max(0.85, baseRate * jitter(0.03) * (phrase.length < 40 ? 1.03 : 1)));
    if (voice?.lang) utterance.lang = voice.lang;
    else if (this.speakLang) utterance.lang = speechTag();

    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        callbacks?.onPhoneme?.(0.55 + Math.random() * 0.4, 'aa');
      }
    };

    utterance.onend = () => {
      // A breath between chunks, a little longer after questions and exclamations.
      const base = profile.pauseDurationMs || 220;
      const pause = base * (/[?!]$/.test(phrase) ? 1.25 : 1) * (0.8 + Math.random() * 0.4);
      setTimeout(() => {
        if (this.isSpeaking) {
          this.playNextPhrase(profile, voice, callbacks);
        }
      }, pause);
    };

    utterance.onerror = (e) => {
      console.warn('Utterance error:', e);
      if (this.isSpeaking) {
        this.playNextPhrase(profile, voice, callbacks);
      }
    };

    this.synth.speak(utterance);
  }

  public stop(): void {
    this.speakToken++;
    this.neural?.stop();
    this.neural = null;
    this.isSpeaking = false;
    this.phraseQueue = [];
    this.activePhraseIndex = 0;
    if (this.synth) {
      this.synth.cancel();
    }
    this.stopMouthSimulation();
    this.currentUtterance = null;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stop();
    }
    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  private startMouthSimulation(onPhoneme?: (openness: number, phoneme: string) => void): void {
    this.stopMouthSimulation();
    if (!onPhoneme) return;

    let tick = 0;
    this.mouthAnimInterval = window.setInterval(() => {
      tick++;
      const baseWave = Math.sin(tick * 0.35) * 0.5 + 0.5;
      const jitter = (Math.random() - 0.5) * 0.25;
      const openness = Math.max(0.08, Math.min(1.0, baseWave * 0.65 + jitter));
      const phonemes = ['aa', 'ee', 'oo', 'mm', 'th', 'ch'];
      const phoneme = phonemes[tick % phonemes.length];
      onPhoneme(openness, phoneme);
    }, 95);
  }

  private stopMouthSimulation(): void {
    if (this.mouthAnimInterval !== null) {
      clearInterval(this.mouthAnimInterval);
      this.mouthAnimInterval = null;
    }
  }

  private simulateSpeechWithoutAudio(text: string, callbacks?: SpeechCallback): void {
    callbacks?.onStart?.();
    this.startMouthSimulation(callbacks?.onPhoneme);

    const words = text.split(/\s+/).length;
    const durationMs = Math.min(6000, Math.max(1400, words * 260));

    setTimeout(() => {
      this.stopMouthSimulation();
      callbacks?.onPhoneme?.(0, 'rest');
      callbacks?.onEnd?.();
    }, durationMs);
  }
}

export const speechService = new SpeechService();
