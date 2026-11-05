/**
 * Wake-Word and Screen-Off Voice Vigilance Service
 * Keeps phone audio session alive and listens for companion's self-chosen name hands-free.
 */

export interface WakeWordCallback {
  onWakeWordDetected?: (command: string) => void;
  onListeningStateChange?: (isListening: boolean) => void;
  onError?: (err: any) => void;
}

class WakeWordService {
  private recognition: any = null;
  private isListening: boolean = false;
  private shouldKeepListening: boolean = false;
  private companionName: string = 'Vesper';
  private callback: WakeWordCallback = {};
  private audioContext: AudioContext | null = null;
  private silentOscillator: OscillatorNode | null = null;
  private restartTimeout: number | null = null;

  public initialize(companionName: string, callback: WakeWordCallback): void {
    this.companionName = companionName;
    this.callback = callback;

    if (typeof window === 'undefined') return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('SpeechRecognition API not available in this browser.');
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';

    rec.onresult = (event: any) => {
      const resultsLen = event.results.length;
      const lastResult = event.results[resultsLen - 1];
      if (lastResult && lastResult[0]) {
        const transcript = lastResult[0].transcript.trim();
        this.processTranscript(transcript);
      }
    };

    rec.onerror = (e: any) => {
      // Ignore routine 'no-speech' error to keep loop alive
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        console.warn('Wake word recognition error:', e.error);
        this.callback.onError?.(e);
      }
    };

    rec.onend = () => {
      this.isListening = false;
      this.callback.onListeningStateChange?.(false);

      // Auto-restart if vigilance is still active (handles mobile OS auto-disconnects)
      if (this.shouldKeepListening) {
        if (this.restartTimeout) clearTimeout(this.restartTimeout);
        this.restartTimeout = window.setTimeout(() => {
          this.startListening();
        }, 300);
      }
    };

    this.recognition = rec;
  }

  public updateCompanionName(name: string): void {
    this.companionName = name;
  }

  public start(): boolean {
    this.shouldKeepListening = true;
    this.enableBackgroundAudioKeepAlive();
    return this.startListening();
  }

  public stop(): void {
    this.shouldKeepListening = false;
    if (this.restartTimeout) clearTimeout(this.restartTimeout);
    this.disableBackgroundAudioKeepAlive();

    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {}
    }
    this.isListening = false;
    this.callback.onListeningStateChange?.(false);
  }

  public toggle(): boolean {
    if (this.shouldKeepListening) {
      this.stop();
      return false;
    } else {
      return this.start();
    }
  }

  public getIsActive(): boolean {
    return this.shouldKeepListening;
  }

  private startListening(): boolean {
    if (!this.recognition || this.isListening) return false;

    try {
      this.recognition.start();
      this.isListening = true;
      this.callback.onListeningStateChange?.(true);
      return true;
    } catch (err) {
      // Sometimes recognition is transitioning; re-attempt softly
      return false;
    }
  }

  private processTranscript(transcript: string): void {
    const lower = transcript.toLowerCase();
    const nameLower = this.companionName.toLowerCase();

    // Check if transcript contains the companion's name or common wake phrases
    // e.g. "Vesper, translate...", "Hey Vesper", "OK Vesper"
    const nameRegex = new RegExp(`(?:hey |ok |hi )?\\b${nameLower}\\b(?:[,\\s]+(.+))?`, 'i');
    const match = transcript.match(nameRegex);

    if (match) {
      const command = match[1]?.trim() || '';
      // Wake word detected!
      this.callback.onWakeWordDetected?.(command || transcript);
    }
  }

  /**
   * Generates a sub-audible audio session via Web Audio API and MediaSession.
   * This signals the mobile OS (Android / WebAPK) that audio is playing,
   * preventing the phone from killing the microphone process when the screen turns off!
   */
  private enableBackgroundAudioKeepAlive(): void {
    if (typeof window === 'undefined') return;

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }

      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      if (!this.silentOscillator) {
        // Create an oscillator below human hearing threshold (15Hz) at 0.0001 gain
        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();
        osc.frequency.setValueAtTime(15, this.audioContext.currentTime);
        gain.gain.setValueAtTime(0.0001, this.audioContext.currentTime);
        osc.connect(gain);
        gain.connect(this.audioContext.destination);
        osc.start();
        this.silentOscillator = osc;
      }

      // Attach metadata to MediaSession for persistent lock screen audio priority
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${this.companionName} - Voice Vigilance`,
          artist: 'Autonomous Companion',
          album: 'Hands-Free Screen-Off Cognition',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
    } catch (e) {
      console.warn('Silent audio keep-alive could not be initialized:', e);
    }
  }

  private disableBackgroundAudioKeepAlive(): void {
    if (this.silentOscillator) {
      try {
        this.silentOscillator.stop();
        this.silentOscillator.disconnect();
      } catch {}
      this.silentOscillator = null;
    }
    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch {}
      this.audioContext = null;
    }
  }
}

export const wakeWordService = new WakeWordService();
