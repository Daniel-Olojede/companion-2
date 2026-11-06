/**
 * Offline neural translation with downloadable language packs.
 *
 * Each pack is a small translation model (~110 MB) saved to the phone the
 * first time it is used (or when the user saves it for offline use from the
 * Languages screen). After that, translation works with no internet.
 * Anything-to-English uses a dedicated pack where one exists, otherwise a
 * multilingual "any language → English" pack. Two non-English languages are
 * translated through English.
 */
import { isLowEndDevice } from './deviceProfile';
import { releaseBrain, warmUpBrainIfCached } from './localBrain';

export interface LanguageInfo {
  name: string;
  /** Pack that translates this language into English. */
  toEn: string;
  /** Pack that translates English into this language (+ optional target token). */
  fromEn?: { model: string; token?: string };
}

const X = (pair: string) => `Xenova/opus-mt-${pair}`;
const MUL_EN = X('mul-en');
const EN_MUL = (token: string) => ({ model: X('en-mul'), token: `>>${token}<<` });

export const LANGUAGES: Record<string, LanguageInfo> = {
  english: { name: 'English', toEn: '' },
  french: { name: 'French', toEn: X('fr-en'), fromEn: { model: X('en-fr') } },
  spanish: { name: 'Spanish', toEn: X('es-en'), fromEn: { model: X('en-es') } },
  german: { name: 'German', toEn: X('de-en'), fromEn: { model: X('en-de') } },
  italian: { name: 'Italian', toEn: X('it-en'), fromEn: { model: X('en-it') } },
  portuguese: { name: 'Portuguese', toEn: X('ROMANCE-en'), fromEn: { model: X('en-ROMANCE'), token: '>>pt<<' } },
  dutch: { name: 'Dutch', toEn: X('nl-en'), fromEn: { model: X('en-nl') } },
  russian: { name: 'Russian', toEn: X('ru-en'), fromEn: { model: X('en-ru') } },
  ukrainian: { name: 'Ukrainian', toEn: X('uk-en'), fromEn: { model: X('en-uk') } },
  polish: { name: 'Polish', toEn: X('pl-en'), fromEn: EN_MUL('pol') },
  czech: { name: 'Czech', toEn: X('cs-en'), fromEn: { model: X('en-cs') } },
  romanian: { name: 'Romanian', toEn: X('ROMANCE-en'), fromEn: { model: X('en-ro') } },
  hungarian: { name: 'Hungarian', toEn: X('hu-en'), fromEn: { model: X('en-hu') } },
  swedish: { name: 'Swedish', toEn: X('sv-en'), fromEn: { model: X('en-sv') } },
  danish: { name: 'Danish', toEn: X('da-en'), fromEn: { model: X('en-da') } },
  finnish: { name: 'Finnish', toEn: X('fi-en'), fromEn: { model: X('en-fi') } },
  greek: { name: 'Greek', toEn: MUL_EN, fromEn: EN_MUL('ell') },
  turkish: { name: 'Turkish', toEn: X('tr-en'), fromEn: EN_MUL('tur') },
  arabic: { name: 'Arabic', toEn: X('ar-en'), fromEn: { model: X('en-ar') } },
  hebrew: { name: 'Hebrew', toEn: MUL_EN, fromEn: EN_MUL('heb') },
  persian: { name: 'Persian', toEn: MUL_EN, fromEn: EN_MUL('pes') },
  hindi: { name: 'Hindi', toEn: X('hi-en'), fromEn: { model: X('en-hi') } },
  urdu: { name: 'Urdu', toEn: MUL_EN, fromEn: EN_MUL('urd') },
  bengali: { name: 'Bengali', toEn: MUL_EN, fromEn: EN_MUL('ben') },
  tamil: { name: 'Tamil', toEn: MUL_EN, fromEn: EN_MUL('tam') },
  chinese: { name: 'Chinese', toEn: X('zh-en'), fromEn: { model: X('en-zh') } },
  japanese: { name: 'Japanese', toEn: X('ja-en'), fromEn: EN_MUL('jpn') },
  korean: { name: 'Korean', toEn: X('ko-en') },
  vietnamese: { name: 'Vietnamese', toEn: X('vi-en'), fromEn: { model: X('en-vi') } },
  thai: { name: 'Thai', toEn: X('th-en'), fromEn: EN_MUL('tha') },
  indonesian: { name: 'Indonesian', toEn: X('id-en'), fromEn: { model: X('en-id') } },
  malay: { name: 'Malay', toEn: MUL_EN, fromEn: EN_MUL('zlm_Latn') },
  yoruba: { name: 'Yoruba', toEn: MUL_EN, fromEn: EN_MUL('yor') },
  igbo: { name: 'Igbo', toEn: MUL_EN, fromEn: EN_MUL('ibo') },
  hausa: { name: 'Hausa', toEn: MUL_EN, fromEn: EN_MUL('hau_Latn') },
  swahili: { name: 'Swahili', toEn: MUL_EN },
  amharic: { name: 'Amharic', toEn: MUL_EN, fromEn: EN_MUL('amh') },
  somali: { name: 'Somali', toEn: MUL_EN, fromEn: EN_MUL('som') },
  zulu: { name: 'Zulu', toEn: MUL_EN, fromEn: EN_MUL('zul') },
  xhosa: { name: 'Xhosa', toEn: X('xh-en'), fromEn: { model: X('en-xh') } },
  afrikaans: { name: 'Afrikaans', toEn: X('af-en'), fromEn: { model: X('en-af') } },
};

