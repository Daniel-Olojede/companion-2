/**
 * Puts the companion's built-in replies (reminders, the daily briefing,
 * tools, greetings...) into the user's chosen language. The AI replies are
 * already written in that language; these fixed replies are translated:
 * online with the AI translator, offline with the language pack saved on the
 * phone. If neither is available the English text is kept, so nothing ever
 * fails.
 */
import { getLocale, languageName } from './locale';
import { LANGUAGES, isPackSaved, saveLanguageOffline, translateOffline } from './offlineTranslator';
import { isLowEndDevice } from './deviceProfile';

const cache = new Map<string, string>();

async function packsReady(lang: string): Promise<boolean> {
  const model = LANGUAGES[lang]?.fromEn?.model;
  return !!model && (await isPackSaved(model));
}

/** Text in the user's language, or the original if it can't be translated right now. */
export async function localizeReply(text: string): Promise<string> {
  const lang = getLocale().language;
  const clean = text.trim();
  if (!clean || lang === 'english' || !LANGUAGES[lang]) return text;
  const key = `${lang}:${clean}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let out: string | null = null;
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ text: clean, targetLanguage: languageName(lang), sourceLanguage: 'English', plain: true }),
      });
      if (res.ok) {
        const data = await res.json();
        const t = typeof data?.translatedText === 'string' ? data.translatedText.trim() : '';
        if (t && !t.startsWith('[Translation to')) out = t;
      }
    } catch {
      /* fall through to the offline pack */
    }
  }
  if (!out && (await packsReady(lang))) {
    try {
      const r = await translateOffline(clean, lang, 'english');
      if (r.text.trim()) out = r.text.trim();
    } catch {
      /* keep English */
    }
  }
  if (!out) return text;
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/**
 * Saves the user's language pack to the phone in the background (when online)
 * so built-in replies keep working in their language with no internet.
 */
export async function prepareReplyLanguageOffline(): Promise<void> {
  const lang = getLocale().language;
  if (lang === 'english' || !LANGUAGES[lang]) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  // Low-memory phones only save the pack if the user asks (from Languages), to protect the brain.
  if (isLowEndDevice()) return;
  try {
    await saveLanguageOffline(lang);
  } catch {
    /* retried on the next launch */
  }
}

/** Languages the on-device brain writes well itself. Others are written in English and translated. */
const BRAIN_LANGUAGES = new Set([
  'english', 'french', 'spanish', 'german', 'italian', 'portuguese', 'dutch', 'russian', 'polish', 'turkish',
  'arabic', 'chinese', 'japanese', 'korean', 'vietnamese', 'thai', 'indonesian',
]);

export function brainWritesLanguage(lang: string = getLocale().language): boolean {
  return BRAIN_LANGUAGES.has(lang);
}
