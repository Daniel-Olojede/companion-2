/**
 * Main-thread controller for the on-device neural voice (see tts.worker.ts).
 *
 * Downloads the voice model quietly in the background the first time the app
 * is online, then synthesises each sentence on-device and plays it through
 * Web Audio. While one sentence plays the next one is already being made, so
 * speech flows without gaps. Mouth movement follows the real loudness of the
 * audio. If anything goes wrong, the caller falls back to the phone's voices.
 */
import type { PersonaVoice } from '../types';

export type NeuralVoiceStatus = 'absent' | 'downloading' | 'loading' | 'ready' | 'error' | 'disabled';

export interface NeuralVoiceState {
  status: NeuralVoiceStatus;
  percent?: number;
  error?: string;
}

const READY_FLAG = 'companion_voice_ready';
const LOADING_FLAG = 'companion_voice_loading_since';
const DISABLED_FLAG = 'companion_voice_disabled';

let state: NeuralVoiceState = { status: 'absent' };
const listeners = new Set<(s: NeuralVoiceState) => void>();
let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let msgId = 0;
const pending = new Map<number, { resolve: (a: { audio: Float32Array; sampleRate: number }) => void; reject: (e: Error) => void }>();

function setState(next: NeuralVoiceState) {
  state = next;
  listeners.forEach((fn) => fn(state));
}

export function getNeuralVoiceState(): NeuralVoiceState {
  return state;
}

export function onNeuralVoiceChange(fn: (s: NeuralVoiceState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

export function isNeuralVoiceReady(): boolean {
  return state.status === 'ready';
}

export function isNeuralVoiceDisabled(): boolean {
  try {
    return localStorage.getItem(DISABLED_FLAG) === '1';
  } catch {
    return false;
  }
}

/** Lets the user switch between the natural voice and the phone's own voices. */
export function setNeuralVoiceEnabled(on: boolean, voice?: PersonaVoice) {
  try {
    if (on) {
      localStorage.removeItem(DISABLED_FLAG);
      localStorage.removeItem(CRASHES);
    }
    else localStorage.setItem(DISABLED_FLAG, '1');
  } catch {
    /* ignore */
  }
  if (!on) {
    worker?.terminate();
    worker = null;
    readyPromise = null;
    failAll('Natural voice turned off');
    setState({ status: 'disabled' });
  } else {
    setState({ status: 'absent' });
    prepareNeuralVoice(voice).catch(() => {});
  }
}

// If the tab died while the voice was loading, the phone probably ran out
// of memory: switch the natural voice off so it doesn't happen again.
// Closing the app normally clears the flag (pagehide), a crash doesn't.
const CRASHES = 'companion_voice_crashes';
try {
  if (localStorage.getItem(LOADING_FLAG)) {
    localStorage.removeItem(LOADING_FLAG);
    const n = Number(localStorage.getItem(CRASHES) || 0) + 1;
    localStorage.setItem(CRASHES, String(n));
    if (n >= 2) localStorage.setItem(DISABLED_FLAG, '1');
  }
  if (localStorage.getItem(DISABLED_FLAG) === '1') state = { status: 'disabled' };
  window.addEventListener('pagehide', () => localStorage.removeItem(LOADING_FLAG));
} catch {
  /* ignore */
}

function failAll(reason: string) {
  pending.forEach((p) => p.reject(new Error(reason)));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/tts.worker.ts', import.meta.url), { type: 'module' });
  let last = 0;
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'load-progress' && m.total > 0) {
      const now = Date.now();
      const percent = Math.min(100, Math.round((m.loaded / m.total) * 100));
      if (percent < 100 && now - last < 500) return;
      last = now;
      setState({ status: percent >= 100 ? 'loading' : 'downloading', percent });
    } else if (m.type === 'audio') {
      pending.get(m.id)?.resolve({ audio: m.audio, sampleRate: m.sampleRate });
      pending.delete(m.id);
    } else if (m.type === 'error' && m.id !== undefined) {
      pending.get(m.id)?.reject(new Error(m.message));
      pending.delete(m.id);
    }
  };
  worker.onerror = (e) => console.warn('[voice] worker error', e);
  return worker;
}

/** Downloads (first time) and loads the natural voice. Safe to call repeatedly. */
export function prepareNeuralVoice(voice?: PersonaVoice): Promise<void> {
  if (isNeuralVoiceDisabled()) return Promise.reject(new Error('disabled'));
  if (readyPromise) return readyPromise;
  const w = getWorker();
  const firstTime = localStorage.getItem(READY_FLAG) !== '1';
  if (firstTime && navigator.onLine === false) return Promise.reject(new Error('offline'));
  setState({ status: firstTime ? 'downloading' : 'loading', percent: 0 });
  try {
    localStorage.setItem(LOADING_FLAG, String(Date.now()));
  } catch {
    /* ignore */
  }
  readyPromise = new Promise<void>((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'ready') {
        w.removeEventListener('message', onMsg);
        try {
          localStorage.setItem(READY_FLAG, '1');
          localStorage.removeItem(LOADING_FLAG);
          localStorage.removeItem(CRASHES);
        } catch {
          /* ignore */
        }
        setState({ status: 'ready' });
        resolve();
      } else if (e.data.type === 'error' && e.data.id === undefined) {
        w.removeEventListener('message', onMsg);
        try {
          localStorage.removeItem(LOADING_FLAG);
        } catch {
          /* ignore */
        }
        readyPromise = null;
        setState({ status: 'error', error: e.data.message });
        reject(new Error(e.data.message));
      }
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ type: 'load', voice });
  });
  return readyPromise;
}

