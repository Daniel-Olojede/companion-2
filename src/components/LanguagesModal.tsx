import React, { useEffect, useState } from 'react';
import { X, Volume2, Download, Check, ArrowRight, Copy, WifiOff } from 'lucide-react';
import { translateText, TranslationResult } from '../services/translator';
import { LANGUAGES, LANGUAGE_PACK_MB, isLanguageOffline, saveLanguageOffline } from '../services/offlineTranslator';
import { generateLanguageLesson, LanguageLessonResult } from '../services/languageTutorService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  initialText?: string;
  initialTarget?: string;
}

const SPEECH_TAGS: Record<string, string> = {
  english: 'en', french: 'fr', spanish: 'es', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl',
  russian: 'ru', ukrainian: 'uk', polish: 'pl', czech: 'cs', romanian: 'ro', hungarian: 'hu', swedish: 'sv',
  danish: 'da', finnish: 'fi', greek: 'el', turkish: 'tr', arabic: 'ar', hebrew: 'he', persian: 'fa', hindi: 'hi',
  urdu: 'ur', bengali: 'bn', tamil: 'ta', chinese: 'zh', japanese: 'ja', korean: 'ko', vietnamese: 'vi',
  thai: 'th', indonesian: 'id', malay: 'ms', yoruba: 'yo', igbo: 'ig', hausa: 'ha', swahili: 'sw',
  amharic: 'am', somali: 'so', zulu: 'zu', xhosa: 'xh', afrikaans: 'af',
};

/** Reads text aloud with a native voice for that language when the phone has one. */
export function speakInLanguage(text: string, langKey: string): void {
  if (!('speechSynthesis' in window)) return;
  const tag = SPEECH_TAGS[langKey] || 'en';
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tag;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(tag));
  if (voice) u.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

const langKeys = Object.keys(LANGUAGES).sort((a, b) => (a === 'english' ? -1 : b === 'english' ? 1 : a.localeCompare(b)));
const LESSON_LANGS = ['spanish', 'french', 'german', 'italian', 'japanese', 'chinese', 'korean', 'portuguese', 'russian', 'arabic', 'hindi'];

type Tab = 'translate' | 'packs' | 'lessons';

