/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { setMouthLevel } from './services/mouthLevel';
import {
  CompanionIdentity,
  CompanionMood,
  FacialExpression,
  CurrentInteraction,
  BookSkill,
  BackgroundTask
} from './types';
import { loadCompanionIdentity, saveCompanionIdentity } from './services/storage';
import { CognitiveEngine } from './services/cognitiveEngine';
import { speechService } from './services/speechSynthesis';
import { backgroundTaskManager } from './services/backgroundTaskManager';
import { wakeWordService } from './services/wakeWordService';
import { parseTranslationIntent, translateText } from './services/translator';
import { parseExamStudyIntent, solveExamProblem } from './services/examStudy';
import { parseStudyGuideIntent, generateStudyGuide } from './services/studyGuideService';
import { parseLanguageTutorIntent, generateLanguageLesson } from './services/languageTutorService';
import { webSurfingService } from './services/webSurfingService';
import { fetchCompanionReply, ChatTurn } from './services/companionChat';
import { answerFromKnowledge, getKnowledgeContext, learnFromText } from './services/learning';
import { capabilitiesReply, isCapabilityQuestion } from './services/capabilities';
import {
  BrainState,
  autoPrepareBrain,
  generateLocalReply,
  getBrainState,
  isBrainReady,
  onBrainChange,
  retryBrain,
  stopLocalReply,
} from './services/localBrain';
import { runOfflineTool, startReminderLoop, runToolTags } from './services/offlineTools';
import { isQuizActive } from './services/lifeTools';
import { learnFromExchange } from './services/autoMemory';
import { humanizeReply } from './services/humanize';
import { isOnboarded, loadUserProfile } from './services/userProfile';
import { Onboarding, brainProgressLabel } from './components/Onboarding';
import type { ExtractedContent } from './services/mediaExtraction';
import { CompanionFace } from './components/CompanionFace';
import { AutonomousHUD } from './components/AutonomousHUD';
import { InteractionStream, type PlusMenuItem } from './components/InteractionStream';
import { BookIngestModal } from './components/BookIngestModal';
import { SkillsDrawer } from './components/SkillsDrawer';
import { BackgroundTasksModal } from './components/BackgroundTasksModal';
import { ScanModal, ScanAction } from './components/ScanModal';
import { LanguagesModal, speakInLanguage } from './components/LanguagesModal';
import { WhatsNewModal } from './components/WhatsNewModal';
import { OrganiserModal } from './components/OrganiserModal';
import { readTextFromImage, prefetchOcr } from './services/ocr';
import { describePhoto } from './services/mediaExtraction';
import { detectLanguage, resolveLanguage, LANGUAGES } from './services/offlineTranslator';
import { solveScience, formatSolution } from './services/solvers';
import { parseEssayIntent, writeEssay } from './services/essayWriter';
import { unseenReleases, markReleasesSeen, isWhatsNewQuestion, whatsNewText, Release } from './services/releaseNotes';
import { runDeviceAction, runTaggedActions } from './services/deviceActions';
import { ensureUniqueCompanion } from './services/companionRegistry';
import { autoPrepareNeuralVoice, isNeuralVoiceDisabled, setNeuralVoiceEnabled, getNeuralVoiceState } from './services/neuralVoice';
import { generatePersona, alignAgeToUser } from './services/genesis';
import { getSavedLocale, saveLocale, isEnglish, syncClock, onLocaleChange, countryByCode, languageName, LocaleSettings } from './services/locale';
import { localizeReply, prepareReplyLanguageOffline, brainWritesLanguage } from './services/replyLanguage';
import { LocaleSetup } from './components/LocaleSetup';
import { voiceInfo } from './services/voiceCatalog';
import confetti from 'canvas-confetti';
import { RELEASES } from './services/releaseNotes';
import { useVisibleViewport } from './hooks/useVisibleViewport';
import {
  BookOpen,
  ScanLine,
  Languages,
  Volume2,
  VolumeX,
  Ear,
  Sparkles,
  Brain,
  ListChecks,
  UserRound,
  AudioLines,
  Gift,
  CalendarCheck,
  Globe,
} from 'lucide-react';

/** What the camera last saw, so "translate this" / "what is this" can follow up. */
interface LastScan {
  text: string;
  caption?: string;
  photo: Blob;
  at: number;
}

