import React, { useEffect, useRef, useState } from 'react';
import { CompanionIdentity } from '../types';
import { BrainState } from '../services/localBrain';
import { loadUserProfile, updateUserProfile, UserProfile } from '../services/userProfile';

interface OnboardingProps {
  identity: CompanionIdentity;
  brain: BrainState;
  onDone: (profile: UserProfile) => void;
}

const CORE_FUNCTIONS: { title: string; text: string }[] = [
  { title: 'Talk and think offline', text: 'I have a small brain that lives on your phone, so I can chat, explain and reason with no data.' },
  { title: 'Learn from your files', text: 'Give me PDFs, documents, notes, videos, audio or photos and I will remember them and answer questions about them.' },
  { title: 'Scan anything', text: 'Point the camera at a sign, menu, plant, gadget or homework question and I will translate it, read it, tell you what it is or solve it. Works offline.' },
  { title: 'Think hard', text: 'Step-by-step maths and physics, essays, stories, letters, summaries, study guides, quizzes and translations.' },
  { title: 'Use your phone for you', text: 'Call or text someone, open apps, get directions, switch on the flashlight, set alarms and reminders. Just ask.' },
  { title: 'Be your assistant', text: 'Reminders, timers, to-do list, notes, a private journal, calculator and unit conversions.' },
  { title: 'Remember you', text: 'I pick up the things you tell me as we chat, like your name, plans and the people in your life, so you never have to repeat yourself. Everything stays on this device.' },
  { title: 'Speak and listen', text: 'I read replies aloud, and you can talk to me with the mic.' },
];

type Step = 'hello' | 'functions' | 'about-you' | 'booting';

export function brainProgressLabel(brain: BrainState): string {
  const model = brain.model;
  switch (brain.status) {
    case 'ready':
      return 'Brain ready, works offline';
    case 'downloading':
      return `Downloading my ${model?.label || 'brain'}: ${brain.percent ?? 0}%${
        brain.totalMB ? ` (${(brain.loadedMB || 0).toFixed(0)} of ${brain.totalMB.toFixed(0)} MB)` : ''
      }`;
    case 'loading':
      return 'Waking up my brain…';
    case 'sleeping':
      return 'Brain resting to save memory';
    case 'error':
      return brain.error || 'Brain download paused. I will retry when you are online.';
    default:
      return navigator.onLine ? 'Getting ready to download my brain…' : 'I will download my brain when you are online.';
  }
}

