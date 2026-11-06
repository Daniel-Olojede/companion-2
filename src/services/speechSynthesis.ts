import { CompanionPreferences, CompanionIdentity } from '../types';
import {
  getRecommendedVoiceProfile,
  findBestVoiceForCompanion,
  formatNaturalSpeechPhrases
} from './voiceProfiles';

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
    if (this.isMuted || !this.synth) {
      this.simulateSpeechWithoutAudio(text, callbacks);
      return;
    }

    try {
      this.stop();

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
      // Each companion has its own slight pitch/speed and voice character.
      const own = preferences.voiceProfile;
      const tuned = getRecommendedVoiceProfile(companionName, archetype);
      const near = (n: unknown) => typeof n === 'number' && n >= 0.88 && n <= 1.12;
      const profile = {
        ...tuned,
        timbre: own?.timbre || tuned.timbre,
        pitchMultiplier: near(own?.pitchMultiplier) ? own!.pitchMultiplier : tuned.pitchMultiplier,
        rateMultiplier: near(own?.rateMultiplier) ? own!.rateMultiplier : tuned.rateMultiplier,
        preferredVoiceName: own?.preferredVoiceName,
      };
      const voice = findBestVoiceForCompanion(this.voices, profile, companionName);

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
