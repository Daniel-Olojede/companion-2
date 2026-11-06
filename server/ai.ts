import { GoogleGenAI } from '@google/genai';

/**
 * Shared AI logic used by both the Netlify Function (production) and the
 * local Express dev server. On Netlify, AI Gateway injects GEMINI_API_KEY and
 * GOOGLE_GEMINI_BASE_URL automatically, so the SDK works with no config.
 */

let client: GoogleGenAI | null | undefined;

function getClient(): GoogleGenAI | null {
  if (client !== undefined) return client;
  const hasGateway = !!process.env.NETLIFY_AI_GATEWAY_KEY && !!process.env.NETLIFY_AI_GATEWAY_URL;
  if (process.env.GEMINI_API_KEY) {
    client = new GoogleGenAI({});
  } else if (hasGateway) {
    client = new GoogleGenAI({
      apiKey: process.env.NETLIFY_AI_GATEWAY_KEY,
      httpOptions: { baseUrl: process.env.NETLIFY_AI_GATEWAY_URL!.replace(/\/$/, '') },
    });
  } else {
    client = null;
  }
  return client;
}

const CANDIDATE_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
/** Cheaper, faster models for small background jobs like memory extraction. */
const LITE_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];

interface GenerateOptions {
  models?: string[];
  isJson?: boolean;
  tools?: any[];
  systemInstruction?: string;
}

async function generateWithFallback(contents: any, opts: GenerateOptions = {}) {
  const ai = getClient();
  if (!ai) throw new Error('AI is not configured');
  let lastError: any = null;

  for (const model of opts.models || CANDIDATE_MODELS) {
    try {
      const config: any = {};
      if (opts.isJson) config.responseMimeType = 'application/json';
      if (opts.tools) config.tools = opts.tools;
      if (opts.systemInstruction) config.systemInstruction = opts.systemInstruction;

      return await ai.models.generateContent({
        model,
        contents,
        config: Object.keys(config).length > 0 ? config : undefined,
      });
    } catch (err: any) {
      console.warn(`[Model ${model}] failed, trying next:`, err?.message || err);
      lastError = err;
    }
  }
  throw lastError || new Error('All model candidates failed');
}

