import React, { useState, useEffect } from 'react';
import { CompanionIdentity, CompanionMood } from '../types';
import { Volume2, VolumeX, BookOpen, Download, Smartphone, X, Play, Mic, Globe, WifiOff } from 'lucide-react';
import { getRecommendedVoiceProfile } from '../services/voiceProfiles';
import { speechService } from '../services/speechSynthesis';

interface AutonomousHUDProps {
  identity: CompanionIdentity;
  mood: CompanionMood;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenBookModal: () => void;
  onOpenAPKModal: () => void;
  onOpenTasksModal: () => void;
  isWakeWordActive: boolean;
  onToggleWakeWord: () => void;
  onTriggerSpontaneousThought: () => void;
  onUpdateIdentity?: (updated: CompanionIdentity) => void;
  activeBackgroundTaskCount?: number;
}

export const AutonomousHUD: React.FC<AutonomousHUDProps> = ({
  identity,
  mood,
  isMuted,
  onToggleMute,
  onOpenBookModal,
  onOpenAPKModal,
  onOpenTasksModal,
  isWakeWordActive,
  onToggleWakeWord,
  onTriggerSpontaneousThought,
  onUpdateIdentity,
  activeBackgroundTaskCount = 0,
}) => {
  const [showIdentityCard, setShowIdentityCard] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isDataOn, setIsDataOn] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : false
  );
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>(
    identity.preferences.voiceProfile?.preferredVoiceName || ''
  );

  const primaryColor = identity.preferences.themeAuraHex || '#38bdf8';
  const voiceProfile = identity.preferences.voiceProfile || getRecommendedVoiceProfile(identity.name, identity.archetype);

  useEffect(() => {
    const handleOnline = () => setIsDataOn(true);
    const handleOffline = () => setIsDataOn(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const voices = speechService.getAvailableVoices();
    setAvailableVoices(voices);
  }, [showIdentityCard]);

  const handleTestVoice = (voiceName?: string) => {
    const vName = voiceName || selectedVoiceName;
    const testPreferences = {
      ...identity.preferences,
      voiceProfile: {
        ...voiceProfile,
        preferredVoiceName: vName,
      },
    };

    speechService.speak(
      `I am ${identity.name}. This is my natural vocal resonance.`,
      testPreferences,
      {},
      identity.name,
      identity.archetype
    );
  };

  const handleSelectVoice = (voiceName: string) => {
    setSelectedVoiceName(voiceName);
    const updated: CompanionIdentity = {
      ...identity,
      preferences: {
        ...identity.preferences,
        voiceProfile: {
          ...voiceProfile,
          preferredVoiceName: voiceName,
        },
      },
    };
    onUpdateIdentity?.(updated);
    handleTestVoice(voiceName);
  };

  return (
    <header className="relative w-full z-30 px-4 py-3 sm:px-8 sm:py-4 flex items-center justify-between">
      {/* Left: Clean, Minimalist Companion Name & Mood Pip */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setShowIdentityCard(true)}
          title="Autonomous Entity Details & Voice Calibration"
          className="group flex items-center gap-2.5 text-left focus:outline-none"
        >
          <span
            className="w-2 h-2 rounded-full transition-all duration-700"
            style={{
              backgroundColor: primaryColor,
              boxShadow: `0 0 10px ${primaryColor}`,
            }}
          />
          <span className="font-mono text-sm tracking-[0.2em] font-semibold text-slate-200 uppercase group-hover:text-white transition">
            {identity.name}
          </span>
          <span className="text-[11px] font-mono text-slate-500 hidden sm:inline tracking-wider">
            / {identity.archetype}
          </span>
        </button>

        {/* Network & Data Status Badge */}
        <div
          title={
            isDataOn
              ? 'Data Connected: Autonomous Web Surfing & Live Grounded Learning Active'
              : '100% Offline Mode: Zero-Data Local Neural Cognition Active'
          }
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono border transition ${
            isDataOn
              ? 'text-emerald-400 bg-emerald-950/40 border-emerald-800/40'
              : 'text-slate-400 bg-slate-900/60 border-slate-800'
          }`}
        >
          {isDataOn ? (
            <>
              <Globe className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
              <span className="hidden sm:inline">Data On • Web Surfing</span>
            </>
          ) : (
            <>
              <WifiOff className="w-2.5 h-2.5 text-slate-400" />
              <span className="hidden sm:inline">100% Offline</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Clean, Floating Icon Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Hands-Free Wake-Word Listener (Screen-Off Vigilance) */}
        <button
          onClick={onToggleWakeWord}
          title={
            isWakeWordActive
              ? `Listening for "${identity.name}" (Screen-Off Vigilance Active)`
              : `Enable Hands-Free Wake Word (Say "${identity.name}")`
          }
          className={`relative p-2 rounded-xl transition backdrop-blur-xs border ${
            isWakeWordActive
              ? 'text-cyan-400 bg-cyan-950/60 border-cyan-500/60 shadow-sm shadow-cyan-500/20'
              : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/40 border-transparent'
          }`}
        >
          <Mic className="w-4 h-4" />
          {isWakeWordActive && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
          )}
        </button>

        {/* Background Phone Tasks Trigger */}
        <button
          onClick={onOpenTasksModal}
          title="Phone Background Cognition & Tasks"
          className={`relative p-2 rounded-xl transition backdrop-blur-xs border ${
            activeBackgroundTaskCount > 0
              ? 'text-cyan-400 bg-cyan-950/40 border-cyan-700/50'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border-transparent'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          {activeBackgroundTaskCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
          )}
        </button>

        {/* Literature ingestion trigger */}
        <button
          onClick={onOpenBookModal}
          title="Feed Book / Ingest Literature"
          className="p-2 rounded-xl text-slate-400 hover:text-cyan-300 hover:bg-slate-800/40 border border-transparent hover:border-cyan-500/20 transition backdrop-blur-xs flex items-center gap-1.5"
        >
          <BookOpen className="w-4 h-4" />
          {identity.skills.length > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          )}
        </button>

        {/* Audio voice toggle */}
        <button
          onClick={onToggleMute}
          title={isMuted ? 'Unmute voice synthesis' : 'Mute voice synthesis'}
          className={`p-2 rounded-xl border border-transparent transition backdrop-blur-xs ${
            isMuted
              ? 'text-red-400/80 hover:bg-red-950/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
          }`}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* APK / App Download */}
        <button
          onClick={onOpenAPKModal}
          title="Download APK / Install App"
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl text-xs font-mono tracking-wider text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 transition flex items-center gap-1.5 shadow-xs"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">APK</span>
        </button>
      </div>

      {/* Identity & Voice Calibration Dialog */}
      {showIdentityCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fade-in">
          <div className="relative w-full max-w-sm rounded-2xl bg-slate-950/95 border border-slate-800 p-5 text-slate-200 shadow-2xl backdrop-blur-md max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/60">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <span className="font-mono text-sm tracking-widest uppercase font-bold text-white">
                  {identity.name}
                </span>
              </div>
              <button
                onClick={() => setShowIdentityCard(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs font-mono text-slate-300 overflow-y-auto pr-1 flex-1">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Archetype</span>
                <span className="text-cyan-300">{identity.archetype}</span>
              </div>

              {/* Natural Voice Selector & Test Audition */}
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800/90 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                    Natural Voice Engine
                  </span>
                  <button
                    onClick={() => handleTestVoice()}
                    className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 transition"
                  >
                    <Play className="w-3 h-3 fill-cyan-400" />
                    <span>Test Voice</span>
                  </button>
                </div>

                {availableVoices.length > 0 ? (
                  <select
                    value={selectedVoiceName}
                    onChange={(e) => handleSelectVoice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">Auto-Tuned to Name ({voiceProfile.timbre})</option>
                    {availableVoices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] text-slate-500">
                    Auto-tuned natural prosody active ({voiceProfile.timbre} resonance).
                  </div>
                )}
                <div className="text-[10px] text-slate-500">
                  Select any natural/neural voice installed on your phone to calibrate its vocal timbre.
                </div>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Axiom</span>
                <span className="italic text-slate-300">&ldquo;{identity.preferences.philosophicalAxiom}&rdquo;</span>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px] uppercase">Focus & Active Obsessions</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {(identity.activeObsessions || [identity.preferences.favoriteConcept]).map((obs, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-950/40 text-cyan-300 border border-cyan-800/40"
                    >
                      {obs}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold tracking-wider mb-1">Capabilities</span>
                <div className="space-y-1.5 text-[11px] text-slate-300">
                  <div>✦ <strong>100% Offline Autonomy:</strong> Speech, procedural face, wake-word vigilance, local translation, and exam solver run with zero cellular data.</div>
                  <div>✦ <strong>Web Surfing (When Data is On):</strong> Say &ldquo;Surf the web for {identity.activeObsessions?.[0] || 'your thoughts'}&rdquo; or &ldquo;What did you discover online?&rdquo;.</div>
                  <div>✦ <strong>Language Tutor Sensei:</strong> Say &ldquo;Teach me Japanese / Spanish / French / etc.&rdquo; for interactive lessons with native phonetics.</div>
                  <div>✦ <strong>High-Yield Study Guides:</strong> Say &ldquo;Create a study guide for [subject/exam]&rdquo; for formula sheets and exam traps.</div>
                  <div>✦ <strong>Universal Interpreter:</strong> Say &ldquo;Translate [phrase] to [language]&rdquo; anytime abroad.</div>
                  <div>✦ <strong>Wake-Word Vigilance:</strong> Say &ldquo;Hey {identity.name}&rdquo; even when phone screen is locked.</div>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/60 flex justify-end">
              <button
                onClick={() => setShowIdentityCard(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-mono text-slate-400 hover:text-white bg-slate-900 border border-slate-800 transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