export const LanguagesModal: React.FC<Props> = ({ isOpen, onClose, companionName, initialText, initialTarget }) => {
  const [tab, setTab] = useState<Tab>('translate');
  const [text, setText] = useState('');
  const [from, setFrom] = useState('auto');
  const [to, setTo] = useState('french');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [status, setStatus] = useState<Record<string, { toEnglish: boolean; fromEnglish: boolean }>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [saveProgress, setSaveProgress] = useState('');
  const [saveError, setSaveError] = useState('');
  const [lesson, setLesson] = useState<LanguageLessonResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialText) setText(initialText);
    if (initialTarget && LANGUAGES[initialTarget]) setTo(initialTarget);
    setTab('translate');
  }, [isOpen, initialText, initialTarget]);

  const refreshStatus = async () => {
    const next: typeof status = {};
    for (const k of langKeys) next[k] = await isLanguageOffline(k);
    setStatus(next);
  };
  useEffect(() => {
    if (isOpen) refreshStatus();
  }, [isOpen]);

  if (!isOpen) return null;

  const doTranslate = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setResult(null);
    setStage('Translating…');
    try {
      const r = await translateText(text, LANGUAGES[to].name, from === 'auto' ? 'Auto-detect' : LANGUAGES[from].name, setStage);
      setResult(r);
      refreshStatus();
    } finally {
      setBusy(false);
      setStage('');
    }
  };

  const save = async (k: string) => {
    setSaving(k);
    setSaveError('');
    setSaveProgress('Starting…');
    try {
      await saveLanguageOffline(k, (l, t) => setSaveProgress(`${l.toFixed(0)} / ${t.toFixed(0)} MB`));
      await refreshStatus();
    } catch (err: any) {
      setSaveError(err?.message || 'Download failed');
    } finally {
      setSaving(null);
      setSaveProgress('');
    }
  };

  const openLesson = async (k: string) => {
    setBusy(true);
    try {
      setLesson(await generateLanguageLesson(LANGUAGES[k].name));
    } finally {
      setBusy(false);
    }
  };

  const select = 'bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white flex-1 min-w-0';
  const online = navigator.onLine;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-[#070b16] border border-slate-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div>
            <h2 className="text-white font-semibold">Languages</h2>
            <p className="text-[11px] text-slate-400">{companionName} translates on this phone, even with no internet</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex gap-1 px-5 pb-3">
          {(['translate', 'packs', 'lessons'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setLesson(null);
              }}
              className={`px-3 py-1.5 rounded-full text-xs ${tab === t ? 'bg-cyan-500 text-slate-950 font-semibold' : 'bg-slate-900 text-slate-300'}`}
            >
              {t === 'translate' ? 'Translate' : t === 'packs' ? 'Offline languages' : 'Lessons'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5" style={{ touchAction: 'pan-y' }}>
          {tab === 'translate' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <select value={from} onChange={(e) => setFrom(e.target.value)} className={select}>
                  <option value="auto">Detect language</option>
                  {langKeys.map((k) => (
                    <option key={k} value={k}>{LANGUAGES[k].name}</option>
                  ))}
                </select>
                <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                <select value={to} onChange={(e) => setTo(e.target.value)} className={select}>
                  {langKeys.filter((k) => k === 'english' || LANGUAGES[k].fromEn).map((k) => (
                    <option key={k} value={k}>{LANGUAGES[k].name}</option>
                  ))}
                </select>
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={4}
                placeholder="Type or paste text to translate"
                className="w-full bg-slate-900/70 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
              />
              <button
                onClick={doTranslate}
                disabled={busy || !text.trim()}
                className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm disabled:opacity-40"
              >
                {busy ? stage || 'Translating…' : 'Translate'}
              </button>
              {result && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                  <p className="text-white text-base whitespace-pre-wrap select-text">{result.translatedText}</p>
                  {result.phonetics && <p className="text-xs text-slate-400">Say it: {result.phonetics}</p>}
                  {result.travelTip && <p className="text-[11px] text-slate-500">{result.travelTip}</p>}
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => speakInLanguage(result.translatedText, to)} className="flex items-center gap-1 text-xs text-cyan-300">
                      <Volume2 className="w-4 h-4" /> Hear it
                    </button>
                    <button onClick={() => navigator.clipboard?.writeText(result.translatedText)} className="flex items-center gap-1 text-xs text-slate-300">
                      <Copy className="w-4 h-4" /> Copy
                    </button>
                  </div>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Tip: point the camera at a sign or menu with the scan button and say “translate this”.
              </p>
            </div>
          )}

          {tab === 'packs' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 mb-2">
                Save a language once (about {LANGUAGE_PACK_MB} MB each way) and it works with no internet. Languages also save
                themselves automatically the first time you translate them while online.
              </p>
              {!online && (
                <p className="flex items-center gap-2 text-xs text-amber-300"><WifiOff className="w-4 h-4" /> You're offline. Saved languages still work.</p>
              )}
              {saveError && <p className="text-xs text-red-400">{saveError}</p>}
              {langKeys.filter((k) => k !== 'english').map((k) => {
                const s = status[k];
                const ready = s && s.toEnglish && (s.fromEnglish || !LANGUAGES[k].fromEn);
                const partial = s && (s.toEnglish || s.fromEnglish) && !ready;
                return (
                  <div key={k} className="flex items-center justify-between rounded-xl bg-slate-900/60 border border-slate-800 px-3 py-2">
                    <div>
                      <p className="text-sm text-white">{LANGUAGES[k].name}</p>
                      <p className="text-[11px] text-slate-500">
                        {ready ? 'Works offline' : partial ? 'Partly saved' : 'Needs internet once'}
                        {!LANGUAGES[k].fromEn ? ' · into English only' : ''}
                      </p>
                    </div>
                    {ready ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : saving === k ? (
                      <span className="text-[11px] text-cyan-300">{saveProgress}</span>
                    ) : (
                      <button
                        disabled={!online || !!saving}
                        onClick={() => save(k)}
                        className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-300 disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" /> Save
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'lessons' && !lesson && (
            <div className="grid grid-cols-2 gap-2">
              {LESSON_LANGS.map((k) => (
                <button key={k} disabled={busy} onClick={() => openLesson(k)} className="rounded-xl bg-slate-900/60 border border-slate-800 py-3 text-sm text-white disabled:opacity-40">
                  {LANGUAGES[k].name}
                </button>
              ))}
              <p className="col-span-2 text-[11px] text-slate-500 mt-1">You can also just say “teach me Spanish”.</p>
            </div>
          )}
          {tab === 'lessons' && lesson && (
            <div className="space-y-3 text-sm">
              <button onClick={() => setLesson(null)} className="text-xs text-cyan-300">← All lessons</button>
              <h3 className="text-white font-semibold">{lesson.lessonTitle}</h3>
              <p className="text-slate-400 text-xs">{lesson.objective}</p>
              {lesson.keyPhrases.map((p, i) => (
                <div key={i} className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-white">{p.nativeScript}</p>
                    <button
                      aria-label="Hear it"
                      onClick={() => speakInLanguage(p.nativeScript, LESSON_LANGS.find((k) => lesson.targetLanguage.toLowerCase().includes(k)) || 'english')}
                    >
                      <Volume2 className="w-4 h-4 text-cyan-300" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">{p.romanizedPhonetics}</p>
                  <p className="text-xs text-slate-300 mt-1">“{p.englishTranslation}”</p>
                  <p className="text-[11px] text-slate-500 mt-1">{p.usageNote}</p>
                </div>
              ))}
              <p className="text-xs text-slate-300"><span className="text-slate-500">Grammar: </span>{lesson.grammarInsight}</p>
              <p className="text-xs text-slate-300"><span className="text-slate-500">Culture: </span>{lesson.culturalTip}</p>
              <p className="text-xs text-slate-300"><span className="text-slate-500">Practice: </span>{lesson.practiceChallenge}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