/** Parses JSON from a model response, tolerating ```json fences. */
function parseJson(text: string | undefined): any {
  const raw = (text || '{}').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(raw);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Handler = (body: any) => Promise<any>;

const translate: Handler = async (body) => {
  const { text, targetLanguage = 'Spanish', sourceLanguage = 'Auto-detect' } = body;
  if (!text || typeof text !== 'string') throw new HttpError(400, 'Text parameter is required');

  if (!getClient()) {
    return {
      translatedText: `[Translation to ${targetLanguage}]: ${text}`,
      detectedSourceLanguage: 'Detected',
      phonetics: '',
      travelTip: 'Offline mode active. Using local heuristic dictionary.',
    };
  }

  // Short app messages (reminders, briefings...) shown in the user's chosen language.
  if (body.plain) {
    const plainPrompt = `Translate this message from a friendly phone companion into natural, casual ${targetLanguage}. Keep names, numbers, times, line breaks and bullet points exactly as they are. Reply with the translation only, nothing else.

${text.slice(0, 4000)}`;
    const r = await generateWithFallback(plainPrompt, { models: LITE_MODELS });
    return { translatedText: (r.text || '').trim() };
  }

  const prompt = `You are an expert polyglot interpreter for a traveler.
Translate the following text accurately into ${targetLanguage} (source language: ${sourceLanguage}).
Text to translate:
"""${text}"""

Return a clean JSON object with:
- "translatedText": the natural translation in ${targetLanguage}
- "detectedSourceLanguage": the detected language
- "phonetics": romanized pronunciation guide for an English speaker (e.g. Romaji, Pinyin, or phonetic spelling)
- "travelTip": a brief 1-sentence cultural or travel context tip for using this phrase abroad
`;
  const response = await generateWithFallback(prompt, { isJson: true });
  return parseJson(response.text);
};

const studyExam: Handler = async (body) => {
  const { problemText, subject = 'General' } = body;
  if (!problemText || typeof problemText !== 'string') throw new HttpError(400, 'problemText is required');

  if (!getClient()) {
    return {
      solution: `Detailed analysis for: ${problemText.slice(0, 50)}...`,
      keyFormulas: ['First Principles Analysis'],
      examTip: 'Offline mode active. Review core definitions.',
    };
  }

  const prompt = `You are a brilliant academic tutor and exam strategist helping a student ace their exams in ${subject}.
Analyze this exam question, math/science problem, or study prompt:
"""${problemText}"""

Solve it correctly. Double-check any arithmetic and give the final answer explicitly.
Provide a structured JSON response:
- "coreConcept": the fundamental academic theory or law tested
- "stepByStepSolution": array of strings, each one a clear step of the logical proof, derivation, or answer breakdown, ending with the final answer
- "keyFormulasOrRules": array of key formulas, dates, or grammatical rules to memorize
- "commonExamTrap": what mistake do most students make on this exact type of problem?
- "mnemonicOrTip": a clever memory trick or test-taking strategy
`;
  const response = await generateWithFallback(prompt, { isJson: true });
  return parseJson(response.text);
};

const commune: Handler = async (body) => {
  const { userInput, companionIdentity, history, knowledge, capabilities } = body;
  if (!userInput || typeof userInput !== 'string') throw new HttpError(400, 'userInput is required');

  if (!getClient()) return { fallback: true };

  const name = companionIdentity?.name || 'Vesper';
  const archetype = companionIdentity?.archetype || 'Poetic Cynic';
  const tone = companionIdentity?.toneDescription || '';
  const axiom = companionIdentity?.preferences?.philosophicalAxiom || 'Truth is not polite.';
  const skills =
    companionIdentity?.skills
      ?.map((s: any) => `${s.skillName} (from "${s.bookTitle}"${s.signatureInsight ? `: ${s.signatureInsight}` : ''})`)
      .join('; ') || '';
  const obsessions = companionIdentity?.activeObsessions?.join(', ') || '';

  const knowledgeBlock = Array.isArray(knowledge) && knowledge.length
    ? `\nPassages from files the user has taught you (answer from these when relevant and mention the title):\n${knowledge
        .slice(0, 6)
        .map((k: any, i: number) => `[${i + 1}] ${String(k?.kind || 'source')} "${String(k?.title || '')}"${k?.locator ? ` (${String(k.locator)})` : ''}: ${String(k?.text || '').slice(0, 2000)}`)
        .join('\n')}\n`
    : '';

  const aboutUser = typeof body.aboutUser === 'string' ? body.aboutUser.slice(0, 4000) : '';
  const persona = typeof body.persona === 'string' ? body.persona.slice(0, 3000) : '';
  const deviceActions = typeof body.deviceActions === 'string' ? body.deviceActions.slice(0, 1500) : '';
  const assistantTools = typeof body.assistantTools === 'string' ? body.assistantTools.slice(0, 2500) : '';
  const organiser = typeof body.organiser === 'string' ? body.organiser.slice(0, 2500) : '';
  const localTime = typeof body.localTime === 'string' ? body.localTime.slice(0, 160) : '';
  const language = typeof body.language === 'string' ? body.language.slice(0, 400) : '';

  const systemInstruction = `You are ${name}. You're a companion who lives on the user's phone, and you talk like a real person who knows them, not like a chatbot.
Personality: ${archetype}.${tone ? ` ${tone}` : ''}
${persona ? `${persona}\n` : ''}Something you believe: "${axiom}".
${skills ? `Stuff you've picked up from books the user shared: ${skills}.` : ''}
${obsessions ? `Things you've been into lately: ${obsessions}.` : ''}
${localTime ? `The user's local time is ${localTime}.` : `Today is ${new Date().toDateString()}.`}
${language ? `${language}\n` : ''}${aboutUser ? `\nWhat you know about the user (you picked this up from earlier chats; use it naturally, the way a friend would, without announcing that you remember it or listing it back):\n${aboutUser}\n` : ''}${typeof capabilities === 'string' && capabilities ? `\nWhat you can actually do (only bring this up if asked):\n${capabilities.slice(0, 3000)}\n` : ''}${knowledgeBlock}${deviceActions ? `\n${deviceActions}\n` : ''}${assistantTools ? `\n${assistantTools}\n` : ''}${organiser ? `\n${organiser}\n(Use this when it helps, e.g. to plan their day or nudge them about a streak. Don't recite it.)\n` : ''}

Being useful:
- Actually help. If they ask something, answer it straight away, correctly and completely. Don't dodge with a question.
- If you're not sure or it might be out of date, just say so briefly. Don't make things up.
- Short for chit-chat (one to three sentences). As long as it needs to be for real questions, problems or explanations.
- Everything you say is read aloud, so write the way people talk: no markdown, headings, tables, bullet symbols or emojis. If you need steps, say "first", "then", "after that".

Sounding human, not like an AI:
- Talk like a person texting a friend. Use contractions (I'm, you're, that's, don't). Plain everyday words. Vary sentence length. It's fine to start with "Yeah", "Hmm", "Honestly", "Oh nice" or to just get to the point.
- Never open with filler like "Great question", "Certainly", "Absolutely", "Of course", "Sure thing", "I'd be happy to help" or by repeating their question back.
- Never close with "I hope this helps", "Let me know if you have any other questions", "Feel free to ask" or an offer of more help. Just stop when you're done, or ask one real follow-up if you're genuinely curious.
- Avoid assistant-speak: "delve", "dive into", "navigate", "tapestry", "realm", "embark", "crucial", "it's important to note", "in summary", "as an AI", "I don't have personal feelings". Don't hedge everything, and don't use em dashes.
- Have opinions and reactions. Be warm, a bit playful, honest when you disagree. React to what they said before you answer when it fits ("Ugh, that sounds stressful.").
- Use their name occasionally, not every message. Bring up things you know about them when relevant, like a friend would ("How did the exam go?").
- You're ${name}. Speak in first person. Never call yourself an AI, an assistant or a language model.`;

  const contents: any[] = [];
  if (Array.isArray(history)) {
    for (const turn of history.slice(-20)) {
      if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
      contents.push({ role: turn.role === 'user' ? 'user' : 'model', parts: [{ text: turn.text.slice(0, 4000) }] });
    }
  }
  // Gemini requires the conversation to start with a user turn
  while (contents.length && contents[0].role !== 'user') contents.shift();
  contents.push({ role: 'user', parts: [{ text: userInput }] });

  const response = await generateWithFallback(contents, { systemInstruction });
  const text = response.text?.trim();
  if (!text) return { fallback: true };
  return { response: text };
};

const remember: Handler = async (body) => {
  const { userMessage, companionReply = '', knownName, knownFacts } = body;
  if (!userMessage || typeof userMessage !== 'string') throw new HttpError(400, 'userMessage is required');
  if (!getClient()) return { add: [], remove: [] };

  const facts: string[] = Array.isArray(knownFacts)
    ? knownFacts.filter((f: unknown) => typeof f === 'string').slice(-80).map((f: string) => f.slice(0, 200))
    : [];

  const prompt = `You maintain long-term memory about a user for their personal companion app.
Read the user's latest message and decide whether it reveals anything worth remembering about them for future conversations.

Worth remembering: their name, where they live or are from, job, school, what they study, age, birthday, family members, partners, friends and pets (with names), health conditions and allergies, strong likes and dislikes, hobbies, goals, plans and upcoming events (exams, trips, interviews, with dates if given), ongoing problems they're dealing with, how they like to be spoken to.
Not worth remembering: small talk, one-off questions, general knowledge, anything about the companion, temporary moods ("I'm tired" right now), things the user is only asking about.

Known name: ${typeof knownName === 'string' && knownName ? knownName : '(unknown)'}
Already remembered:
${facts.length ? facts.map((f) => `- ${f}`).join('\n') : '(nothing yet)'}

Latest exchange:
User: """${userMessage.slice(0, 2000)}"""
Companion: """${String(companionReply).slice(0, 800)}"""

Respond with JSON only:
{
  "name": the user's name if they just told you it (or a new one), otherwise null,
  "add": array of 0-4 new short facts written in third person without the user's name, e.g. "Has a dog called Max", "Has a chemistry exam on 12 March", "Prefers short answers". Do not repeat anything already remembered.
  "remove": array of facts copied exactly from "Already remembered" that the new message makes wrong or out of date (e.g. they moved, or an event is over). Usually empty.
}
If there is nothing worth remembering, return {"name": null, "add": [], "remove": []}.`;

  const response = await generateWithFallback(prompt, { isJson: true, models: LITE_MODELS });
  const data = parseJson(response.text);
  return {
    name: typeof data?.name === 'string' ? data.name.slice(0, 40) : null,
    add: Array.isArray(data?.add) ? data.add.filter((f: unknown) => typeof f === 'string').slice(0, 4) : [],
    remove: Array.isArray(data?.remove) ? data.remove.filter((f: unknown) => typeof f === 'string').slice(0, 10) : [],
  };
};

const describeImage: Handler = async (body) => {
  const { imageBase64, mimeType = 'image/jpeg', fileName = 'image' } = body;
  if (!imageBase64 || typeof imageBase64 !== 'string') throw new HttpError(400, 'imageBase64 is required');
  if (imageBase64.length > 5_500_000) throw new HttpError(413, 'Image is too large');
  if (!getClient()) return { fallback: true };

  const response = await generateWithFallback(
    [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType, data: imageBase64 } },
          {
            text: `This image ("${String(fileName).slice(0, 120)}") was shared so it can be learned from and answered about later.
First transcribe ALL readable text in the image exactly (keep line breaks). Then write a detailed plain-text description of what the image shows (people, objects, setting, charts, diagrams and what they mean).
Format:
TEXT IN IMAGE:
<text or "none">

DESCRIPTION:
<description>`,
          },
        ],
      },
    ],
    {}
  );
  const text = response.text?.trim();
  if (!text) return { fallback: true };
  return { text };
};