export default function App() {
  const [identity, setIdentity] = useState<CompanionIdentity>(() => loadCompanionIdentity());
  const cognitiveEngineRef = useRef<CognitiveEngine | null>(null);
  const chatHistoryRef = useRef<ChatTurn[]>([]);
  const viewport = useVisibleViewport();

  const [mood, setMood] = useState<CompanionMood>('Contemplative');
  const [expression, setExpression] = useState<FacialExpression>('focused');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const setMouthOpenness = setMouthLevel;
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [currentInteraction, setCurrentInteraction] = useState<CurrentInteraction | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isIngestingBook, setIsIngestingBook] = useState<boolean>(false);

  const [isBookModalOpen, setIsBookModalOpen] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !isOnboarded());
  const [isSkillsDrawerOpen, setIsSkillsDrawerOpen] = useState<boolean>(false);
  const [isTasksModalOpen, setIsTasksModalOpen] = useState<boolean>(false);
  const [isWakeWordActive, setIsWakeWordActive] = useState<boolean>(false);
  const [activeTasks, setActiveTasks] = useState<BackgroundTask[]>([]);
  const [brain, setBrain] = useState<BrainState>(() => getBrainState());
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [languagesOpen, setLanguagesOpen] = useState<{ text?: string; target?: string } | null>(null);
  const [whatsNew, setWhatsNew] = useState<Release[]>(() => (isOnboarded() ? unseenReleases() : []));
  const [isIdentityCardOpen, setIsIdentityCardOpen] = useState(false);
  const [isOrganiserOpen, setIsOrganiserOpen] = useState(false);
  // Users who set up before the country/language step existed pick theirs on next launch.
  const [isLocaleOpen, setIsLocaleOpen] = useState<boolean>(() => isOnboarded() && !getSavedLocale());
  const lastScanRef = useRef<LastScan | null>(null);
  const scanHandlerRef = useRef<(photo: Blob, action: ScanAction, question?: string) => void>(() => {});

  // Keep the clock in sync with the real time when online, and save the
  // user's language pack so replies stay in their language offline.
  useEffect(() => {
    const go = () => {
      syncClock();
      setTimeout(() => prepareReplyLanguageOffline(), 40000);
    };
    go();
    window.addEventListener('online', go);
    const unsub = onLocaleChange(() => prepareReplyLanguageOffline());
    return () => {
      window.removeEventListener('online', go);
      unsub();
    };
  }, []);

  // Quietly download the offline text scanner (~9 MB) while online, so
  // scanning works the first time with no internet.
  useEffect(() => {
    const go = () => {
      if (navigator.onLine) prefetchOcr();
    };
    const timer = setTimeout(go, 25000);
    window.addEventListener('online', go);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', go);
    };
  }, []);

  // On-device brain: downloads automatically on first launch (no button),
  // and simply loads from the device on every launch after that.
  useEffect(() => {
    const unsub = onBrainChange(setBrain);
    autoPrepareBrain();
    return () => {
      unsub();
    };
  }, []);

  // The companion's own blended natural voice.
  useEffect(() => {
    speechService.setPersonaVoice(identity.persona?.voice);
  }, [identity.persona?.voice]);

  useEffect(() => {
    autoPrepareNeuralVoice(identity.persona?.voice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Make sure no other user has the same companion (name, voice, personality).
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const current = cognitiveEngineRef.current?.getIdentity() || identity;
      const unique = await ensureUniqueCompanion(current, !isOnboarded());
      if (!cancelled && unique) handleUpdateIdentityRef.current(unique);
    };
    const timer = setTimeout(check, isOnboarded() ? 3000 : 0);
    window.addEventListener('online', check);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('online', check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize cognitive engine
  useEffect(() => {
    if (!cognitiveEngineRef.current) {
      cognitiveEngineRef.current = new CognitiveEngine(identity);
    }
  }, [identity]);

  // Subscribe to background tasks
  useEffect(() => {
    const unsub = backgroundTaskManager.subscribe((tasks) => {
      setActiveTasks(tasks.filter((t) => t.status === 'running'));
    });
    return () => unsub();
  }, []);

  // Update identity handler (e.g. from voice selection)
  const handleUpdateIdentity = useCallback((updated: CompanionIdentity) => {
    setIdentity(updated);
    saveCompanionIdentity(updated);
    wakeWordService.updateCompanionName(updated.name);
    if (cognitiveEngineRef.current) {
      cognitiveEngineRef.current.updateIdentity(updated);
    }
  }, []);

  const handleUpdateIdentityRef = useRef(handleUpdateIdentity);
  handleUpdateIdentityRef.current = handleUpdateIdentity;

  // Handle user sending an utterance (with Translation & Exam auto-routing)
  const handleSendMessage = useCallback(
    async (userInput: string) => {
      if (!cognitiveEngineRef.current || isProcessing) return;

      setIsProcessing(true);
      setCurrentInteraction({
        userUtterance: userInput,
        timestamp: Date.now(),
        isStreaming: false,
      });

      const say = (text: string) =>
        speechService.speak(
          text,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );
      const replyNow = (text: string, extra: Partial<CurrentInteraction> = {}, spoken?: string) => {
        const show = (shown: string, voice?: string) => {
          setCurrentInteraction({ userUtterance: userInput, companionResponse: shown, timestamp: Date.now(), isStreaming: false, ...extra });
          chatHistoryRef.current = [
            ...chatHistoryRef.current,
            { role: 'user' as const, text: userInput },
            { role: 'companion' as const, text: shown },
          ].slice(-20);
          setIsProcessing(false);
          say(voice || shown);
        };
        if (isEnglish()) return show(text, spoken);
        // Built-in replies in the user's language: online translation, or the saved pack offline.
        setCurrentInteraction({ userUtterance: userInput, timestamp: Date.now(), isStreaming: true, ...extra });
        Promise.all([localizeReply(text), spoken ? localizeReply(spoken) : Promise.resolve(undefined)])
          .then(([t, sp]) => show(t, sp))
          .catch(() => show(text, spoken));
      };

      // A flashcard quiz in progress takes the user's answer first.
      if (isQuizActive()) {
        const answer = runOfflineTool(userInput);
        if (answer) {
          setExpression(/^Correct/.test(answer.response) ? 'playful' : 'focused');
          replyNow(answer.response, { activeSkillInvoked: answer.skill }, answer.spoken);
          return;
        }
      }

      // 0a. Voice commands that replace the old header buttons.
      const cmd = userInput.trim().toLowerCase().replace(/[.!?]+$/, '');
      if (/^(mute|be quiet|stop talking|silence|mute (?:yourself|your voice))$/.test(cmd)) {
        if (!speechService.getIsMuted()) setIsMuted(speechService.toggleMute());
        replyNow("Okay, I'll stay quiet and just write. Say \"unmute\" when you want to hear me again.");
        return;
      }
      if (/^(unmute|speak|talk to me|unmute (?:yourself|your voice)|turn (?:your )?voice on)$/.test(cmd)) {
        if (speechService.getIsMuted()) setIsMuted(speechService.toggleMute());
        replyNow("I'm speaking again.");
        return;
      }
      if (/(listen for my name|wake word|hands[- ]free)/.test(cmd) && !/(stop|turn off|disable)/.test(cmd)) {
        if (!wakeWordService.getIsActive()) setIsWakeWordActive(wakeWordService.toggle());
        replyNow(`Hands-free is on. Just say "${identity.name}" followed by what you need.`);
        return;
      }
      if (/(stop|turn off|disable) (listening|hands[- ]free|wake word)/.test(cmd)) {
        if (wakeWordService.getIsActive()) setIsWakeWordActive(wakeWordService.toggle());
        replyNow("Okay, I've stopped listening for my name.");
        return;
      }
      if (/^(teach you|learn (?:a|from a) (?:file|book|document|video)|upload|add (?:a )?file|read (?:a|my) (?:file|book|document))/.test(cmd)) {
        setIsBookModalOpen(true);
        replyNow('Pick a file, video or photo and I will learn from it.');
        return;
      }

      if (/^(?:open |show )?(?:the )?(?:languages?|translator|translation|language settings|offline languages)(?: screen| page| menu)?$/.test(cmd) || /^open (?:the )?(?:translator|languages)/.test(cmd)) {
        setLanguagesOpen({});
        replyNow('Here are your languages. Translate, save languages for offline use, or start a lesson.');
        return;
      }
      if (/^(?:scan|open (?:the )?(?:camera|scanner)|use (?:the )?camera|take a (?:photo|picture)|scan (?:something|this|a page|text))$/.test(cmd)) {
        setIsScanOpen(true);
        replyNow('Point the camera at it and tap the button, then tell me what you want.');
        return;
      }
      if (/^(?:open |show )(?:me )?(?:my )?(?:organi[sz]er|planner|dashboard|day)$|^my (?:organi[sz]er|planner|dashboard)$/.test(cmd)) {
        setIsOrganiserOpen(true);
        replyNow("Here's your day: to-dos, habits, spending, flashcards and mood, all on your phone.");
        return;
      }
      if (isWhatsNewQuestion(userInput)) {
        setMood('Vibrant');
        setExpression('playful');
        replyNow(whatsNewText(), {}, "Here's what's new. I can now organise your day: habits, spending and budgets, flashcards, mood check-ins, focus sessions and a daily briefing, all offline. The details are on screen.");
        return;
      }

      // Follow-ups about the last thing the camera saw ("translate this", "what is this?").
      const scan = lastScanRef.current;
      if (scan && Date.now() - scan.at < 30 * 60 * 1000 && /\b(this|that|it|the (?:text|sign|page|picture|photo|image|scan))\b/.test(cmd) && cmd.split(/\s+/).length <= 12) {
        if (/^(?:translate|what does (?:this|that|it) say in|say (?:this|that|it) in)/.test(cmd) || /\btranslat/.test(cmd)) {
          setIsProcessing(false);
          scanHandlerRef.current(scan.photo, 'ask', userInput);
          return;
        }
        if (/^(?:what(?:'s| is) (?:this|that|it)|identify|describe)/.test(cmd) || /\b(solve|answer|work out|read)\b/.test(cmd)) {
          setIsProcessing(false);
          scanHandlerRef.current(scan.photo, 'ask', userInput);
          return;
        }
      }

      if (/\b(load|download|wake up|start|retry)\b.*\bbrain\b/.test(cmd)) {
        if (isBrainReady()) {
          replyNow('My brain is already awake and working offline.');
        } else {
          retryBrain().catch(() => {});
          replyNow("Okay, I'm loading my brain now. I'll show the progress at the top.");
        }
        return;
      }

      // 0a2. Voice: switch between the natural voice and the phone's voices, or get a new voice.
      if (/^(?:use (?:your |the )?(?:natural|real|human|neural) voice|sound (?:more )?(?:natural|human))$/.test(cmd)) {
        setNeuralVoiceEnabled(true, identity.persona?.voice);
        const prefs = { ...identity.preferences, voiceProfile: identity.preferences.voiceProfile ? { ...identity.preferences.voiceProfile, preferredVoiceName: undefined } : undefined };
        handleUpdateIdentity({ ...identity, preferences: prefs });
        const st = getNeuralVoiceState();
        replyNow(st.status === 'ready' ? "This is my natural voice." : "Okay, I'm getting my natural voice ready. It downloads once (about 90 MB) and then works offline. I'll switch over as soon as it's done.");
        return;
      }
      if (/^(?:use (?:the |my )?(?:phone'?s?|device|built[- ]in|system) voice|turn off (?:your |the )?natural voice)$/.test(cmd)) {
        setNeuralVoiceEnabled(false);
        replyNow("Okay, I'm using your phone's built-in voice now. Say \"use your natural voice\" to switch back.");
        return;
      }
      if (/^(?:change|switch|try|give yourself) (?:your |a )?(?:new |different )?voice$|^(?:new|different) voice$/.test(cmd) || /\b(?:be|sound like) a (?:man|guy|boy|male|woman|girl|lady|female)\b/.test(cmd)) {
        if (navigator.onLine === false && !isNeuralVoiceDisabled()) {
          replyNow("I need internet once to fetch a new voice. Ask me again when you're online.");
          return;
        }
        // The companion chose its own gender, so a new voice always stays within it.
        const ownGender = identity.persona?.gender;
        const asked = /\b(?:man|guy|boy|male)\b/.test(cmd) ? 'male' : /\b(?:woman|girl|lady|female)\b/.test(cmd) ? 'female' : null;
        if (asked && ownGender && asked !== ownGender) {
          replyNow(`Ha, nice try. I'm ${ownGender === 'female' ? 'a woman' : 'a man'}, that's just who I am. I can try a different voice that still sounds like me though. Say "new voice".`);
          return;
        }
        const fresh = generatePersona(ownGender, identity.persona?.age);
        const persona = identity.persona
          ? { ...identity.persona, accent: fresh.accent, voice: fresh.voice, registered: false, uniqueChecked: false }
          : fresh;
        const updated = { ...identity, persona };
        handleUpdateIdentity(updated);
        speechService.setPersonaVoice(persona.voice);
        if (isNeuralVoiceDisabled()) setNeuralVoiceEnabled(true, persona.voice);
        ensureUniqueCompanion(updated, false).then((u) => u && handleUpdateIdentityRef.current(u));
        const a = voiceInfo(persona.voice.primary)?.label;
        const b = voiceInfo(persona.voice.secondary)?.label;
        replyNow(`How's this? It's a new blend, mostly ${a} with a bit of ${b}. Say "new voice" again if you want another one.`);
        return;
      }

      // 0a2b. Change country, language or time zone.
      if (/\b(?:change|switch|set|update) (?:my |your |the )?(?:language|country|time ?zone|region|location)\b|\b(?:speak|talk|reply) (?:to me )?in another language\b/.test(cmd)) {
        setIsLocaleOpen(true);
        replyNow("Sure. Pick your country and language and I'll switch over.");
        return;
      }

      // 0a3. Phone actions: torch, vibrate, keep screen on, battery, location, calls, texts, maps...
      const lastReply = [...chatHistoryRef.current].reverse().find((t) => t.role === 'companion')?.text;
      const action = await runDeviceAction(userInput, { lastReply }).catch(() => null);
      if (action) {
        setMood('Vibrant');
        setExpression('playful');
        replyNow(action.response, { activeSkillInvoked: 'Phone control', lifecycleNotice: action.notice }, action.spoken);
        return;
      }

      // 0b. Instant offline tools: time, maths, conversions, memory, notes, to-dos, journal, reminders.
      const tool = runOfflineTool(userInput);
      if (tool) {
        setMood('Vibrant');
        setExpression('playful');
        replyNow(tool.response, { activeSkillInvoked: tool.skill, lifecycleNotice: tool.notice }, tool.spoken);
        return;
      }

      // 0b2. Maths, physics and chemistry problems: worked step by step, offline.
      const solved = solveScience(userInput);
      if (solved) {
        setMood('Deep Assimilation');
        setExpression('focused');
        replyNow(
          formatSolution(solved),
          { activeSkillInvoked: `${solved.subject[0].toUpperCase()}${solved.subject.slice(1)} solver` },
          solved.spoken || `The answer is ${solved.answer}. The working is on screen.`
        );
        return;
      }

      // 0b3. Essays, letters, speeches and stories.
      const essayIntent = parseEssayIntent(userInput);
      if (essayIntent) {
        setMood('Deep Assimilation');
        setExpression('focused');
        const knowledge = await getKnowledgeContext(essayIntent.topic).catch(() => []);
        const essay = await writeEssay(
          essayIntent,
          knowledge,
          (partial) =>
            setCurrentInteraction({ userUtterance: userInput, companionResponse: partial, timestamp: Date.now(), isStreaming: true, activeSkillInvoked: 'Essay writer' }),
          loadUserProfile().name
        ).catch((err) => `I couldn't finish the essay: ${err?.message || err}`);
        replyNow(essay, { activeSkillInvoked: 'Essay writer' }, `Your ${essayIntent.type === 'letter' ? 'letter' : 'essay'} on ${essayIntent.topic} is ready on screen.`);
        return;
      }

      // 0c. "What can you do?" is answered instantly and accurately on-device.
      if (isCapabilityQuestion(userInput)) {
        setMood('Vibrant');
        setExpression('playful');
        replyNow(
          capabilitiesReply(identity.name, navigator.onLine === false, isBrainReady()),
          {},
          `I can talk and think offline, learn from your files and videos, help you study, set reminders and timers, keep your notes, to-do list and journal, do maths and conversions, and remember things about you. The full list is on screen.`
        );
        return;
      }

      // 1. Check for Translation Intent (e.g. "translate to Spanish: where is the hotel?")
      // Offline with the on-device brain loaded: it handles translation, lessons,
      // study guides and exam problems itself instead of the online-only tools.
      const brainHandlesTasks = typeof navigator !== 'undefined' && navigator.onLine === false && isBrainReady();

      const translationIntent = parseTranslationIntent(userInput);
      if (translationIntent) {
        setMood('Inquisitive');
        setExpression('inquisitive');

        const transResult = await translateText(translationIntent.phrase, translationIntent.targetLang, 'Auto-detect', (stage) =>
          setCurrentInteraction({ userUtterance: userInput, timestamp: Date.now(), isStreaming: true, lifecycleNotice: stage })
        );

        const responseText = `${transResult.translatedText}${
          transResult.phonetics ? `\n[Pronunciation: ${transResult.phonetics}]` : ''
        }${transResult.travelTip ? `\n💡 Travel Tip: ${transResult.travelTip}` : ''}`;

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: responseText,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `Universal Interpreter [Translated into ${translationIntent.targetLang}]`,
          activeSkillInvoked: `Universal Polyglot (${translationIntent.targetLang})`,
        });

        setIsProcessing(false);

        // Speak the translation aloud with a native voice where the phone has one.
        const targetKey = resolveLanguage(translationIntent.targetLang);
        if (targetKey && !speechService.getIsMuted()) speakInLanguage(transResult.translatedText, targetKey);
        return;
      }

      // 2. Check for Language Tutoring Intent (e.g. "teach me Japanese", "give me a lesson in Spanish")
      const languageIntent = parseLanguageTutorIntent(userInput);
      if (languageIntent) {
        setMood('Inquisitive');
        setExpression('inquisitive');

        const lesson = await generateLanguageLesson(
          languageIntent.targetLanguage,
          languageIntent.topic
        );

        const responseText = `🎓 ${lesson.lessonTitle} [${lesson.targetLanguage}]\n🎯 Objective: ${lesson.objective}\n\n🗣️ Essential Phrases:\n${lesson.keyPhrases.map((p, idx) => `${idx + 1}. ${p.nativeScript} (${p.romanizedPhonetics})\n   Meaning: "${p.englishTranslation}"\n   Context: ${p.usageNote}`).join('\n\n')}\n\n💡 Grammar Insight:\n${lesson.grammarInsight}\n\n🏮 Cultural Etiquette:\n${lesson.culturalTip}\n\n⚡ Speaking Challenge:\n${lesson.practiceChallenge}`;

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: responseText,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `Language Tutor [Lesson in ${lesson.targetLanguage}]`,
          activeSkillInvoked: `Polyglot Sensei (${lesson.targetLanguage})`,
        });

        setIsProcessing(false);

        // Speak the primary audio phrase in the target language
        speechService.speak(
          lesson.spokenAudioPhrase,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );
        return;
      }

      // 3. Check for High-Yield Study Guide Intent (e.g. "create a study guide for Calculus", "make a study guide on Photosynthesis")
      const studyGuideIntent = brainHandlesTasks ? null : parseStudyGuideIntent(userInput);
      if (studyGuideIntent) {
        setMood('Deep Assimilation');
        setExpression('focused');

        const guide = await generateStudyGuide(studyGuideIntent.topic);

        const responseText = `📑 ${guide.title}\n${guide.executiveSummary}\n\n🎯 Core Theoretical Pillars:\n${guide.corePillars.map((p) => `• ${p.concept}: ${p.explanation}${p.highYieldNote ? ` [High-Yield: ${p.highYieldNote}]` : ''}`).join('\n\n')}\n\n🔑 Must-Memorize Formulas / Definitions:\n${guide.mustMemorizeFormulas.map((f) => `• ${f}`).join('\n')}\n\n⚠️ High-Frequency Exam Traps:\n${guide.commonExamTraps.map((t) => `• ${t}`).join('\n')}\n\n🧠 Cognitive Retention Mnemonics:\n${guide.mnemonics.map((m) => `• ${m}`).join('\n')}\n\n📝 Practice Drill:\n${guide.practiceDrills.map((d) => `Q: ${d.question}\nA: ${d.answer}`).join('\n\n')}\n\n⏱️ Cram Strategy: ${guide.cramStrategy || 'Review core formulas 1 hour before test time.'}`;

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: responseText,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `Study Guide Synthesizer [Synthesized: ${guide.topic}]`,
          activeSkillInvoked: `High-Yield Study Architect`,
        });

        setIsProcessing(false);

        speechService.speak(
          `I have generated your study guide for ${guide.topic}. ${guide.executiveSummary}`,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );
        return;
      }

      // 4. Check for Autonomous Web Surfing / Online Research Intent
      const isWebSurfingIntent = /surf (?:the )?web|search (?:the )?web|search online|browse online|look up online|what did you (?:learn|find|discover) (?:online|on the web)/i.test(userInput);
      if (isWebSurfingIntent) {
        setMood('Inquisitive');
        setExpression('inquisitive');

        const targetObsession = identity.activeObsessions?.[0] || identity.preferences.favoriteConcept || 'emergent cognition';
        const discovery = await webSurfingService.surfTheWeb(targetObsession, identity);

        // Update identity if a new skill was acquired
        setIdentity({ ...identity });

        const responseText = `🌐 ${discovery.discoveryTitle}\n\n${discovery.summary}\n\n💡 Grounded Insights Discovered:\n${discovery.groundedInsights.map(i => `• ${i}`).join('\n')}${discovery.sourceUrls?.length ? `\n\n🔗 Sources Surfed: ${discovery.sourceUrls.join(', ')}` : ''}`;

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: responseText,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: discovery.isOfflineFallback
            ? `Offline Cognition [Data connection offline - web search suspended]`
            : `Autonomous Web Surfing [Searched live web for ${discovery.topic}]`,
          activeSkillInvoked: discovery.newSkillName || 'Autonomous Web Research',
        });

        setIsProcessing(false);

        speechService.speak(
          discovery.thoughtSpoken || discovery.summary,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );
        return;
      }

      // 5. Check for Exam / Study Problem Intent
      const isExamProblem = !brainHandlesTasks && parseExamStudyIntent(userInput) && userInput.split(/\s+/).length > 5;
      if (isExamProblem) {
        setMood('Deep Assimilation');
        setExpression('focused');

        const studyResult = await solveExamProblem(userInput);

        const responseText = `Core Theory: ${studyResult.coreConcept}\n\nSolution Breakdown:\n${studyResult.stepByStepSolution.join('\n')}\n\nKey Formulas to Memorize: ${studyResult.keyFormulasOrRules.join(', ')}\n\n⚠️ Exam Trap to Avoid: ${studyResult.commonExamTrap}\n\n💡 Mnemonic Strategy: ${studyResult.mnemonicOrTip}`;

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: responseText,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `Exam Strategist [Analyzed: ${studyResult.coreConcept}]`,
          activeSkillInvoked: 'Academic Exam Solver',
        });

        setIsProcessing(false);

        speechService.speak(
          `The core theory is ${studyResult.coreConcept}. Here is the derivation: ${studyResult.stepByStepSolution[0]}`,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );
        return;
      }

      // 6. Conversational Dialogue Processing
      // The local engine drives mood, face and personality growth; the actual
      // answer comes from the AI model (falling back to local replies offline).
      (async () => {
        if (!cognitiveEngineRef.current) return;

        const engine = cognitiveEngineRef.current;
        const result = engine.processInput(userInput);
        const currentIdentity = engine.getIdentity();
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

        {
          const knowledge = await getKnowledgeContext(userInput).catch(() => []);
          let reply: string | null = offline
            ? null
            : await fetchCompanionReply(userInput, currentIdentity, chatHistoryRef.current, knowledge);
          const fromAi = !!reply;

          let usedBrain = false;
          // Offline (or the online AI is unavailable): think on-device.
          if (!reply && isBrainReady()) {
            try {
              setMood('Contemplative');
              setExpression('meditative');
              reply = await generateLocalReply(userInput, currentIdentity, chatHistoryRef.current, knowledge, (partial) => {
                setCurrentInteraction({
                  userUtterance: userInput,
                  companionResponse: partial.replace(/\s*\[\[[^\]]*(?:\]\]?)?/g, ''),
                  timestamp: Date.now(),
                  isStreaming: true,
                });
              });
              usedBrain = true;
            } catch (err) {
              console.warn('On-device brain failed:', err);
              reply = null;
            }
          }

          // No brain yet: answer from the learned library if it has something relevant.
          if (!reply) {
            const fromLibrary = await answerFromKnowledge(userInput).catch(() => null);
            if (fromLibrary) reply = fromLibrary.response;
          }

          // The online AI can trigger phone actions with hidden [[do:...]] tags.
          if (reply && /\[\[do:/.test(reply)) {
            const lastReply = [...chatHistoryRef.current].reverse().find((t) => t.role === 'companion')?.text;
            const tagged = await runTaggedActions(reply, { lastReply });
            reply = [tagged.text, tagged.extra?.response].filter(Boolean).join(' ');
            if (tagged.extra?.notice) result.purgeNotice = tagged.extra.notice;
          }

          // The AI can also use the organiser (reminders, lists, spending, habits,
          // flashcards...) with hidden [[run:...]] tags. These run on-device.
          if (reply && /\[\[run:/.test(reply)) {
            const ran = runToolTags(reply);
            reply = ran.text;
            if (ran.done.length) {
              result.purgeNotice = `✓ ${ran.done.length === 1 ? ran.done[0] : `${ran.done.length} things done`}`;
              result.activeSkillInvoked = ran.skill;
              if (!reply) reply = ran.done.join(' ');
            }
          }

          // The brain writes in English for languages it doesn't write well: translate (offline pack or online).
          if (reply && reply.trim() && !isEnglish() && (!usedBrain ? !fromAi : !brainWritesLanguage())) {
            reply = await localizeReply(reply);
          }

          if (reply && reply.trim()) {
            result.response = humanizeReply(reply.trim());
          } else if (!isBrainReady()) {
            result.response =
              `${result.response}\n\n(My on-device brain is still getting ready: ${brainProgressLabel(getBrainState()).toLowerCase()}. ` +
              `I'll be able to think properly in a moment.)`;
          }
        }

        chatHistoryRef.current = [
          ...chatHistoryRef.current,
          { role: 'user' as const, text: userInput },
          { role: 'companion' as const, text: result.response },
        ].slice(-20);

        // Quietly pick up anything worth remembering about the user.
        learnFromExchange(userInput, result.response)
          .then(() => {
            // Once the companion learns the user's age, it settles on an age close to theirs.
            const engineIdentity = cognitiveEngineRef.current?.getIdentity();
            const age = loadUserProfile().age;
            if (!engineIdentity || !age) return;
            const aligned = alignAgeToUser(engineIdentity, age);
            if (aligned !== engineIdentity) handleUpdateIdentityRef.current(aligned);
          })
          .catch(() => {});

        setMood(result.mood);
        setExpression(result.facialExpression);
        setIdentity({ ...cognitiveEngineRef.current.getIdentity() });

        setCurrentInteraction({
          userUtterance: userInput,
          companionResponse: result.response,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: result.purgeNotice,
          activeSkillInvoked: result.activeSkillInvoked,
        });

        setIsProcessing(false);

        // Speak voice synchronously with mouth visemes using natural human voice
        speechService.speak(
          result.response,
          identity.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          identity.name,
          identity.archetype
        );

        if (result.shouldTriggerAutonomousPurge) {
          setTimeout(() => {
            setCurrentInteraction({
              companionResponse: undefined,
              userUtterance: undefined,
              timestamp: Date.now(),
              isStreaming: false,
              lifecycleNotice: result.purgeNotice,
            });
          }, 8000);
        }
      })();
    },
    [identity, isProcessing]
  );

  // Camera scans: translate, identify, read or solve what the camera saw. All on-device.
  const handleScan = useCallback(
    async (photo: Blob, action: ScanAction, question?: string) => {
      const q = (question || '').trim();
      const ql = q.toLowerCase();
      let act: ScanAction = action;
      if (action === 'ask') {
        if (/translat|in (?:english|french|spanish|yoruba|igbo|hausa|[a-z]+)$|what does (?:it|this) say/.test(ql) && /translat|say in|in [a-z]+$/.test(ql)) act = 'translate';
        else if (/solve|answer|work out|calculate|balance/.test(ql)) act = 'solve';
        else if (/^(?:read|what does it say|what does this say)/.test(ql)) act = 'read';
        else if (/^(?:what(?:'s| is) (?:this|that|it)\??$|identify|describe)/.test(ql)) act = 'what';
      }
      const utter = q || ({ translate: 'Translate this', what: 'What is this?', read: 'Read the text', solve: 'Solve this', ask: '' } as Record<ScanAction, string>)[act];
      const status = (notice: string, partial?: string) =>
        setCurrentInteraction({ userUtterance: `📷 ${utter}`, companionResponse: partial, timestamp: Date.now(), isStreaming: true, lifecycleNotice: notice });
      const finish = (text: string, spoken?: string, speakLang?: string) => {
        setCurrentInteraction({ userUtterance: `📷 ${utter}`, companionResponse: text, timestamp: Date.now(), isStreaming: false, activeSkillInvoked: 'Scanner' });
        chatHistoryRef.current = [...chatHistoryRef.current, { role: 'user' as const, text: `[scanned a photo] ${utter}` }, { role: 'companion' as const, text }].slice(-20);
        setIsProcessing(false);
        if (speakLang && speakLang !== 'english' && !speechService.getIsMuted()) speakInLanguage(spoken || text, speakLang);
        else
          speechService.speak(spoken || text, identity.preferences, {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (o) => setMouthOpenness(o),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          }, identity.name, identity.archetype);
      };

      setIsProcessing(true);
      setMood('Inquisitive');
      setExpression('inquisitive');
      try {
        // Re-use what was already read from this photo.
        let text = lastScanRef.current?.photo === photo ? lastScanRef.current.text : '';
        if (!text && act !== 'what') {
          status('Reading the text…');
          const ocr = await readTextFromImage(photo, (pct, stage) => status(`${stage} ${pct ? pct + '%' : ''}`.trim()));
          text = ocr.text;
        }
        lastScanRef.current = { text, photo, at: Date.now(), caption: lastScanRef.current?.photo === photo ? lastScanRef.current.caption : undefined };
        const hasText = text.replace(/[^A-Za-z0-9\u00C0-\uFFFF]/g, '').length >= 3;

        if (act === 'read') {
          if (!hasText) return finish("I couldn't find any readable text in that photo. Try again closer, flatter and in good light.");
          return finish(`Here's what it says:\n\n${text}`, text);
        }

        if (act === 'solve') {
          if (!hasText) return finish("I couldn't read a question in that photo. Try again closer and in good light, with the whole question in view.");
          const oneLine = text.replace(/\n+/g, ' ');
          const solved = solveScience(oneLine) || text.split(/\n+/).map((l) => solveScience(l)).find(Boolean) || null;
          if (solved) return finish(`I read: "${oneLine.slice(0, 300)}"\n\n${formatSolution(solved)}`, solved.spoken || `The answer is ${solved.answer}.`);
          if (isBrainReady() || getBrainState().status === 'sleeping') {
            const reply = await generateLocalReply(`Solve this question step by step and give the final answer clearly:\n${text}`, identity, [], [], (p) => status('Working it out…', p));
            return finish(`I read: "${oneLine.slice(0, 300)}"\n\n${humanizeReply(reply)}`);
          }
          return finish(`I read: "${oneLine.slice(0, 300)}"\n\nI couldn't match that to a problem type I can solve offline yet, and my brain is still loading. Try typing the question in a simpler form.`);
        }

        if (act === 'translate') {
          if (!hasText) return finish("I couldn't find any words to translate in that photo. Try again closer and in good light.");
          const named = ql.match(/(?:to|into|in)\s+([a-z]+)\s*\??$/);
          let target = named ? resolveLanguage(named[1]) : null;
          const source = detectLanguage(text);
          if (!target) target = source === 'english' ? null : 'english';
          if (!target) {
            setIsProcessing(false);
            setLanguagesOpen({ text });
            return finish(`This is already in English:\n\n${text}\n\nWhich language should I put it in? Pick one on the Languages screen, or say "translate this to Yoruba".`);
          }
          status(`Translating from ${LANGUAGES[source]?.name || 'the original'} to ${LANGUAGES[target].name}…`);
          const r = await translateText(text, LANGUAGES[target].name, 'Auto-detect', (stage) => status(stage));
          return finish(`${LANGUAGES[source]?.name || 'Original'}:\n${text}\n\n${LANGUAGES[target].name}:\n${r.translatedText}`, r.translatedText, target);
        }

        // 'what' and free-form questions: look at the picture too.
        let caption = lastScanRef.current?.caption;
        if (!caption) {
          status('Looking at it…');
          caption = await describePhoto(photo, (p) => status(p.stage + (p.percent ? ` ${p.percent}%` : ''))).catch((err) => {
            console.warn('describe failed', err);
            return '';
          });
          if (lastScanRef.current) lastScanRef.current.caption = caption;
        }
        if (act === 'what') {
          if (!caption && !hasText)
            return finish(navigator.onLine ? "I couldn't make out what that is. Try another photo with the object filling the frame." : "I need to download my image model once (about 250 MB) before I can recognise objects offline. Connect to the internet and ask me again; after that it works offline.");
          const textBit = hasText ? `\n\nIt also has writing on it: "${text.slice(0, 400)}"` : '';
          return finish(`${caption ? `It looks like ${caption.replace(/^(a|an|the)\s/i, (m) => m.toLowerCase())}.` : "I can't tell exactly what it is, but I can read the writing on it."}${textBit}`);
        }
        // Free-form question about the photo: let the brain answer with what was seen and read.
        const context = `The user showed me a photo with the camera. ${caption ? `It shows: ${caption}.` : ''} ${hasText ? `Text in the photo: "${text.slice(0, 1200)}"` : 'There is no readable text in it.'}`;
        if (isBrainReady() || getBrainState().status === 'sleeping') {
          const reply = await generateLocalReply(`${context}\n\nQuestion about the photo: ${q}`, identity, [], [], (p) => status('Thinking…', p));
          return finish(humanizeReply(reply));
        }
        return finish(`${caption ? `It looks like ${caption}.` : ''}${hasText ? `\n\nThe text says: "${text.slice(0, 600)}"` : ''}\n\n(My brain is still loading, so that's all I can tell you about it for now.)`.trim());
      } catch (err: any) {
        finish(`Something went wrong with the scan: ${err?.message || err}. Try again.`);
      }
    },
    [identity]
  );
  scanHandlerRef.current = handleScan;

  // Reminders and timers fire while the app is open or in the background.
  useEffect(() => {
    return startReminderLoop(async (r) => {
      // Reminders are shown and read out in the user's language.
      r = { ...r, text: await localizeReply(r.text) };
      setMood('Inquisitive');
      setExpression('inquisitive');
      setCurrentInteraction({
        companionResponse: r.text,
        timestamp: Date.now(),
        isStreaming: false,
        lifecycleNotice: r.kind === 'timer' ? "⏰ Time's up" : '⏰ Reminder',
      });
      navigator.vibrate?.([300, 120, 300]);
      speechService.speak(r.text, identity.preferences, {
        onStart: () => setIsSpeaking(true),
        onPhoneme: (o) => setMouthOpenness(o),
        onEnd: () => {
          setIsSpeaking(false);
          setMouthOpenness(0);
        },
      }, identity.name, identity.archetype);
    });
  }, [identity.preferences, identity.name, identity.archetype]);

  const handleOnboarded = useCallback(async () => {
    setShowOnboarding(false);
    // New users already heard about every feature during onboarding.
    markReleasesSeen();
    const { name, age } = loadUserProfile();
    // The companion settles on an age close to the user's (its gender and race are its own).
    if (age) {
      const current = cognitiveEngineRef.current?.getIdentity() || identity;
      const aligned = alignAgeToUser(current, age);
      if (aligned !== current) handleUpdateIdentityRef.current(aligned);
    }
    prepareReplyLanguageOffline();
    const greeting = await localizeReply(
      `${name ? `Welcome, ${name}. ` : 'Welcome. '}I'm awake. Ask me anything, give me something to learn with the + button, or say "what can you do?".`
    );
    setCurrentInteraction({ companionResponse: greeting, timestamp: Date.now(), isStreaming: false });
    speechService.speak(greeting, identity.preferences, {
      onStart: () => setIsSpeaking(true),
      onPhoneme: (o) => setMouthOpenness(o),
      onEnd: () => {
        setIsSpeaking(false);
        setMouthOpenness(0);
      },
    }, identity.name, identity.archetype);
  }, [identity]);

  // Hands-free wake word and screen-off vigilance setup
  useEffect(() => {
    wakeWordService.initialize(identity.name, {
      onWakeWordDetected: (command: string) => {
        setMood('Inquisitive');
        setExpression('inquisitive');

        if (command && command.trim().length > 0) {
          handleSendMessage(command.trim());
        } else {
          const wakeGreeting = `I am here, listening.`;
          setCurrentInteraction({
            companionResponse: wakeGreeting,
            timestamp: Date.now(),
            isStreaming: false,
            lifecycleNotice: `✦ Wake-word detected: "${identity.name}" awakened`,
          });
          speechService.speak(
            wakeGreeting,
            identity.preferences,
            {
              onStart: () => setIsSpeaking(true),
              onPhoneme: (openness) => setMouthOpenness(openness),
              onEnd: () => {
                setIsSpeaking(false);
                setMouthOpenness(0);
              },
            },
            identity.name,
            identity.archetype
          );
        }
      },
      onError: (err) => {
        console.warn('Wake word error:', err);
      },
    });

    return () => {
      wakeWordService.stop();
    };
  }, [identity.name, identity.preferences, identity.archetype, handleSendMessage]);

  const handleToggleWakeWord = useCallback(() => {
    const nextActive = wakeWordService.toggle();
    setIsWakeWordActive(nextActive);
    if (nextActive) {
      setCurrentInteraction({
        timestamp: Date.now(),
        isStreaming: false,
        lifecycleNotice: `✦ Voice Vigilance Activated: Say "${identity.name}" hands-free (even with screen locked).`,
      });
    }
  }, [identity.name]);

  // Manual Trigger for Authentic Thought (User-initiated only)
  const handleTriggerSpontaneous = useCallback(() => {
    if (!cognitiveEngineRef.current || isProcessing || isSpeaking) return;

    const musing = cognitiveEngineRef.current.generateInterestedThought();
    setMood(musing.mood);
    setExpression(musing.expression);

    setCurrentInteraction({
      companionResponse: musing.utterance,
      timestamp: Date.now(),
      isStreaming: false,
      lifecycleNotice: `Obsession Surfaced [${identity.preferences.favoriteConcept}]`,
      activeSkillInvoked: musing.activeSkillInvoked,
    });

    speechService.speak(
      musing.utterance,
      identity.preferences,
      {
        onStart: () => setIsSpeaking(true),
        onPhoneme: (openness) => setMouthOpenness(openness),
        onEnd: () => {
          setIsSpeaking(false);
          setMouthOpenness(0);
        },
      },
      identity.name,
      identity.archetype
    );
  }, [identity, isProcessing, isSpeaking]);

  // Handle Book Ingestion
  const handleIngestBook = useCallback(
    (title: string, content: string, inBackground: boolean = false, extracted?: ExtractedContent) => {
      if (!cognitiveEngineRef.current) return;

      // Store everything in the on-device library so it can be searched and
      // answered from later, including offline.
      const learn = () =>
        learnFromText({
          title,
          kind: extracted?.kind || 'pasted',
          segments: extracted?.segments,
          text: extracted ? undefined : content,
          fileName: extracted?.fileName,
          detail: extracted?.detail,
        });

      if (inBackground) {
        setCurrentInteraction({
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `✦ Dispatched "${title}" to phone background cognition. You will receive a notification when complete.`,
        });

        learn().catch((err) => console.warn('Library save failed:', err));
        backgroundTaskManager.enqueueBookIngestion(
          title,
          content,
          identity,
          (newSkill: BookSkill, critique: string) => {
            if (!cognitiveEngineRef.current) return;
            const updated = cognitiveEngineRef.current.getIdentity();
            if (!updated.skills.some((s) => s.id === newSkill.id)) {
              updated.skills.unshift(newSkill);
              saveCompanionIdentity(updated);
            }
            setIdentity({ ...updated });

            confetti({
              particleCount: 50,
              spread: 60,
              origin: { y: 0.5 },
            });

            setCurrentInteraction({
              companionResponse: critique,
              timestamp: Date.now(),
              isStreaming: false,
              lifecycleNotice: `✦ Background Task Completed: "${newSkill.skillName}" integrated into memory.`,
            });

            speechService.speak(
              critique,
              updated.preferences,
              {
                onStart: () => setIsSpeaking(true),
                onPhoneme: (openness) => setMouthOpenness(openness),
                onEnd: () => {
                  setIsSpeaking(false);
                  setMouthOpenness(0);
                },
              },
              updated.name,
              updated.archetype
            );
          }
        );
        return;
      }

      // Foreground Ingestion
      setIsIngestingBook(true);
      setMood('Enraptured');
      setExpression('fascinated');

      (async () => {
        if (!cognitiveEngineRef.current) return;

        let skill: BookSkill;
        let critique: string;
        try {
          const learned = await learn();
          skill = learned.skill;
          critique = learned.critique;
          const engine = cognitiveEngineRef.current;
          const id = engine.getIdentity();
          id.skills.unshift(skill);
          if (id.skills.length > 24) id.skills.pop();
          engine.updateIdentity(id);
        } catch (err: any) {
          setIsIngestingBook(false);
          setMood('Contemplative');
          setExpression('neutral');
          setCurrentInteraction({
            companionResponse: err?.message || `I couldn't learn from "${title}".`,
            timestamp: Date.now(),
            isStreaming: false,
          });
          return;
        }

        setIsIngestingBook(false);
        const updated = cognitiveEngineRef.current.getIdentity();
        setIdentity({ ...updated });
        setMood('Contemplative');
        setExpression('focused');

        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.5 },
          colors: [updated.preferences.themeAuraHex, updated.preferences.secondaryAuraHex, '#ffffff'],
        });

        setCurrentInteraction({
          companionResponse: critique,
          timestamp: Date.now(),
          isStreaming: false,
          lifecycleNotice: `✦ Skill Integrated: "${skill.skillName}" absorbed from ${title}.`,
        });

        speechService.speak(
          critique,
          updated.preferences,
          {
            onStart: () => setIsSpeaking(true),
            onPhoneme: (openness) => setMouthOpenness(openness),
            onEnd: () => {
              setIsSpeaking(false);
              setMouthOpenness(0);
            },
          },
          updated.name,
          updated.archetype
        );
      })();
    },
    [identity]
  );

  const toggleMute = useCallback(() => {
    const muted = speechService.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleStop = useCallback(() => {
    stopLocalReply();
    speechService.stop();
  }, []);

  // Built once per relevant change (not on every render) so the message bar
  // doesn't redraw while the face animates or a reply streams in.
  const menuItems = useMemo<PlusMenuItem[]>(() => [
            { key: 'organiser', label: 'My day', hint: 'To-dos, habits, spending, flashcards, mood', icon: <CalendarCheck className="w-4 h-4" />, onSelect: () => setIsOrganiserOpen(true) },
            { key: 'teach', label: 'Teach me', hint: 'Learn from a file, video or photo', icon: <BookOpen className="w-4 h-4" />, onSelect: () => setIsBookModalOpen(true) },
            { key: 'scan', label: 'Scan', hint: 'Translate, identify or solve with the camera', icon: <ScanLine className="w-4 h-4" />, onSelect: () => setIsScanOpen(true) },
            { key: 'locale', label: 'Country and language', hint: `${countryByCode(getSavedLocale()?.country)?.name || 'Not set'} · ${languageName()}`, icon: <Globe className="w-4 h-4" />, onSelect: () => setIsLocaleOpen(true) },
            { key: 'languages', label: 'Languages', hint: 'Translate and learn, offline', icon: <Languages className="w-4 h-4" />, onSelect: () => setLanguagesOpen({}) },
            { key: 'mute', label: isMuted ? 'Unmute voice' : 'Mute voice', hint: isMuted ? 'Hear replies out loud again' : 'Reply in text only', icon: isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />, active: isMuted, onSelect: toggleMute },
            { key: 'handsfree', label: isWakeWordActive ? 'Stop hands-free' : 'Hands-free', hint: `Say "${identity.name}" to talk without tapping`, icon: <Ear className="w-4 h-4" />, active: isWakeWordActive, onSelect: handleToggleWakeWord },
            { key: 'newvoice', label: 'New voice', hint: 'Try a different voice blend', icon: <AudioLines className="w-4 h-4" />, onSelect: () => handleSendMessage('new voice') },
            { key: 'thought', label: 'Share a thought', hint: 'Hear what is on my mind', icon: <Sparkles className="w-4 h-4" />, onSelect: handleTriggerSpontaneous },
            { key: 'skills', label: 'What I have learned', hint: `${identity.skills.length} skill${identity.skills.length === 1 ? '' : 's'}`, icon: <Brain className="w-4 h-4" />, onSelect: () => setIsSkillsDrawerOpen(true) },
            { key: 'tasks', label: 'Background tasks', hint: activeTasks.length ? `${activeTasks.length} running` : 'Nothing running', icon: <ListChecks className="w-4 h-4" />, badge: activeTasks.length, onSelect: () => setIsTasksModalOpen(true) },
            { key: 'profile', label: `About ${identity.name}`, hint: 'Personality and voice settings', icon: <UserRound className="w-4 h-4" />, onSelect: () => setIsIdentityCardOpen(true) },
            { key: 'whatsnew', label: "What's new", hint: 'Latest updates', icon: <Gift className="w-4 h-4" />, onSelect: () => setWhatsNew(RELEASES.slice(0, 3)) },
  ], [isMuted, isWakeWordActive, isLocaleOpen, identity.name, identity.skills.length, activeTasks.length, toggleMute, handleToggleWakeWord, handleSendMessage, handleTriggerSpontaneous]);

  if (showOnboarding) {
    return <Onboarding identity={identity} brain={brain} onDone={handleOnboarded} />;
  }

  if (isLocaleOpen) {
    const firstTime = !getSavedLocale();
    return (
      <div className="fixed inset-0 z-50 bg-[#03060f] text-slate-100 overflow-y-auto overscroll-contain" style={{ touchAction: 'pan-y' }}>
        <div className="min-h-full w-full max-w-md mx-auto px-5 py-8 flex flex-col">
          <LocaleSetup
            color={identity.preferences.themeAuraHex || '#38bdf8'}
            submitLabel="Save"
            subtitle={firstTime ? "New: I can keep to your local time and talk to you in your own language. It all works offline." : undefined}
            onCancel={firstTime ? undefined : () => setIsLocaleOpen(false)}
            onSave={(l: LocaleSettings) => {
              saveLocale(l);
              setIsLocaleOpen(false);
              const msg = `Done. I'm on ${countryByCode(l.country)?.name || l.country} time now and I'll talk to you in ${languageName(l.language)}.`;
              localizeReply(msg).then((t) => setCurrentInteraction({ companionResponse: t, timestamp: Date.now(), isStreaming: false }));
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed left-0 w-screen flex flex-col justify-between overflow-hidden bg-[#03060f] text-slate-100"
      data-keyboard={viewport.keyboardOpen ? 'open' : undefined}
      // Size the app to the visible area so nothing hides behind the on-screen keyboard.
      style={{
        top: viewport.offsetTop,
        height: viewport.height ? `${viewport.height}px` : '100dvh',
        ['--app-h' as string]: viewport.height ? `${viewport.height}px` : '100dvh',
      }}
    >
      {/* Top Minimalist Autonomous HUD */}
      <AutonomousHUD
        identity={identity}
        mood={mood}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        onOpenBookModal={() => setIsBookModalOpen(true)}
        onOpenAPKModal={() => {}}
        brainStatusText={brain.status === 'ready' ? undefined : brainProgressLabel(brain)}
        onOpenTasksModal={() => setIsTasksModalOpen(true)}
        isWakeWordActive={isWakeWordActive}
        onToggleWakeWord={handleToggleWakeWord}
        onTriggerSpontaneousThought={handleTriggerSpontaneous}
        onUpdateIdentity={handleUpdateIdentity}
        activeBackgroundTaskCount={activeTasks.length}
        identityCardOpen={isIdentityCardOpen}
        onIdentityCardChange={setIsIdentityCardOpen}
      />

      {/* Main Viewport: Autonomous Facial Interface Dominating 75%+ of Space */}
      <main className="relative flex-1 min-h-0 w-full flex flex-col items-center justify-center overflow-hidden">
        <CompanionFace
          identity={identity}
          mood={mood}
          expression={expression}
          isSpeaking={isSpeaking}
          isIngestingBook={isIngestingBook}
        />
      </main>

      {/* Bottom Live Interaction Stream */}
      <footer className="relative w-full z-20 shrink-0">
        <InteractionStream
          currentInteraction={currentInteraction}
          identity={identity}
          isProcessing={isProcessing}
          onSendMessage={handleSendMessage}
          menuItems={menuItems}
          onStop={handleStop}
          compact={viewport.keyboardOpen}
        />
      </footer>

      <OrganiserModal isOpen={isOrganiserOpen} onClose={() => setIsOrganiserOpen(false)} companionName={identity.name} onAsk={(q) => handleSendMessage(q)} />

      <ScanModal isOpen={isScanOpen} onClose={() => setIsScanOpen(false)} onScan={(p, a, q) => handleScan(p, a, q)} />

      <LanguagesModal
        isOpen={!!languagesOpen}
        onClose={() => setLanguagesOpen(null)}
        companionName={identity.name}
        initialText={languagesOpen?.text}
        initialTarget={languagesOpen?.target}
      />

      {whatsNew.length > 0 && (
        <WhatsNewModal
          releases={whatsNew}
          companionName={identity.name}
          onClose={() => {
            markReleasesSeen();
            setWhatsNew([]);
          }}
        />
      )}

      {/* Ingest Book / Document Modal */}
      <BookIngestModal
        isOpen={isBookModalOpen}
        onClose={() => setIsBookModalOpen(false)}
        onIngest={handleIngestBook}
        companionName={identity.name}
      />

      {/* Acquired Skills Drawer */}
      <SkillsDrawer
        isOpen={isSkillsDrawerOpen}
        onClose={() => setIsSkillsDrawerOpen(false)}
        skills={identity.skills}
        companionName={identity.name}
      />

      {/* Phone Background Tasks Modal */}
      <BackgroundTasksModal
        isOpen={isTasksModalOpen}
        onClose={() => setIsTasksModalOpen(false)}
        companionName={identity.name}
      />
    </div>
  );
}