/** Starts the voice download quietly once the app has settled. */
export function autoPrepareNeuralVoice(voice?: PersonaVoice) {
  if (isNeuralVoiceDisabled()) return;
  const go = () => {
    if (state.status === 'absent' || state.status === 'error') prepareNeuralVoice(voice).catch(() => {});
  };
  const cached = localStorage.getItem(READY_FLAG) === '1';
  // Already on the device: load right away. Otherwise wait so the app and brain start first.
  setTimeout(go, cached ? 1500 : 20000);
  window.addEventListener('online', go);
}

function synth(text: string, voice: PersonaVoice): Promise<{ audio: Float32Array; sampleRate: number }> {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'speak', id, text, voice });
  });
}

// ---------------------------------------------------------------- playback

let ctx: AudioContext | null = null;

function audioContext(): AudioContext {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  return ctx;
}

// Mobile browsers only allow audio after the user touches the page.
if (typeof window !== 'undefined') {
  const unlock = () => {
    try {
      const c = audioContext();
      if (c.state === 'suspended') c.resume();
      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch {
      /* ignore */
    }
  };
  ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
}

export interface NeuralPlayback {
  done: Promise<void>;
  stop: () => void;
}

/** Loudness envelope (one value per 40 ms) for mouth movement. */
function envelope(audio: Float32Array, sampleRate: number): number[] {
  const win = Math.floor(sampleRate * 0.04);
  const out: number[] = [];
  for (let i = 0; i < audio.length; i += win) {
    let sum = 0;
    const end = Math.min(audio.length, i + win);
    for (let j = i; j < end; j++) sum += audio[j] * audio[j];
    out.push(Math.sqrt(sum / Math.max(1, end - i)));
  }
  const peak = Math.max(0.02, ...out);
  return out.map((v) => Math.min(1, (v / peak) * 1.15));
}

/**
 * Speaks the chunks one after another with the companion's blended voice.
 * Resolves when finished; rejects if the voice fails before anything played.
 */
export function playNeural(
  chunks: string[],
  voice: PersonaVoice,
  onMouth?: (openness: number) => void,
  onFirstAudio?: () => void
): NeuralPlayback {
  let stopped = false;
  let current: AudioBufferSourceNode | null = null;
  let raf = 0;

  const stop = () => {
    stopped = true;
    try {
      current?.stop();
    } catch {
      /* ignore */
    }
    cancelAnimationFrame(raf);
    onMouth?.(0);
  };

  const done = (async () => {
    const c = audioContext();
    if (c.state === 'suspended') await c.resume().catch(() => {});
    let next = synth(chunks[0], voice);
    for (let i = 0; i < chunks.length; i++) {
      const { audio, sampleRate } = await next;
      if (stopped) return;
      // Start making the next sentence while this one plays.
      if (i + 1 < chunks.length) next = synth(chunks[i + 1], voice);
      if (i === 0) onFirstAudio?.();

      const buf = c.createBuffer(1, audio.length, sampleRate);
      buf.copyToChannel(audio as Float32Array<ArrayBuffer>, 0);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      current = src;
      const env = envelope(audio, sampleRate);
      const startAt = c.currentTime + 0.03;
      const tick = () => {
        const k = Math.floor((c.currentTime - startAt) / 0.04);
        if (k >= 0 && k < env.length) onMouth?.(env[k] > 0.08 ? 0.15 + env[k] * 0.85 : 0.05);
        if (!stopped) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      await new Promise<void>((res) => {
        src.onended = () => res();
        src.start(startAt);
      });
      cancelAnimationFrame(raf);
      onMouth?.(0);
      if (stopped) return;
      // A short natural breath between sentences.
      const breath = /[?!]$/.test(chunks[i]) ? 220 : /[.]$/.test(chunks[i]) ? 160 : 90;
      if (i + 1 < chunks.length) await new Promise((r) => setTimeout(r, breath));
    }
  })();

  return { done, stop };
}

/** Splits text for the neural voice: whole sentences, up to ~300 characters each. */
export function neuralChunks(clean: string): string[] {
  const sentences = clean.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= 300) {
      out.push(s);
      continue;
    }
    let buf = '';
    for (const part of s.split(/(?<=[,;:])\s+/)) {
      if (buf && (buf + ' ' + part).length > 300) {
        out.push(buf);
        buf = part;
      } else buf = buf ? `${buf} ${part}` : part;
    }
    if (buf) out.push(buf);
  }
  // Keep the first chunk short so speech starts quickly.
  if (out.length > 1 && out[0].length < 60 && out[0].length + out[1].length < 140) {
    out.splice(0, 2, `${out[0]} ${out[1]}`);
  }
  return out;
}