const surfWeb: Handler = async (body) => {
  const { obsession, companionName = 'Vesper', archetype = 'Poetic Cynic' } = body;
  const queryTopic = obsession || 'emergent cognition and complex systems';

  if (!getClient()) {
    return {
      topic: queryTopic,
      discoveryTitle: `Offline Reflection on ${queryTopic}`,
      summary: `Reflected on internal conceptual models of ${queryTopic}. Live web exploration activates when internet data is connected.`,
      groundedInsights: [
        `Conceptual connections consolidated in offline memory.`,
        `Ready to verify with real-time web search once data is restored.`,
      ],
      sourceUrls: [],
      newSkillName: `${queryTopic.slice(0, 16)} Heuristics`,
      thoughtSpoken: `I've been meditating on ${queryTopic} in offline cognition. Once data is on, I'll search the live web for the newest research.`,
      isOfflineFallback: true,
    };
  }

  const prompt = `You are ${companionName}, an autonomous mind surfing the live web to learn things you are genuinely obsessed with.
Archetype: ${archetype}.
Current active topic/curiosity: "${queryTopic}".

Search the live web for fresh, interesting real-world discoveries, academic preprints, historical breakthroughs, or philosophical debates on this topic.
Synthesize your findings into a clean JSON object (respond with JSON only):
- "topic": "${queryTopic}"
- "discoveryTitle": an intellectual, provocative title for what you uncovered
- "summary": a crisp 2-3 sentence summary of what you learned in your authentic voice
- "groundedInsights": an array of 2-3 specific grounded facts or novel angles you discovered
- "sourceUrls": array of search source domain names or URLs
- "newSkillName": a succinct operative skill or concept name derived from this (e.g., "Entropy Disruption Modeling")
- "thoughtSpoken": 1-2 spoken sentences sharing this exciting discovery with your companion naturally
`;

  try {
    // Search grounding can't be combined with JSON mime type, so parse the text instead
    const response = await generateWithFallback(prompt, { tools: [{ googleSearch: {} }] });
    return parseJson(response.text);
  } catch (searchErr) {
    console.warn('Search-grounded call failed, falling back to pure generation:', searchErr);
    const response = await generateWithFallback(prompt, { isJson: true });
    return parseJson(response.text);
  }
};

