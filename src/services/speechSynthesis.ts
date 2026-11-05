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

      const profile = preferences.voiceProfile || getRecommendedVoiceProfile(companionName, archetype);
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

    // Natural human pitch (around 1.0 to avoid robotic metallic resampling)
    utterance.pitch = profile.pitchMultiplier || 1.0;
    utterance.rate = profile.rateMultiplier || 0.95;

    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        callbacks?.onPhoneme?.(0.55 + Math.random() * 0.4, 'aa');
      }
    };

    utterance.onend = () => {
      const pause = profile.pauseDurationMs || 80;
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
