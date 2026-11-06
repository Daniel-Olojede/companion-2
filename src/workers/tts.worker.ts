/// <reference lib="webworker" />
/**
 * On-device neural text-to-speech (Kokoro 82M).
 *
 * Sounds far more human than the phone's built-in speech voices. The model
 * (~90 MB) downloads once and is kept in the browser cache, then works with
 * no internet. Each companion blends two voices at its own ratio, so every
 * user's companion has a voice of its own.
 */
import { StyleTextToSpeech2Model, AutoTokenizer, Tensor, env } from '@huggingface/transformers';
import { phonemize } from 'phonemizer';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const VOICE_URL = (id: string) => `https://huggingface.co/${MODEL_ID}/resolve/main/voices/${id}.bin`;
const STYLE_DIM = 256;

let loadPromise: Promise<{ model: any; tokenizer: any }> | null = null;

function load() {
  if (!loadPromise) {
    const files = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (p: any) => {
      if (p?.status === 'progress' && p.file) {
        files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
        let loaded = 0;
        let total = 0;
        files.forEach((f) => {
          loaded += f.loaded;
          total += f.total;
        });
        self.postMessage({ type: 'load-progress', loaded, total });
      }
    };
    loadPromise = Promise.all([
      (StyleTextToSpeech2Model as any).from_pretrained(MODEL_ID, { dtype: 'q8', device: 'wasm', progress_callback }),
      (AutoTokenizer as any).from_pretrained(MODEL_ID, { progress_callback }),
    ])
      .then(([model, tokenizer]) => ({ model, tokenizer }))
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

// ---------------------------------------------------------------- voices

const voiceCache = new Map<string, Float32Array>();

async function loadVoice(id: string): Promise<Float32Array> {
  const hit = voiceCache.get(id);
  if (hit) return hit;
  const url = VOICE_URL(id);
  let cache: Cache | null = null;
  let buf: ArrayBuffer | null = null;
  try {
    cache = await caches.open('kokoro-voices');
    const res = await cache.match(url);
    if (res) buf = await res.arrayBuffer();
  } catch {
    /* no cache */
  }
  if (!buf) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Voice download failed (${res.status})`);
    buf = await res.arrayBuffer();
    try {
      await cache?.put(url, new Response(buf.slice(0)));
    } catch {
      /* ignore */
    }
  }
  const data = new Float32Array(buf);
  voiceCache.set(id, data);
  return data;
}

const blendCache = new Map<string, Float32Array>();

/** Mixes two voice style tables, e.g. 70% "af_heart" + 30% "af_bella". */
async function blendedVoice(primary: string, secondary: string, mix: number): Promise<Float32Array> {
  const key = `${primary}|${secondary}|${mix}`;
  const hit = blendCache.get(key);
  if (hit) return hit;
  const a = await loadVoice(primary);
  const b = secondary && secondary !== primary ? await loadVoice(secondary) : a;
  const n = Math.min(a.length, b.length);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = a[i] * mix + b[i] * (1 - mix);
  blendCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------- text → phonemes

function splitNum(s: string): string {
  if (s.includes('.')) return s;
  if (s.includes(':')) {
    const [h, m] = s.split(':').map(Number);
    if (m === 0) return `${h} o'clock`;
    if (m < 10) return `${h} oh ${m}`;
    return `${h} ${m}`;
  }
  const year = parseInt(s.slice(0, 4), 10);
  if (year < 1100 || year % 1000 < 10) return s;
  const left = s.slice(0, 2);
  const right = parseInt(s.slice(2, 4), 10);
  const suffix = s.endsWith('s') ? 's' : '';
  if (year % 1000 >= 100 && year % 1000 <= 999) {
    if (right === 0) return `${left} hundred${suffix}`;
    if (right < 10) return `${left} oh ${right}${suffix}`;
  }
  return `${left} ${right}${suffix}`;
}

function money(s: string): string {
  const unit = s[0] === '$' ? 'dollar' : s[0] === '£' ? 'pound' : 'naira';
  const amount = s.slice(1);
  if (isNaN(Number(amount))) return `${amount} ${unit}s`;
  if (!amount.includes('.')) return `${amount} ${unit}${amount === '1' ? '' : 's'}`;
  const [whole, frac] = amount.split('.');
  const cents = parseInt(frac.padEnd(2, '0'), 10);
  const small = s[0] === '$' ? (cents === 1 ? 'cent' : 'cents') : s[0] === '£' ? (cents === 1 ? 'penny' : 'pence') : 'kobo';
  return `${whole} ${unit}${whole === '1' ? '' : 's'} and ${cents} ${small}`;
}

function normalise(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[^\S \n]/g, ' ')
    .replace(/  +/g, ' ')
    .replace(/\bD[Rr]\.(?= [A-Z])/g, 'Doctor')
    .replace(/\b(?:Mr\.|MR\.(?= [A-Z]))/g, 'Mister')
    .replace(/\b(?:Ms\.|MS\.(?= [A-Z]))/g, 'Miss')
    .replace(/\b(?:Mrs\.|MRS\.(?= [A-Z]))/g, 'Mrs')
    .replace(/\betc\.(?! [A-Z])/gi, 'etc')
    .replace(/\b(y)eah?\b/gi, "$1e'a")
    .replace(/\d*\.\d+|\b\d{4}s?\b|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g, splitNum)
    .replace(/(?<=\d),(?=\d)/g, '')
    .replace(/[$£₦]\d+(?:\.\d+)?(?: hundred| thousand| (?:[bm]|tr)illion)*\b|[$£₦]\d+\.\d\d?\b/gi, money)
    .replace(/\d*\.\d+/g, (s) => {
      const [a, b] = s.split('.');
      return `${a} point ${b.split('').join(' ')}`;
    })
    .replace(/(?<=\d)-(?=\d)/g, ' to ')
    .replace(/(?<=\d)S/g, ' S')
    .replace(/(?<=[BCDFGHJ-NP-TV-Z])'?s\b/g, "'S")
    .replace(/(?<=X')S\b/g, 's')
    .replace(/(?:[A-Za-z]\.){2,} [a-z]/g, (m) => m.replace(/\./g, '-'))
    .replace(/(?<=[A-Z])\.(?=[A-Z])/gi, '-')
    .trim();
}

const PUNCT = ';:,.!?¡¿—…"«»“”(){}[]';
const PUNCT_RE = new RegExp(`(\\s*[${PUNCT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}]+\\s*)+`, 'g');

async function toPhonemes(text: string, lang: 'a' | 'b'): Promise<string> {
  const norm = normalise(text);
  const parts: { punct: boolean; text: string }[] = [];
  let last = 0;
  for (const m of norm.matchAll(PUNCT_RE)) {
    if (last < m.index!) parts.push({ punct: false, text: norm.slice(last, m.index) });
    if (m[0].length) parts.push({ punct: true, text: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < norm.length) parts.push({ punct: false, text: norm.slice(last) });

  const espeakLang = lang === 'a' ? 'en-us' : 'en';
  const joined = (
    await Promise.all(parts.map(async (p) => (p.punct ? p.text : (await phonemize(p.text, espeakLang)).join(' '))))
  ).join('');

  let ph = joined
    .replace(/ʲ/g, 'j')
    .replace(/r/g, 'ɹ')
    .replace(/x/g, 'k')
    .replace(/ɬ/g, 'l')
    .replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, ' ')
    .replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, 'z');
  if (lang === 'a') ph = ph.replace(/(?<=nˈaɪn)ti(?!ː)/g, 'di');
  return ph.trim();
}

// ---------------------------------------------------------------- messages

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      await load();
      // Fetch this companion's voices too, so the first reply plays instantly.
      if (msg.voice) await blendedVoice(msg.voice.primary, msg.voice.secondary, msg.voice.mix);
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'speak') {
      const { model, tokenizer } = await load();
      const { primary, secondary, mix, speed } = msg.voice;
      const style = await blendedVoice(primary, secondary, mix);
      const phonemes = await toPhonemes(msg.text, primary.startsWith('b') ? 'b' : 'a');
      const { input_ids } = tokenizer(phonemes, { truncation: true });
      const tokens = input_ids.dims.at(-1) as number;
      const offset = STYLE_DIM * Math.min(Math.max(tokens - 2, 0), 509);
      const ref = style.slice(offset, offset + STYLE_DIM);
      const { waveform } = await model({
        input_ids,
        style: new Tensor('float32', ref, [1, STYLE_DIM]),
        speed: new Tensor('float32', [speed || 1], [1]),
      });
      const audio = new Float32Array(waveform.data as Float32Array);
      (self as any).postMessage({ type: 'audio', id: msg.id, audio, sampleRate: 24000 }, [audio.buffer]);
    }
  } catch (err: any) {
    self.postMessage({ type: 'error', id: msg?.id, message: err?.message || String(err) });
  }
};