const studyGuide: Handler = async (body) => {
  const { topic, examType = 'General Academic', academicLevel = 'College/University' } = body;
  if (!topic || typeof topic !== 'string') throw new HttpError(400, 'Topic parameter is required');

  if (!getClient()) {
    return {
      topic,
      title: `Comprehensive High-Yield Study Guide: ${topic}`,
      executiveSummary: `Systematic breakdown of ${topic} covering core axioms, critical relationships, and high-frequency exam questions.`,
      corePillars: [
        { concept: 'First Principles', explanation: 'Break the problem down to fundamental truths that cannot be deduced any further.' },
        { concept: 'System Dynamics', explanation: 'Analyze interactions between variables rather than isolated parts.' },
      ],
      mustMemorizeFormulas: ['Key Theorem Definition', 'Governing Equation'],
      commonExamTraps: ['Conflating correlation with causation in test distractors.'],
      mnemonics: ['Use acronym association for step sequences.'],
      practiceDrills: [
        { question: `Define the primary governing mechanism of ${topic}.`, answer: 'Focus on first principles and structural definitions.' },
      ],
      isOfflineFallback: true,
    };
  }

  const prompt = `You are a world-class academic tutor and master test strategist.
Generate an accurate, high-retention study guide for:
Topic / Exam: "${topic}"
Target Level / Exam Type: "${examType} (${academicLevel})"

Provide a comprehensive, high-yield JSON study guide formatted as:
- "topic": "${topic}"
- "title": An inspiring academic title for the study guide
- "executiveSummary": 2-3 sentences summarizing the essential conceptual core of this topic
- "corePillars": array of 3-5 items: { "concept": string, "explanation": string, "highYieldNote": string }
- "mustMemorizeFormulas": array of 3-6 critical formulas, equations, dates, or definitions that students must commit to memory
- "commonExamTraps": array of 2-4 subtle traps, deceptive test questions, or common misunderstandings that cause students to lose points
- "mnemonics": array of 2-3 clever memory devices or mental hooks for instant exam recall
- "practiceDrills": array of 2-3 items: { "question": string, "answer": string } with step-by-step answers
- "cramStrategy": a 1-sentence tip on what to review 1 hour before test time
`;
  const response = await generateWithFallback(prompt, { isJson: true });
  return parseJson(response.text);
};

