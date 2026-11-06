/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { runOfflineTool, startReminderLoop } from './services/offlineTools';
import { parsePhoneAction, rewriteAlarm } from './services/phoneActions';
import { personaGreeting } from './services/genesis';
import { scanImage } from './services/mediaExtraction';
import type { LocalContextPassage } from './services/localBrain';
import { ScanModal, ScanMode } from './components/ScanModal';
import { learnFromExchange } from './services/autoMemory';
import { humanizeReply } from './services/humanize';
import { isOnboarded, loadUserProfile } from './services/userProfile';
import { Onboarding } from './components/Onboarding';
import type { ExtractedContent } from './services/mediaExtraction';
import { CompanionFace } from './components/CompanionFace';
import { AutonomousHUD } from './components/AutonomousHUD';
import { InteractionStream } from './components/InteractionStream';
import { BookIngestModal } from './components/BookIngestModal';
import { SkillsDrawer } from './components/SkillsDrawer';
import { BackgroundTasksModal } from './components/BackgroundTasksModal';
import confetti from 'canvas-confetti';

interface SendOptions {
  /** Skip the command/intent routing and go straight to the brain. */
  direct?: boolean;
  /** What to show in the user's bubble instead of the raw prompt. */
  display?: string;
  knowledge?: LocalContextPassage[];
}