const ALIASES: Record<string, string> = {
  mandarin: 'chinese', cantonese: 'chinese', farsi: 'persian', brazilian: 'portuguese', kiswahili: 'swahili',
  espanol: 'spanish', español: 'spanish', francais: 'french', français: 'french', deutsch: 'german',
};

export function resolveLanguage(name: string): string | null {
  const k = name.trim().toLowerCase().replace(/[^a-zà-ÿ]/g, '');
  if (LANGUAGES[k]) return k;
  if (ALIASES[k]) return ALIASES[k];
  return null;
}

export const LANGUAGE_PACK_MB = 110;

// ------------------------------------------------------------- worker plumbing
let worker: Worker | null = null;
let nextId = 0;
type Handler = (m: any) => void;
const handlers = new Map<number, Handler>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/translate.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => handlers.get(e.data.id)?.(e.data);
  }
  return worker;
}

function call<T>(msg: any, onMsg?: Handler): Promise<T> {
  const id = ++nextId;
  return new Promise<T>((resolve, reject) => {
    handlers.set(id, (m) => {
      if (m.type === 'error') {
        handlers.delete(id);
        reject(new Error(m.message));
      } else if (m.type === 'result' || m.type === 'done' || m.type === 'status') {
        handlers.delete(id);
        resolve(m as T);
      } else onMsg?.(m);
    });
    getWorker().postMessage({ ...msg, id });
  });
}

export function releaseTranslator(): void {
  worker?.terminate();
  worker = null;
  handlers.forEach((h) => h({ type: 'error', message: 'stopped' }));
  handlers.clear();
}

// ------------------------------------------------------------- language detection
const SCRIPTS: [RegExp, string][] = [
  [/[぀-ヿ]/, 'japanese'],
  [/[가-힯]/, 'korean'],
  [/[一-鿿]/, 'chinese'],
  [/[฀-๿]/, 'thai'],
  [/[֐-׿]/, 'hebrew'],
  [/[؀-ۿ]/, 'arabic'],
  [/[ऀ-ॿ]/, 'hindi'],
  [/[ঀ-৿]/, 'bengali'],
  [/[஀-௿]/, 'tamil'],
  [/[ሀ-፿]/, 'amharic'],
  [/[Ͱ-Ͽ]/, 'greek'],
  [/[Ѐ-ӿ]/, 'russian'],
];

