import React, { useState, useEffect } from 'react';
import { describeLook, lookFor } from '../services/appearance';
import { CompanionIdentity, CompanionMood } from '../types';
import { X, Play, Globe, WifiOff } from 'lucide-react';
import { getRecommendedVoiceProfile } from '../services/voiceProfiles';
import { speechService } from '../services/speechSynthesis';
import { onNeuralVoiceChange, NeuralVoiceState } from '../services/neuralVoice';
import { voiceInfo } from '../services/voiceCatalog';

interface AutonomousHUDProps {
  identity: CompanionIdentity;
  mood: CompanionMood;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenBookModal: () => void;
  onOpenAPKModal: () => void;
  onOpenTasksModal: () => void;
  brainStatusText?: string;
  isWakeWordActive: boolean;
  onToggleWakeWord: () => void;
  onTriggerSpontaneousThought: () => void;
  onUpdateIdentity?: (updated: CompanionIdentity) => void;
  activeBackgroundTaskCount?: number;
  identityCardOpen?: boolean;
  onIdentityCardChange?: (open: boolean) => void;
}

export const AutonomousHUD: React.FC<AutonomousHUDProps> = ({
  identity,
  mood,
  isMuted,
  onToggleMute,
  onOpenBookModal,
  onOpenAPKModal,
  onOpenTasksModal,
  brainStatusText,
  isWakeWordActive,
  onToggleWakeWord,
  onTriggerSpontaneousThought,
  onUpdateIdentity,
  activeBackgroundTaskCount = 0,
  identityCardOpen,
  onIdentityCardChange,
}) => {
  const [localCardOpen, setLocalCardOpen] = useState(false);
  const showIdentityCard = identityCardOpen ?? localCardOpen;
  const setShowIdentityCard = (open: boolean) => {
    setLocalCardOpen(open);
    onIdentityCardChange?.(open);
  };
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isDataOn, setIsDataOn] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : false
  );
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>(
    identity.preferences.voiceProfile?.preferredVoiceName || ''
  );

  const [neural, setNeural] = useState<NeuralVoiceState>({ status: 'absent' });
  useEffect(() => onNeuralVoiceChange(setNeural), []);
  const persona = identity.persona;
  const voiceLabel = persona
    ? `${voiceInfo(persona.voice.primary)?.label || persona.voice.primary} + ${voiceInfo(persona.voice.secondary)?.label || persona.voice.secondary} (${Math.round(persona.voice.mix * 100)}/${100 - Math.round(persona.voice.mix * 100)})`
    : '';
  const neuralText =
    neural.status === 'ready'
      ? 'Natural voice ready, works offline'
      : neural.status === 'downloading'
        ? `Downloading natural voice: ${neural.percent ?? 0}%`
        : neural.status === 'loading'
          ? 'Loading natural voice…'
          : neural.status === 'disabled'
            ? 'Using the phone voice. Say "use your natural voice" to switch back.'
            : neural.status === 'error'
              ? 'Natural voice paused, will retry online'
              : 'Natural voice downloads automatically when online';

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
      `Hey, it's ${identity.name}. This is what I sound like with this voice.`,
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

      {/* Right: quiet brain status (no buttons; everything is done by talking) */}
      {brainStatusText && (
        <div className="text-[10px] font-mono text-slate-500 tracking-wider text-right max-w-[55%] truncate" aria-live="polite">
          {brainStatusText}
        </div>
      )}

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
                    <option value="">{persona ? `Natural voice: ${voiceLabel}` : `Auto-Tuned to Name (${voiceProfile.timbre})`}</option>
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
                  {neuralText}. Say &ldquo;new voice&rdquo; for a different blend, or pick one of your phone&rsquo;s voices here.
                </div>
              </div>

              {persona && (
                <div className="space-y-1.5">
                  <span className="text-slate-500 block text-[10px] uppercase">Personality</span>
                  <div className="text-[11px] text-slate-400">
                    {[persona.age ? `${persona.age}` : '', persona.gender === 'female' ? 'Female' : 'Male', persona.heritage].filter(Boolean).join(' · ')}
                  </div>
                  {describeLook(lookFor(identity)) && (
                    <div className="text-[11px] text-slate-400">Look: {describeLook(lookFor(identity))}</div>
                  )}
                  <div className="text-slate-300">{persona.traits.join(' · ')}</div>
                  <div className="text-[11px] text-slate-400">Humour: {persona.humor}. Talks in {persona.speakingStyle}.</div>
                  <div className="text-[11px] text-slate-400">Loves {persona.likes.join(', ')}. Can&rsquo;t stand {persona.dislikes.join(' or ')}.</div>
                  <div className="text-[11px] text-slate-400">
                    Favourites: {Object.entries(persona.favorites).map(([k, v]) => `${k} ${v}`).join(', ')}.
                  </div>
                  <div className="text-[11px] text-slate-400 italic">&ldquo;{persona.catchphrase}&rdquo;</div>
                </div>
              )}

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
                  <div>✦ Just talk to me. Ask &ldquo;what can you do?&rdquo; any time.</div>
                  <div>✦ Tap the + in the message bar for everything: files, scanning, languages, voice, hands-free and more.</div>
                  <div>✦ Say &ldquo;mute&rdquo; / &ldquo;unmute&rdquo;, or &ldquo;listen for my name&rdquo; for hands-free.</div>
                  <div>✦ Reminders, timers, notes, to-do list, journal, calculator and conversions all work offline.</div>
                  <div>✦ Phone control: &ldquo;turn on the torch&rdquo;, &ldquo;vibrate&rdquo;, &ldquo;keep the screen on&rdquo;, &ldquo;battery&rdquo;, &ldquo;call Mum&rdquo;, &ldquo;navigate to…&rdquo;.</div>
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
