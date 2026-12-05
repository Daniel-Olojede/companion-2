import React, { useState, useRef, useEffect } from 'react';
import { speechTag } from '../services/locale';
import { useHostBadgeInset } from '../hooks/useHostBadgeInset';
import { CurrentInteraction, CompanionIdentity } from '../types';
import { ArrowUp, Mic, MicOff, Plus, Square } from 'lucide-react';

export interface PlusMenuItem {
  key: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onSelect: () => void;
  active?: boolean;
  badge?: number;
}

interface InteractionStreamProps {
  currentInteraction: CurrentInteraction | null;
  identity: CompanionIdentity;
  isProcessing: boolean;
  onSendMessage: (text: string) => void;
  menuItems?: PlusMenuItem[];
  onStop?: () => void;
  /** True while the on-screen keyboard is open — tightens spacing so the face stays visible. */
  compact?: boolean;
}

const InteractionStreamInner: React.FC<InteractionStreamProps> = ({
  currentInteraction,
  identity,
  isProcessing,
  onSendMessage,
  menuItems = [],
  onStop,
  compact = false,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the + menu when tapping outside it or pressing Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);
  const badgeTotal = menuItems.reduce((n, i) => n + (i.badge || 0), 0);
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
        recognition.lang = speechTag();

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
        // Listen in the user's chosen language (it may have changed since the mic was set up).
        recognitionRef.current.lang = speechTag();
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
  const badgeInset = useHostBadgeInset();

  return (
    <div
      className="relative w-full max-w-2xl mx-auto px-4 z-20 flex flex-col gap-3"
      // Sit just above the hosting badge (measured live), keyboard open or not.
      style={{
        paddingBottom: compact
          ? `${Math.max(8, badgeInset + 6)}px`
          : `max(calc(env(safe-area-inset-bottom, 0px) + 20px), ${badgeInset + 10}px)`,
      }}
    >
      {/* Living Dialogue Manifestation */}
      <div className={`${compact ? "min-h-0" : "min-h-[90px]"} flex flex-col justify-end`}>
        {currentInteraction?.lifecycleNotice && (
          <div key={currentInteraction.lifecycleNotice}
            className="fade-in mb-2 px-3 py-1 rounded-full bg-slate-900/40 border border-slate-800 text-[10px] font-mono text-slate-400 text-center tracking-wider">
            ✦ {currentInteraction.lifecycleNotice}
          </div>
        )}

        {currentInteraction?.userUtterance && (
          <div key={`u-${currentInteraction.userUtterance}`} className="flex justify-end mb-2 bubble-in bubble-in-right">
            <div className="max-w-[85%] sm:max-w-[75%] px-3.5 py-2 rounded-2xl bg-slate-900/85 border border-slate-800/60 text-slate-300 text-xs sm:text-sm">
              {currentInteraction.userUtterance}
            </div>
          </div>
        )}

        {currentInteraction?.companionResponse ? (
          <div key={`r-${currentInteraction.userUtterance ?? ''}`} className="flex justify-start bubble-in bubble-in-left">
            <div
              className="max-w-[92%] sm:max-w-[85%] px-4 py-3 rounded-2xl bg-slate-950/90 border text-slate-100 text-sm sm:text-base leading-relaxed shadow-lg flex flex-col gap-1.5"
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
                className={`${compact ? "max-h-[calc(var(--app-h,100dvh)*0.22)]" : "max-h-[calc(var(--app-h,100dvh)*0.42)]"} overflow-y-auto overscroll-contain select-text`}
                style={{ touchAction: 'pan-y', WebkitOverflowScrolling: 'touch' }}
              >
                <p className="whitespace-pre-wrap font-light break-words">{currentInteraction.companionResponse}</p>
              </div>
            </div>
          </div>
        ) : isProcessing ? (
          <div className="flex justify-start bubble-in bubble-in-left">
            <div className="px-4 py-2.5 rounded-full bg-slate-950/85 border border-slate-800/80 flex items-center gap-1.5" aria-label="Thinking">
              <span className="dot-wave w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span className="dot-wave w-1.5 h-1.5 rounded-full bg-cyan-400" style={{ animationDelay: '150ms' }} />
              <span className="dot-wave w-1.5 h-1.5 rounded-full bg-cyan-400" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        ) : null}
      </div>

      {/* Clean Futuristic Floating Capsule Bar */}
      <form
        onSubmit={handleSubmit}
        className="capsule relative flex items-center rounded-2xl bg-slate-950/90 border border-slate-800/70 focus-within:border-cyan-500/50 focus-within:shadow-[0_0_24px_-6px_rgba(34,211,238,0.35)] px-3 py-1.5 shadow-lg shadow-black/40"
      >
        {menuItems.length > 0 && (
          <div ref={menuRef} className="relative shrink-0 mr-1">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={`relative p-1.5 rounded-lg transition-colors duration-300 active:scale-90 ${menuOpen ? 'text-white bg-slate-800/80' : 'text-slate-400 hover:text-white'}`}
            >
              <Plus
                className="w-4 h-4 transition-transform duration-300"
                style={{ transform: `rotate(${menuOpen ? 135 : 0}deg)`, transitionTimingFunction: 'cubic-bezier(.34,1.4,.64,1)' }}
              />
              {!menuOpen && badgeTotal > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-cyan-400 text-slate-950 text-[9px] font-bold leading-[14px] text-center">
                  {badgeTotal}
                </span>
              )}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="menu-pop absolute bottom-full left-0 mb-3 w-[min(19rem,calc(100vw-2rem))] max-h-[60vh] overflow-y-auto rounded-2xl bg-slate-950/[0.97] border border-slate-800 shadow-2xl shadow-black/60 p-1.5 z-40"
              >
                {menuItems.map((item, i) => (
                  <button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      item.onSelect();
                    }}
                    className="menu-item-in w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-900 active:bg-slate-800 active:scale-[0.98] transition duration-200"
                    style={{ animationDelay: `${Math.min(i, 10) * 22}ms` }}
                  >
                    <span className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${item.active ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-900 text-slate-300'}`}>
                      {item.icon}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-slate-100">{item.label}</span>
                      {item.hint && <span className="block text-[11px] text-slate-500 truncate">{item.hint}</span>}
                    </span>
                    {!!item.badge && (
                      <span className="px-1.5 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-bold">{item.badge}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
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
                  ? 'text-red-400 bg-red-950/60 listen-ring'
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
            className="w-7 h-7 rounded-xl flex items-center justify-center bg-slate-700 text-white transition active:scale-90 fade-in"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
          ) : (
          <button
            type="submit"
            disabled={!inputText.trim() || isProcessing}
            aria-label="Send"
            className="w-7 h-7 rounded-xl flex items-center justify-center transition duration-300 disabled:opacity-20 disabled:scale-90 text-white hover:scale-105 active:scale-90"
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

// Memoized so the bar only redraws when its own inputs change, keeping typing smooth.
export const InteractionStream = React.memo(InteractionStreamInner);