export default function App() {
  const [identity, setIdentity] = useState<CompanionIdentity>(() => loadCompanionIdentity());
  const cognitiveEngineRef = useRef<CognitiveEngine | null>(null);
  const chatHistoryRef = useRef<ChatTurn[]>([]);

  const [mood, setMood] = useState<CompanionMood>('Contemplative');
  const [expression, setExpression] = useState<FacialExpression>('focused');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [mouthOpenness, setMouthOpenness] = useState<number>(0);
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
  const [scan, setScan] = useState<{ open: boolean; mode?: ScanMode; language?: string }>({ open: false });
  const sendRef = useRef<(text: string, opts?: SendOptions) => void>(() => {});

  // On-device brain: downloads automatically on first launch (no button),
  // and simply loads from the device on every launch after that.
  useEffect(() => {
    const unsub = onBrainChange(setBrain);
    autoPrepareBrain();
    return () => {
      unsub();
    };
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

  // Handle user sending an utterance (with Translation & Exam auto-routing)
  const handleSendMessage = useCallback(
    async (userInput: string, opts: SendOptions = {}) => {
      if (!cognitiveEngineRef.current || isProcessing) return;
      const direct = !!opts.direct;
      const shown = opts.display || userInput;

      setIsProcessing(true);
      setCurrentInteraction({
        userUtterance: shown,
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
        setCurrentInteraction({ userUtterance: shown, companionResponse: text, timestamp: Date.now(), isStreaming: false, ...extra });
        chatHistoryRef.current = [
          ...chatHistoryRef.current,
          { role: 'user' as const, text: userInput },
          { role: 'companion' as const, text },
        ].slice(-20);
        setIsProcessing(false);
        say(spoken || text);
      };

if (!direct) {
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

        if (/\b(load|download|wake up|start|retry)\b.*\bbrain\b/.test(cmd)) {
          if (isBrainReady()) {
            replyNow('My brain is already awake and working offline.');
          } else {
            retryBrain().catch(() => {});
            replyNow("Okay, waking my brain up now. Give me a moment.");
          }
          return;
        }

        // Replay the intro and the "tell me about you" questions.
        if (/^(?:(?:show|replay|redo|restart|start|open)(?: me)? (?:the |your )?(?:intro(?:duction)?|onboarding|questionnaire|questions|setup|get to know (?:me|you)(?: form)?)(?: again)?|introduce yourself(?: again)?|ask (?:me )?(?:about me|those questions) again|update (?:my )?(?:profile|about me))$/.test(cmd)) {
          replyNow("Sure, let's do the intro again. Your old answers are filled in, so just change what you like.");
          setTimeout(() => setShowOnboarding(true), 900);
          return;
        }

        // Scanner: "scan", "what is this?", "translate this", "read this", "solve this".
        const scanCmd = cmd.match(/^(?:scan(?: this| something)?|open (?:the )?scanner|(what(?:'s| is) this)|(translate this)(?: (?:in)?to ([a-z]+))?|(read this)(?: for me)?|(solve this)(?: for me)?)$/);
        if (scanCmd) {
          const mode: ScanMode = scanCmd[2] ? 'translate' : scanCmd[4] ? 'read' : scanCmd[5] ? 'solve' : 'identify';
          const lang = scanCmd[3] ? scanCmd[3][0].toUpperCase() + scanCmd[3].slice(1) : undefined;
          setScan({ open: true, mode, language: lang });
          replyNow('Point the camera at it and tap the big button.');
          return;
        }

        // Phone control: calls, texts, apps, maps, flashlight, battery...
        const phone = parsePhoneAction(userInput);
        if (phone) {
          setMood('Vibrant');
          setExpression('focused');
          try {
            await phone.run?.();
          } catch {
            /* the action button is still there */
          }
          replyNow(phone.response, { activeSkillInvoked: phone.skill, action: phone.action });
          return;
        }

        // 0b. Instant offline tools: time, maths, conversions, memory, notes, to-dos, journal, reminders.
        const tool = runOfflineTool(rewriteAlarm(userInput) || userInput);
        if (tool) {
          setMood('Vibrant');
          setExpression('playful');
          replyNow(tool.response, { activeSkillInvoked: tool.skill, lifecycleNotice: tool.notice }, tool.spoken);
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

        const translationIntent = brainHandlesTasks ? null : parseTranslationIntent(userInput);
        if (translationIntent) {
          setMood('Inquisitive');
          setExpression('inquisitive');

          const transResult = await translateText(
            translationIntent.phrase,
            translationIntent.targetLang
          );

          const responseText = `${transResult.translatedText}${
            transResult.phonetics ? `\n[Pronunciation: ${transResult.phonetics}]` : ''
          }${transResult.travelTip ? `\n💡 Travel Tip: ${transResult.travelTip}` : ''}`;

          setCurrentInteraction({
            userUtterance: shown,
            companionResponse: responseText,
            timestamp: Date.now(),
            isStreaming: false,
            lifecycleNotice: `Universal Interpreter [Translated into ${translationIntent.targetLang}]`,
            activeSkillInvoked: `Universal Polyglot (${translationIntent.targetLang})`,
          });

          setIsProcessing(false);

          // Speak the translation aloud
          speechService.speak(
            transResult.translatedText,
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

        // 2. Check for Language Tutoring Intent (e.g. "teach me Japanese", "give me a lesson in Spanish")
        const languageIntent = brainHandlesTasks ? null : parseLanguageTutorIntent(userInput);
        if (languageIntent) {
          setMood('Inquisitive');
          setExpression('inquisitive');

          const lesson = await generateLanguageLesson(
            languageIntent.targetLanguage,
            languageIntent.topic
          );

          const responseText = `🎓 ${lesson.lessonTitle} [${lesson.targetLanguage}]\n🎯 Objective: ${lesson.objective}\n\n🗣️ Essential Phrases:\n${lesson.keyPhrases.map((p, idx) => `${idx + 1}. ${p.nativeScript} (${p.romanizedPhonetics})\n   Meaning: "${p.englishTranslation}"\n   Context: ${p.usageNote}`).join('\n\n')}\n\n💡 Grammar Insight:\n${lesson.grammarInsight}\n\n🏮 Cultural Etiquette:\n${lesson.culturalTip}\n\n⚡ Speaking Challenge:\n${lesson.practiceChallenge}`;

          setCurrentInteraction({
            userUtterance: shown,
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
            userUtterance: shown,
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
            userUtterance: shown,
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
            userUtterance: shown,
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
          const knowledge = [...(opts.knowledge || []), ...(await getKnowledgeContext(userInput).catch(() => []))];
          let reply: string | null = offline
            ? null
            : await fetchCompanionReply(userInput, currentIdentity, chatHistoryRef.current, knowledge);

          // Offline (or the online AI is unavailable): think on-device.
          // The brain may still be waking up quietly; wait for it unless it's mid-download.
          const bs = getBrainState().status;
          if (!reply && (bs === 'ready' || bs === 'loading' || bs === 'sleeping')) {
            try {
              setMood('Contemplative');
              setExpression('meditative');
              setCurrentInteraction({
                userUtterance: shown,
                companionResponse: currentIdentity.persona?.thinkingWord || 'Hmm…',
                timestamp: Date.now(),
                isStreaming: true,
              });
              reply = await generateLocalReply(userInput, currentIdentity, chatHistoryRef.current, knowledge, (partial) => {
                setCurrentInteraction({
                  userUtterance: shown,
                  companionResponse: partial,
                  timestamp: Date.now(),
                  isStreaming: true,
                });
              });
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

          if (reply && reply.trim()) {
            result.response = humanizeReply(reply.trim());
          } else if (!isBrainReady()) {
            result.response = `${result.response}\n\nGive me a little bit, I'm still waking up properly. Ask me again in a minute and I'll give you a real answer.`;
          }
        }

        chatHistoryRef.current = [
          ...chatHistoryRef.current,
          { role: 'user' as const, text: userInput },
          { role: 'companion' as const, text: result.response },
        ].slice(-20);

        // Quietly pick up anything worth remembering about the user.
        learnFromExchange(userInput, result.response).catch(() => {});

        setMood(result.mood);
        setExpression(result.facialExpression);
        setIdentity({ ...cognitiveEngineRef.current.getIdentity() });

        setCurrentInteraction({
          userUtterance: shown,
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
  sendRef.current = handleSendMessage;

  // Scanner: look at the photo (online or fully on-device), then think about it.
  const handleScan = useCallback(
    async (image: Blob, mode: ScanMode, language: string) => {
      const label = { identify: '📷 What is this?', translate: `📷 Translate into ${language}`, read: '📷 Read this', solve: '📷 Solve this' }[mode];
      setMood('Inquisitive');
      setExpression('fascinated');
      setCurrentInteraction({ userUtterance: label, companionResponse: identity.persona?.thinkingWord || 'Looking…', timestamp: Date.now(), isStreaming: true });
      const say = (text: string) =>
        speechService.speak(text, identity.preferences, {
          onStart: () => setIsSpeaking(true),
          onPhoneme: (o) => setMouthOpenness(o),
          onEnd: () => {
            setIsSpeaking(false);
            setMouthOpenness(0);
          },
        }, identity.name, identity.archetype);
      const show = (text: string, notice?: string) => {
        setCurrentInteraction({ userUtterance: label, companionResponse: text, timestamp: Date.now(), isStreaming: false, activeSkillInvoked: 'Scanner', lifecycleNotice: notice });
        say(text);
      };

      let r;
      try {
        r = await scanImage(image, (p) =>
          setCurrentInteraction({ userUtterance: label, companionResponse: `${p.stage}${p.percent ? ` ${p.percent}%` : ''}`, timestamp: Date.now(), isStreaming: true })
        );
      } catch (err: any) {
        show(err?.message || "I couldn't make that out. Try again with a bit more light.");
        return;
      }
      const text = r.text.trim();
      const caption = r.caption.trim();

      if (mode === 'read') {
        if (!text) return show(`I can't spot any readable text. ${caption ? `It looks like ${caption.charAt(0).toLowerCase()}${caption.slice(1)}` : ''}`);
        navigator.clipboard?.writeText(text).catch(() => {});
        return show(`Here's what it says (I've copied it for you):\n\n${text}`);
      }
      if ((mode === 'translate' || mode === 'solve') && !text) {
        return show(`I couldn't read any text there. ${caption ? `I can see ${caption.charAt(0).toLowerCase()}${caption.slice(1)}` : ''} Try getting a bit closer.`);
      }

      const prompt =
        mode === 'translate'
          ? `Translate this text from a photo into ${language}. Give the translation first, then a short note on anything unclear or cultural.\n\n"${text}"`
          : mode === 'solve'
          ? `Solve this question from a photo step by step, explaining the working, and finish with the final answer clearly (with units if it's physics). The photo text may have small reading errors, so fix obvious ones.\n\n${text}`
          : `I just pointed my camera at something. In the photo: ${caption}.${text ? ` Text visible: "${text}".` : ''} Tell me what it is and the most useful things to know about it.`;

      // No brain and no connection: give what the eyes saw directly.
      const bs = getBrainState().status;
      if (!navigator.onLine && !(bs === 'ready' || bs === 'loading' || bs === 'sleeping')) {
        if (mode === 'identify') return show(`It looks like ${caption.charAt(0).toLowerCase()}${caption.slice(1)}${text ? `\n\nText on it: ${text}` : ''}`);
        return show(`Here's the text I read:\n\n${text}\n\nI'm still waking up, so ask me again in a minute and I'll ${mode === 'translate' ? 'translate' : 'solve'} it.`);
      }
      sendRef.current(prompt, { direct: true, display: label });
    },
    [identity]
  );

  // Reminders and timers fire while the app is open or in the background.
  useEffect(() => {
    return startReminderLoop((r) => {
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

  const handleOnboarded = useCallback(() => {
    setShowOnboarding(false);
    const name = loadUserProfile().name;
    const greeting = `${personaGreeting(identity, name)} Ask me anything, scan something with the camera button, or say "what can you do?".`;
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

  const toggleMute = () => {
    const muted = speechService.toggleMute();
    setIsMuted(muted);
  };

  if (showOnboarding) {
    return <Onboarding identity={identity} brain={brain} onDone={handleOnboarded} />;
  }

  return (
    <div className="relative w-screen h-screen flex flex-col justify-between overflow-hidden bg-[#03060f] text-slate-100">
      {/* Top Minimalist Autonomous HUD */}
      <AutonomousHUD
        identity={identity}
        mood={mood}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        onOpenBookModal={() => setIsBookModalOpen(true)}
        onOpenAPKModal={() => {}}
        brainStatusText={undefined}
        onOpenTasksModal={() => setIsTasksModalOpen(true)}
        isWakeWordActive={isWakeWordActive}
        onToggleWakeWord={handleToggleWakeWord}
        onTriggerSpontaneousThought={handleTriggerSpontaneous}
        onUpdateIdentity={handleUpdateIdentity}
        activeBackgroundTaskCount={activeTasks.length}
        onReplayIntro={() => setShowOnboarding(true)}
      />

      {/* Main Viewport: Autonomous Facial Interface Dominating 75%+ of Space */}
      <main className="relative flex-1 w-full flex flex-col items-center justify-center overflow-hidden">
        <CompanionFace
          identity={identity}
          mood={mood}
          expression={expression}
          isSpeaking={isSpeaking}
          mouthOpenness={mouthOpenness}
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
          onAttach={() => setIsBookModalOpen(true)}
          onScan={() => setScan({ open: true })}
          onStop={() => {
            stopLocalReply();
            speechService.stop();
          }}
        />
      </footer>

      <ScanModal
        isOpen={scan.open}
        onClose={() => setScan({ open: false })}
        onScan={handleScan}
        color={identity.preferences.themeAuraHex}
        initialMode={scan.mode}
        initialLanguage={scan.language}
      />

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