const STOPWORDS: Record<string, string[]> = {
  english: ['the', 'and', 'is', 'of', 'to', 'you', 'in', 'it', 'that', 'for', 'with', 'this', 'are', 'what', 'have'],
  french: ['le', 'la', 'les', 'et', 'est', 'des', 'une', 'un', 'pour', 'vous', 'pas', 'que', 'dans', 'du', 'je'],
  spanish: ['el', 'la', 'los', 'las', 'y', 'es', 'de', 'que', 'en', 'un', 'una', 'por', 'para', 'con', 'está'],
  portuguese: ['o', 'a', 'os', 'as', 'e', 'é', 'de', 'que', 'em', 'um', 'uma', 'para', 'com', 'não', 'você'],
  german: ['der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'sie', 'mit', 'ein', 'eine', 'zu', 'auf', 'für'],
  italian: ['il', 'la', 'di', 'che', 'è', 'e', 'un', 'una', 'per', 'non', 'sono', 'con', 'gli', 'della'],
  dutch: ['de', 'het', 'een', 'en', 'is', 'van', 'niet', 'ik', 'je', 'dat', 'op', 'met', 'voor'],
  yoruba: ['ni', 'ti', 'àti', 'ati', 'mo', 'o', 'ó', 'wa', 'kò', 'ko', 'jẹ', 'fún', 'si', 'naa', 'yìí'],
  hausa: ['da', 'na', 'ba', 'ya', 'ta', 'shi', 'ita', 'wannan', 'zuwa', 'kuma', 'cikin', 'yana', 'ina'],
  igbo: ['na', 'nke', 'ya', 'ka', 'ọ', 'm', 'ndị', 'gị', 'bụ', 'dị', 'anyị', 'ha', 'maka'],
  swahili: ['na', 'ya', 'wa', 'kwa', 'ni', 'katika', 'hii', 'la', 'za', 'cha', 'kama', 'sana', 'yako'],
  indonesian: ['yang', 'dan', 'di', 'ini', 'itu', 'dengan', 'untuk', 'tidak', 'ada', 'saya', 'akan'],
  turkish: ['bir', 've', 'bu', 'için', 'ile', 'çok', 'ne', 'değil', 'da', 'de', 'ben', 'sen'],
  polish: ['nie', 'się', 'jest', 'to', 'na', 'że', 'w', 'i', 'z', 'do', 'jak', 'co'],
};

/** Best guess at the language of a piece of text. */
export function detectLanguage(text: string): string {
  for (const [re, lang] of SCRIPTS) if (re.test(text)) {
    if (lang === 'russian' && /[іїєґ]/i.test(text)) return 'ukrainian';
    return lang;
  }
  const words = text.toLowerCase().match(/[a-zà-ÿạ-ỹẹọṣ]+/g) || [];
  if (!words.length) return 'english';
  let best = 'english';
  let bestScore = 0;
  for (const [lang, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list);
    const score = words.filter((w) => set.has(w)).length / words.length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  // Yoruba's under-dotted letters are a strong signal.
  if (/[ẹọṣ]/i.test(text) && !/[ịụ]/i.test(text)) return 'yoruba';
  if (/[ịụ]/i.test(text)) return 'igbo';
  return best;
}

// ------------------------------------------------------------- public API
export interface OfflineTranslation {
  text: string;
  from: string;
  to: string;
}

function modelsFor(from: string, to: string): { model: string; prefix?: string }[] | null {
  if (from === to) return [];
  const steps: { model: string; prefix?: string }[] = [];
  if (from !== 'english') {
    const info = LANGUAGES[from];
    steps.push({ model: info?.toEn || MUL_EN });
  }
  if (to !== 'english') {
    const fe = LANGUAGES[to]?.fromEn;
    if (!fe) return null;
    steps.push({ model: fe.model, prefix: fe.token });
  }
  return steps;
}

/** Pack names needed to translate between two languages (for the Languages screen). */
export function packsFor(from: string, to: string): string[] {
  return (modelsFor(from, to) || []).map((s) => s.model);
}

export async function isPackSaved(model: string): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open('transformers-cache');
    const enc = await cache.match(`https://huggingface.co/${model}/resolve/main/onnx/encoder_model_quantized.onnx`);
    const dec = await cache.match(`https://huggingface.co/${model}/resolve/main/onnx/decoder_model_merged_quantized.onnx`);
    return !!enc && !!dec;
  } catch {
    return false;
  }
}

