import React, { useState, useRef, useEffect } from 'react';
import { CurrentInteraction, CompanionIdentity } from '../types';
import { ArrowUp, Mic, MicOff, Plus, Square, ScanLine, Languages } from 'lucide-react';

interface InteractionStreamProps {
  currentInteraction: CurrentInteraction | null;
  identity: CompanionIdentity;
  isProcessing: boolean;
  onSendMessage: (text: string) => void;
  onAttach?: () => void;
  onScan?: () => void;
  onLanguages?: () => void;
  onStop?: () => void;
}

export const InteractionStream: React.FC<InteractionStreamProps> = ({
  currentInteraction,
  identity,
  isProcessing,
  onSendMessage,
  onAttach,
  onScan,
  onLanguages,
  onStop,
}) => {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const recognitionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  // Keep the newest words in view while a reply streams in, unless the user
  // has scrolled up to read something.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [currentInteraction?.companionResponse]);
  useEffect(() => {
    stickToBottom.current = true;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [currentInteraction?.userUtterance]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (transcript) {
            setInputText(transcript);
            onSendMessage(transcript);
          }
          setIsListening(false);
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
      }
    }
  }, [onSendMessage]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isProcessing) return;
    const msg = inputText.trim();
    setInputText('');
    onSendMessage(msg);
  };

  const primaryColor = identity.preferences.themeAuraHex || '#38bdf8';

  return (
    <div className="relative w-full max-w-2xl mx-auto px-4 pb-4 sm:pb-6 z-20 flex flex-col gap-3">
      {/* Living Dialogue Manifestation */}
      <div className="min-h-[90px] flex flex-col justify-end">
        {currentInteraction?.lifecycleNotice && (
          <div className="mb-2 px-3 py-1 rounded-full bg-slate-900/40 border border-slate-800 text-[10px] font-mono text-slate-400 text-center tracking-wider transition-opacity">
            ✦ {currentInteraction.lifecycleNotice}
          </div>
        )}

        {currentInteraction?.userUtterance && (
          <div className="flex justify-end mb-2 transition-all duration-300">
            <div className="max-w-[85%] sm:max-w-[75%] px-3.5 py-2 rounded-2xl bg-slate-900/60 border border-slate-800/60 text-slate-300 text-xs sm:text-sm backdrop-blur-md">
              {currentInteraction.userUtterance}
            </div>
          </div>
        )}

        {currentInteraction?.companionResponse ? (
          <div className="flex justify-start transition-all duration-300">
            <div
              className="max-w-[92%] sm:max-w-[85%] px-4 py-3 rounded-2xl bg-slate-950/75 border backdrop-blur-md text-slate-100 text-sm sm:text-base leading-relaxed shadow-lg flex flex-col gap-1.5"
              style={{
                borderColor: `${primaryColor}30`,
              }}
            >
              {currentInteraction.activeSkillInvoked && (
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-cyan-400 tracking-wider uppercase opacity-80">
                  <span className="w-1 h-1 rounded-full bg-cyan-400" />
                  <span>Synthesizing {currentInteraction.activeSkillInvoked}</span>
                </div>
              )}
              <div
                ref={scrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
                }}
                className="max-h-[42vh] overflow-y-auto overscroll-contain select-text"
                style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
              >
                <p className="whitespace-pre-wrap font-light break-words">{currentInteraction.companionResponse}</p>
              </div>
            </div>
          </div>
        ) : isProcessing ? (
          <div className="flex justify-start">
            <div className="px-4 py-2 rounded-full bg-slate-950/60 border border-slate-800/80 flex items-center gap-1.5 backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse delay-150" />
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse delay-300" />
            </div>
          </div>
        ) : null}
      </div>

      {/* Clean Futuristic Floating Capsule Bar */}
      <form
        onSubmit={handleSubmit}
        className="relative flex items-center rounded-2xl bg-slate-950/60 border border-slate-800/70 focus-within:border-cyan-500/50 backdrop-blur-lg px-3 py-1.5 transition shadow-lg shadow-black/40"
      >
        {onAttach && (
          <button
            type="button"
            onClick={onAttach}
            aria-label="Teach me from a file"
            title="Teach me from a file, video or photo"
            className="p-1.5 mr-1 rounded-lg text-slate-400 hover:text-white shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
        {onScan && (
          <button
            type="button"
            onClick={onScan}
            aria-label="Scan with the camera"
            title="Scan: translate, identify or solve what the camera sees"
            className="p-1.5 mr-1 rounded-lg text-slate-400 hover:text-white shrink-0"
          >
            <ScanLine className="w-4 h-4" />
          </button>
        )}
        {onLanguages && (
          <button
            type="button"
            onClick={onLanguages}
            aria-label="Languages"
            title="Translate and learn languages, offline"
            className="p-1.5 mr-1 rounded-lg text-slate-400 hover:text-white shrink-0"
          >
            <Languages className="w-4 h-4" />
          </button>
        )}
        <input
          ref={inputRef}
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isProcessing}
          placeholder={`Talk to ${identity.name}…`}
          className="w-full bg-transparent text-white placeholder-slate-500 text-sm focus:outline-none py-1.5 pl-1 pr-2 disabled:opacity-40"
        />

        <div className="flex items-center gap-1 shrink-0">
          {recognitionRef.current && (
            <button
              type="button"
              onClick={toggleMic}
              title={isListening ? 'Stop listening' : 'Voice input'}
              className={`p-1.5 rounded-lg text-xs transition ${
                isListening
                  ? 'text-red-400 bg-red-950/60 animate-pulse'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          {isProcessing && onStop ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop"
            className="w-7 h-7 rounded-xl flex items-center justify-center bg-slate-700 text-white"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          ) : (
          <button
            type="submit"
            disabled={!inputText.trim() || isProcessing}
            aria-label="Send"
            className="w-7 h-7 rounded-xl flex items-center justify-center transition disabled:opacity-20 text-white hover:scale-105 active:scale-95"
            style={{
              backgroundColor: primaryColor,
            }}
          >
            <ArrowUp className="w-4 h-4 text-slate-950 font-bold" />
          </button>
          )}
        </div>
      </form>
    </div>
  );
};