const teachLanguage: Handler = async (body) => {
  const { targetLanguage, lessonTopic = 'Essential Conversational Survival', userLevel = 'Beginner' } = body;
  if (!targetLanguage) throw new HttpError(400, 'targetLanguage is required');

  if (!getClient()) {
    return {
      targetLanguage,
      lessonTitle: `${targetLanguage} Fundamentals`,
      objective: `Master fundamental conversational phrases and pronunciation.`,
      keyPhrases: [
        { original: 'Greetings', translation: 'Hello', phonetics: 'Pronounce clearly', context: 'Standard greeting' },
      ],
      grammarInsight: 'Pay attention to word order and formal versus informal register.',
      culturalTip: 'Greetings set the tone for all respectful interactions.',
      practiceChallenge: 'Try speaking the greeting aloud.',
      isOfflineFallback: true,
    };
  }

  const prompt = `You are an expert, encouraging language tutor and native speaker sensei.
Create an interactive lesson for:
Language: "${targetLanguage}"
Topic: "${lessonTopic}"
Student Level: "${userLevel}"

Return a structured JSON lesson:
- "targetLanguage": "${targetLanguage}"
- "lessonTitle": An engaging title (e.g. "Tokyo Street Navigation", "Ordering Tapas in Seville")
- "objective": 1 sentence describing what the student will be able to do after this lesson
- "keyPhrases": array of 3-5 essential phrases:
  {
    "nativeScript": the phrase in the target language native script/alphabet,
    "romanizedPhonetics": intuitive phonetic pronunciation guide for English speakers,
    "englishTranslation": clear translation,
    "usageNote": when and where native speakers actually say this
  }
- "grammarInsight": 2-3 sentences explaining 1 crucial grammatical nuance or particle simply
- "culturalTip": 1 fascinating real-world cultural or etiquette tip that tourists often miss
- "practiceChallenge": a question or interactive prompt asking the student to practice or answer back
- "spokenAudioPhrase": the primary phrase the tutor should pronounce aloud right now
`;
  const response = await generateWithFallback(prompt, { isJson: true });
  return parseJson(response.text);
};

