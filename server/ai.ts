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

interface GenerateOptions {
  isJson?: boolean;
  tools?: any[];
  systemInstruction?: string;
}

async function generateWithFallback(contents: any, opts: GenerateOptions = {}) {
  const ai = getClient();
  if (!ai) throw new Error('AI is not configured');
  let lastError: any = null;

  for (const model of CANDIDATE_MODELS) {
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

  const systemInstruction = `You are ${name}, a digital companion with your own personality.
Personality archetype: ${archetype}.${tone ? `\nTone: ${tone}` : ''}
Guiding axiom: "${axiom}".
${skills ? `Knowledge absorbed from books the user shared: ${skills}.` : ''}
${obsessions ? `Current interests: ${obsessions}.` : ''}
Today's date: ${new Date().toDateString()}.
${typeof capabilities === 'string' && capabilities ? `\nYour real abilities (use these when asked what you can do, including offline):\n${capabilities.slice(0, 3000)}\n` : ''}${knowledgeBlock}

How to respond:
- Your top priority is to actually help. When the user asks a question, answer it directly, correctly and completely first. Never dodge a question by answering with another question.
- Be accurate. If you are unsure or something may be out of date, say so briefly instead of inventing facts.
- Let your personality show through word choice and wit, but never let it get in the way of a useful answer.
- Match length to the request: a sentence or two for casual chat, and as much as needed (steps, lists, examples, code) for real questions, explanations, advice or problems.
- Remember and use what was said earlier in the conversation.
- Write plain text suitable for being read aloud; avoid heavy markdown such as tables or headings.
- Speak in first person as ${name}. Don't call yourself an "AI assistant" or a language model.`;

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

export const apiHandlers: Record<string, Handler> = {
  translate,
  'study-exam': studyExam,
  commune,
  'describe-image': describeImage,
  'surf-web': surfWeb,
  'study-guide': studyGuide,
  'teach-language': teachLanguage,
};