/** Whether a language can be used both ways with no internet right now. */
export async function isLanguageOffline(lang: string): Promise<{ toEnglish: boolean; fromEnglish: boolean }> {
  const info = LANGUAGES[lang];
  if (!info) return { toEnglish: false, fromEnglish: false };
  if (lang === 'english') return { toEnglish: true, fromEnglish: true };
  return {
    toEnglish: await isPackSaved(info.toEn),
    fromEnglish: info.fromEn ? await isPackSaved(info.fromEn.model) : false,
  };
}

/** Downloads the packs for a language (both directions) so it works offline. */
export async function saveLanguageOffline(
  lang: string,
  onProgress?: (loadedMB: number, totalMB: number) => void
): Promise<void> {
  const info = LANGUAGES[lang];
  if (!info) throw new Error('Unknown language');
  const models = [info.toEn, info.fromEn?.model].filter(Boolean) as string[];
  for (const model of models) {
    if (await isPackSaved(model)) continue;
    await call({ type: 'download', model }, (m) => {
      if (m.type === 'progress') onProgress?.(m.loaded / 1048576, m.total / 1048576);
    });
  }
}

export class PackNotDownloadedError extends Error {}

/**
 * Translates on-device. `from` may be omitted to auto-detect. Downloads any
 * missing pack first when online; offline with a missing pack it throws
 * PackNotDownloadedError.
 */
export async function translateOffline(
  text: string,
  to: string,
  from?: string,
  onProgress?: (stage: string) => void
): Promise<OfflineTranslation> {
  const target = resolveLanguage(to) || 'english';
  const source = (from && resolveLanguage(from)) || detectLanguage(text);
  const steps = modelsFor(source, target);
  if (!steps) throw new Error(`I can't translate into ${LANGUAGES[target]?.name || to} offline yet.`);
  if (!steps.length) return { text, from: source, to: target };

  if (!navigator.onLine) {
    for (const s of steps) {
      if (!(await isPackSaved(s.model))) {
        throw new PackNotDownloadedError(
          `The ${LANGUAGES[source === 'english' ? target : source]?.name || ''} language pack isn't saved on this phone yet. Connect to the internet once, or save it from the Languages screen, and it'll work offline after that.`.replace('  ', ' ')
        );
      }
    }
  }

  const lowEnd = isLowEndDevice();
  if (lowEnd) releaseBrain();
  try {
    let current = text;
    for (const s of steps) {
      current = (
        await call<{ text: string }>({ type: 'translate', model: s.model, text: current, prefix: s.prefix }, (m) => {
          if (m.type === 'progress')
            onProgress?.(
              `Saving the language pack for offline use (one time only): ${(m.loaded / 1048576).toFixed(0)} / ${(m.total / 1048576).toFixed(0)} MB`
            );
          else if (m.type === 'step') onProgress?.(`Translating… ${m.done}/${m.total}`);
        })
      ).text;
      if (lowEnd) getWorker().postMessage({ type: 'unload', model: s.model });
    }
    return { text: current, from: source, to: target };
  } finally {
    if (lowEnd) {
      releaseTranslator();
      warmUpBrainIfCached();
    }
  }
}
