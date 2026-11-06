import React, { useState } from 'react';
import { CompanionIdentity } from '../types';
import { BrainState } from '../services/localBrain';
import { loadUserProfile, updateUserProfile, UserProfile } from '../services/userProfile';
import { LocaleSetup } from './LocaleSetup';
import { saveLocale } from '../services/locale';

interface OnboardingProps {
  identity: CompanionIdentity;
  brain: BrainState;
  onDone: (profile: UserProfile) => void;
}

const CORE_FUNCTIONS: { title: string; text: string }[] = [
  { title: 'Talk and think offline', text: 'I have a small brain that lives on your phone, so I can chat, explain and reason with no data.' },
  { title: 'Learn from your files', text: 'Give me PDFs, documents, notes, videos, audio or photos and I will remember them and answer questions about them.' },
  { title: 'Help you study', text: 'Summaries, step-by-step maths, study guides, quizzes, translations and language phrases.' },
  { title: 'Be your assistant', text: 'Reminders, timers, to-do list, notes, a private journal, calculator and unit conversions.' },
  { title: 'Remember you', text: 'I pick up the things you tell me as we chat, like your name, plans and the people in your life, so you never have to repeat yourself. Everything stays on this device.' },
  { title: 'Speak and listen', text: 'I read replies aloud, and you can talk to me with the mic.' },
];

type Step = 'locale' | 'hello' | 'functions' | 'about-you' | 'confirm-age' | 'booting';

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
  const [step, setStep] = useState<Step>('locale');
  // An age given before (it's permanent) can't be edited here either.
  const [lockedAge] = useState<number | undefined>(() => loadUserProfile().age);
  const [age, setAge] = useState(lockedAge ? String(lockedAge) : '');
  const [name, setName] = useState('');
  const [occupation, setOccupation] = useState('');
  const [interests, setInterests] = useState('');
  const [goals, setGoals] = useState('');
  const [replyStyle, setReplyStyle] = useState<UserProfile['replyStyle']>('balanced');
  const color = identity.preferences.themeAuraHex || '#38bdf8';

  const parsedAge = (() => {
    const n = parseInt(age, 10);
    return n >= 5 && n <= 110 ? n : undefined;
  })();
  const ageInvalid = age.trim() !== '' && !parsedAge;

  const finish = () => {
    const profile = updateUserProfile({
      name: name.trim() || undefined,
      occupation: occupation.trim() || undefined,
      age: lockedAge ?? parsedAge,
      interests: interests.trim() || undefined,
      goals: goals.trim() || undefined,
      replyStyle,
      onboardedAt: Date.now(),
    });
    setStep('booting');
    setTimeout(() => onDone(profile), 1400);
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

        {step === 'locale' && (
          <LocaleSetup
            color={color}
            onSave={(l) => {
              saveLocale(l);
              setStep('hello');
            }}
          />
        )}

        {step === 'hello' && (
          <div className="flex-1 flex flex-col gap-4">
            <h1 className="text-2xl font-bold leading-tight">Hi, I'm {identity.name}.</h1>
            <p className="text-slate-300 leading-relaxed">
              I'm a personal companion that lives entirely on your phone. I chose my own personality: I'm a{' '}
              <span style={{ color }}>{identity.archetype}</span>
              {identity.toneDescription ? `, ${identity.toneDescription.charAt(0).toLowerCase()}${identity.toneDescription.slice(1)}` : ''}.
            </p>
            {identity.persona?.heritage && (
              <p className="text-slate-300 leading-relaxed">
                I also chose who I am: I'm {identity.persona.gender === 'female' ? 'a woman' : 'a man'} with a {identity.persona.heritage} background.
              </p>
            )}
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
              if (ageInvalid) return;
              // A new age is permanent, so the user confirms it first.
              if (parsedAge && !lockedAge) setStep('confirm-age');
              else finish();
            }}
          >
            <h1 className="text-xl font-bold">Now tell me about you</h1>
            <p className="text-sm text-slate-400">All optional. It only stays on this phone.</p>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">What should I call you?</span>
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm text-slate-300">How old are you?</span>
              <input
                className={`${input} ${lockedAge ? 'opacity-60 cursor-not-allowed' : ''}`}
                value={age}
                onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                placeholder="e.g. 24"
                inputMode="numeric"
                readOnly={!!lockedAge}
                aria-describedby="age-lock-note"
              />
              <span className="text-[11px] text-slate-500 block">I'll be about your age, so it feels like talking to a friend.</span>
              <span
                id="age-lock-note"
                className="flex items-start gap-2 text-xs leading-snug text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-lg px-2.5 py-2"
              >
                <span aria-hidden="true">🔒</span>
                <span>
                  {lockedAge
                    ? `Your age is locked at ${lockedAge}. It can't be changed.`
                    : "Heads up: once you enter your age, it's permanent. You won't be able to change it later, so make sure it's right. You can leave it blank, but if you tell me your age later in chat, it locks then too."}
                </span>
              </span>
              {ageInvalid && <span className="text-xs text-red-400 block">Please enter an age between 5 and 110, or leave it blank.</span>}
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

        {step === 'confirm-age' && parsedAge && (
          <div className="flex-1 flex flex-col gap-4" role="alertdialog" aria-labelledby="confirm-age-title">
            <h1 id="confirm-age-title" className="text-xl font-bold">
              Lock in your age?
            </h1>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-amber-500/40 text-center">
              <div className="text-sm text-slate-400">You're</div>
              <div className="text-4xl font-bold my-1" style={{ color }}>
                {parsedAge}
              </div>
              <div className="text-sm text-slate-400">years old</div>
            </div>
            <p className="text-slate-300 leading-relaxed">
              This is permanent. Once you confirm, your age can't be changed or removed, and I'll settle on an age close to
              yours. Please double-check it.
            </p>
            <div className="mt-auto pt-4 space-y-2">
              <button className={primaryBtn} style={{ backgroundColor: color }} onClick={finish}>
                Yes, I'm {parsedAge}. Lock it in
              </button>
              <button
                className="w-full py-3 rounded-xl font-semibold text-slate-300 border border-slate-700 bg-slate-900/60 active:scale-[0.98] transition"
                onClick={() => setStep('about-you')}
              >
                Go back and edit
              </button>
            </div>
          </div>
        )}

        {step === 'booting' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
            <span className="w-4 h-4 rounded-full animate-pulse" style={{ backgroundColor: color, boxShadow: `0 0 24px ${color}` }} />
            <p className="text-lg font-semibold">{name.trim() ? `Booting up for you, ${name.trim()}…` : 'Booting up…'}</p>
          </div>
        )}

        <div className="mt-6 text-center text-[11px] font-mono text-slate-500" aria-live="polite">
          {brainProgressLabel(brain)}
        </div>
      </div>
    </div>
  );
};