export const Onboarding: React.FC<OnboardingProps> = ({ identity, brain, onDone }) => {
  // Pre-fill with anything already known, so replaying the intro never loses answers.
  const [saved] = useState(() => loadUserProfile());
  const [step, setStep] = useState<Step>('hello');
  const [name, setName] = useState(saved.name || '');
  const [occupation, setOccupation] = useState(saved.occupation || '');
  const [interests, setInterests] = useState(saved.interests || '');
  const [goals, setGoals] = useState(saved.goals || '');
  const [replyStyle, setReplyStyle] = useState<UserProfile['replyStyle']>(saved.replyStyle || 'balanced');
  const color = identity.preferences.themeAuraHex || '#38bdf8';
  const doneRef = useRef(false);
  const profileRef = useRef<UserProfile | null>(null);

  // The brain downloads quietly from the moment the app opens. After the form,
  // hold on "Booting up" until it is ready so the very first reply is a real one.
  useEffect(() => {
    if (step !== 'booting' || doneRef.current) return;
    const settled = brain.status === 'ready' || brain.status === 'error' || (!navigator.onLine && brain.status !== 'loading');
    const finish = () => {
      if (doneRef.current || !profileRef.current) return;
      doneRef.current = true;
      onDone(profileRef.current);
    };
    if (settled) {
      const t = setTimeout(finish, 1200);
      return () => clearTimeout(t);
    }
    // Never keep someone waiting forever on a very slow connection.
    const cap = setTimeout(finish, 120000);
    return () => clearTimeout(cap);
  }, [step, brain.status, onDone]);

  const finish = () => {
    const profile = updateUserProfile({
      name: name.trim() || undefined,
      occupation: occupation.trim() || undefined,
      interests: interests.trim() || undefined,
      goals: goals.trim() || undefined,
      replyStyle,
      onboardedAt: Date.now(),
    });
    profileRef.current = profile;
    setStep('booting');
  };

  const primaryBtn = 'w-full py-3 rounded-xl font-semibold text-slate-950 active:scale-[0.98] transition';
  const input =
    'w-full bg-slate-900/80 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 select-text';

  return (
    <div className="fixed inset-0 z-50 bg-[#03060f] text-slate-100 overflow-y-auto overscroll-contain" style={{ touchAction: 'pan-y' }}>
      <div className="min-h-full w-full max-w-md mx-auto px-5 py-8 flex flex-col">
        <div className="flex items-center gap-2 mb-6">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 12px ${color}` }} />
          <span className="font-mono text-sm tracking-[0.2em] uppercase font-semibold">{identity.name}</span>
        </div>

        {step === 'hello' && (
          <div className="flex-1 flex flex-col gap-4">
            <h1 className="text-2xl font-bold leading-tight">Hi, I'm {identity.name}.</h1>
            <p className="text-slate-300 leading-relaxed">
              I'm a personal companion that lives entirely on your phone. I chose my own name and personality, and no one else
              has one quite like me. I'm a{/^[aeiou]/i.test(identity.archetype) ? 'n' : ''}{' '}
              <span style={{ color }}>{identity.archetype}</span>
              {identity.toneDescription ? `, ${identity.toneDescription.charAt(0).toLowerCase()}${identity.toneDescription.slice(1)}` : ''}.
            </p>
            <p className="text-slate-400 italic">&ldquo;{identity.preferences.philosophicalAxiom}&rdquo;</p>
            <p className="text-slate-300 leading-relaxed">
              I don't need the internet to think. Your conversations, files and notes never leave this device. I grow and
              change the more we talk and the more you teach me.
            </p>
            <div className="mt-auto pt-6">
              <button className={primaryBtn} style={{ backgroundColor: color }} onClick={() => setStep('functions')}>
                Nice to meet you
              </button>
            </div>
          </div>
        )}

        {step === 'functions' && (
          <div className="flex-1 flex flex-col gap-4">
            <h1 className="text-xl font-bold">Here's what I can do</h1>
            <ul className="space-y-3">
              {CORE_FUNCTIONS.map((f) => (
                <li key={f.title} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                  <div className="text-sm font-semibold" style={{ color }}>
                    {f.title}
                  </div>
                  <div className="text-sm text-slate-300 mt-0.5">{f.text}</div>
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-500">
              There are no menus to learn. Just talk to me, and ask "what can you do?" any time.
            </p>
            <div className="mt-auto pt-4">
              <button className={primaryBtn} style={{ backgroundColor: color }} onClick={() => setStep('about-you')}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'about-you' && (
          <form
            className="flex-1 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              finish();
            }}
          >
            <h1 className="text-xl font-bold">Now tell me about you</h1>
            <p className="text-sm text-slate-400">All optional. It only stays on this phone.</p>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">What should I call you?</span>
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">What do you do?</span>
              <input className={input} value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. a student, a nurse, a developer" />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">What are you into?</span>
              <input className={input} value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="e.g. football, music, physics" />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">What would you like my help with most?</span>
              <input className={input} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="e.g. passing my exams, staying organised" />
            </label>
            <div className="space-y-1.5">
              <span className="text-sm text-slate-300">How should I reply?</span>
              <div className="grid grid-cols-3 gap-2">
                {(['short', 'balanced', 'detailed'] as const).map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setReplyStyle(s)}
                    className={`py-2 rounded-xl text-sm capitalize border ${
                      replyStyle === s ? 'text-slate-950 border-transparent' : 'text-slate-300 border-slate-700 bg-slate-900/60'
                    }`}
                    style={replyStyle === s ? { backgroundColor: color } : undefined}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-auto pt-4">
              <button type="submit" className={primaryBtn} style={{ backgroundColor: color }}>
                Start
              </button>
            </div>
          </form>
        )}

        {step === 'booting' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
            <span className="w-4 h-4 rounded-full animate-pulse" style={{ backgroundColor: color, boxShadow: `0 0 24px ${color}` }} />
            <p className="text-lg font-semibold">{name.trim() ? `Booting up for you, ${name.trim()}…` : 'Booting up…'}</p>
            {identity.persona?.code && <p className="text-[11px] font-mono text-slate-600">version {identity.persona.code}</p>}
          </div>
        )}

      </div>
    </div>
  );
};
