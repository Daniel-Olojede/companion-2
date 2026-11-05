import React, { useState, useRef, useEffect } from 'react';
import { Languages, Volume2, Mic, MicOff, X, ArrowRight, Globe, Sparkles } from 'lucide-react';
import { translateText, TranslationResult } from '../services/translator';
import { speechService } from '../services/speechSynthesis';

interface TranslationModalProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
}

const LANGUAGES = [
  { code: 'es', name: 'Spanish', voiceTag: 'es' },
  { code: 'ja', name: 'Japanese', voiceTag: 'ja' },
  { code: 'fr', name: 'French', voiceTag: 'fr' },
  { code: 'it', name: 'Italian', voiceTag: 'it' },
  { code: 'de', name: 'German', voiceTag: 'de' },
  { code: 'zh', name: 'Mandarin Chinese', voiceTag: 'zh' },
  { code: 'ar', name: 'Arabic', voiceTag: 'ar' },
  { code: 'pt', name: 'Portuguese', voiceTag: 'pt' },
  { code: 'ru', name: 'Russian', voiceTag: 'ru' },
  { code: 'ko', name: 'Korean', voiceTag: 'ko' },
  { code: 'hi', name: 'Hindi', voiceTag: 'hi' },
];

export const TranslationModal: React.FC<TranslationModalProps> = ({
  isOpen,
  onClose,
  companionName,
}) => {
  const [inputText, setInputText] = useState('');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (transcript) {
            setInputText(transcript);
            handleTranslateText(transcript, targetLang);
          }
          setIsListening(false);
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
      }
    }
  }, [targetLang]);

  if (!isOpen) return null;

  const toggleMic = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleTranslateText = async (text: string, lang: string) => {
    if (!text.trim()) return;
    setIsLoading(true);
    try {
      const data = await translateText(text, lang);
      setResult(data);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleTranslateText(inputText, targetLang);
  };

  const handleSpeakTranslation = () => {
    if (!result?.translatedText) return;

    // Look for voice matching target language in browser
    const voices = window.speechSynthesis.getVoices();
    const langObj = LANGUAGES.find(l => l.name === targetLang);
    const targetVoice = langObj
      ? voices.find(v => v.lang.toLowerCase().startsWith(langObj.voiceTag))
      : null;

    const utterance = new SpeechSynthesisUtterance(result.translatedText);
    if (targetVoice) {
      utterance.voice = targetVoice;
    }
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-950/95 border border-slate-800 p-5 shadow-2xl text-slate-100 flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800/60">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wider uppercase font-mono text-white">
                Universal Travel Interpreter
              </h2>
              <p className="text-[11px] text-slate-400">
                {companionName} translates live speech and text for your travels.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Translation Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 flex-1 overflow-y-auto pr-1">
          {/* Target Language Selector */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Destination / Target Language:
            </label>
            <select
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value);
                if (inputText.trim()) handleTranslateText(inputText, e.target.value);
              }}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {/* Speech or Text Input */}
          <div className="relative">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Phrase to Translate (Speak or Type):
            </label>
            <textarea
              rows={3}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="e.g. Where is the nearest train station? How much does this cost? Take me to this address..."
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs sm:text-sm font-sans focus:outline-none focus:border-cyan-400 resize-none pr-10"
              required
            />

            {recognitionRef.current && (
              <button
                type="button"
                onClick={toggleMic}
                title={isListening ? 'Stop listening' : 'Listen via microphone'}
                className={`absolute right-2.5 bottom-3.5 p-1.5 rounded-lg text-xs transition ${
                  isListening
                    ? 'text-red-400 bg-red-950/60 animate-pulse'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              className="px-4 py-2 rounded-xl text-xs font-mono font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-md transition flex items-center gap-1.5 disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Translating...' : 'Translate'}</span>
            </button>
          </div>

          {/* Translation Result Card */}
          {result && (
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5 animate-fade-in shadow-inner">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 font-semibold">
                  Translation ({targetLang}):
                </span>
                <button
                  type="button"
                  onClick={handleSpeakTranslation}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 hover:bg-cyan-900 transition"
                  title="Speak translation aloud in native pronunciation"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Speak Aloud</span>
                </button>
              </div>

              <div className="text-base sm:text-lg font-medium text-white leading-relaxed">
                {result.translatedText}
              </div>

              {result.phonetics && (
                <div className="text-xs font-mono text-slate-400 bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 text-[10px] block uppercase">Phonetic Pronunciation:</span>
                  <span className="text-cyan-200">{result.phonetics}</span>
                </div>
              )}

              {result.travelTip && (
                <div className="text-[11px] font-sans text-emerald-300 bg-emerald-950/20 p-2 rounded-lg border border-emerald-900/40">
                  💡 <strong className="text-emerald-200">Travel Insight:</strong> {result.travelTip}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>Dual-Core: Gemini 2.5 Flash Online • Offline Lexicon Abroad</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg text-xs font-mono text-slate-300 hover:text-white bg-slate-900 border border-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