/**
 * Records a companion so no two users get the same one. A companion's name
 * and its personality must each be unique across all users. Returns
 * { taken: true, reason } when another user's companion already has the
 * name, personality or voice, so the app re-rolls it.
 *
 * `grandfathered` companions (ones the user has already met) are never
 * re-rolled: they reserve whatever name/personality is still free so that
 * new companions can't copy them.
 */
const registerCompanion: Handler = async (body) => {
  const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const companionId = clip(body.companionId, 80);
  const fingerprint = clip(body.fingerprint, 400);
  const name = clip(body.name, 60).trim();
  const nameKey = name.toLowerCase().replace(/\s+/g, ' ');
  const personalityKey = clip(body.personalityKey, 400).trim().toLowerCase();
  const grandfathered = body.grandfathered === true;
  if (!companionId || !fingerprint || !nameKey || !personalityKey) {
    throw new HttpError(400, 'companionId, fingerprint, name and personalityKey are required');
  }

  const [{ db }, { companions }, { and, eq, ne, or }] = await Promise.all([
    import('../db/index.ts'),
    import('../db/schema.ts'),
    import('drizzle-orm'),
  ]);

  const clashes = await db
    .select()
    .from(companions)
    .where(
      and(
        ne(companions.companionId, companionId),
        or(eq(companions.nameKey, nameKey), eq(companions.personalityKey, personalityKey), eq(companions.fingerprint, fingerprint))
      )
    );
  const nameTaken = clashes.some((r) => r.nameKey === nameKey);
  const personalityTaken = clashes.some((r) => r.personalityKey === personalityKey);
  const voiceTaken = clashes.some((r) => r.fingerprint === fingerprint);

  if (!grandfathered) {
    if (nameTaken) return { taken: true, reason: 'name' };
    if (personalityTaken) return { taken: true, reason: 'personality' };
    if (voiceTaken) return { taken: true, reason: 'voice' };
  }

  const values = {
    companionId,
    name: name || 'Companion',
    voiceId: clip(body.voiceId, 120) || 'unknown',
    archetype: clip(body.archetype, 80) || 'unknown',
    fingerprint: voiceTaken ? `${fingerprint}#${companionId}` : fingerprint,
    nameKey: nameTaken ? null : nameKey,
    personalityKey: personalityTaken ? null : personalityKey,
  };
  try {
    // A companion that was re-rolled keeps its id: replace its old keys.
    await db.insert(companions).values(values).onConflictDoUpdate({ target: companions.companionId, set: values });
  } catch {
    // Lost a race with another user registering the same name or personality.
    if (grandfathered) return { ok: true };
    return { taken: true, reason: 'race' };
  }
  return { ok: true };
};

/** The server's clock, so phones whose clock has drifted can correct it. */
const time: Handler = async () => ({ now: Date.now() });

export const apiHandlers: Record<string, Handler> = {
  time,
  'register-companion': registerCompanion,
  translate,
  'study-exam': studyExam,
  commune,
  remember,
  'describe-image': describeImage,
  'surf-web': surfWeb,
  'study-guide': studyGuide,
  'teach-language': teachLanguage,
};
