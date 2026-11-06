/**
 * Main-thread controller for the on-device language model ("offline brain").
 * Lets the companion genuinely think and answer with no internet connection.
 *
 * The brain downloads automatically (no button) the first time the app is
 * opened online. Phones with little memory get a compact model, and if a
 * previous load crashed the browser tab, the compact model is used from then on.
 */
import { ASSISTANT_TOOLS_PROMPT, organiserSummary } from './lifeTools';
import { CompanionIdentity } from '../types';
import type { ChatTurn } from './companionChat';
import { capabilitiesSummary, OFFLINE_CAPABILITIES } from './capabilities';
import { BRAIN_MODELS, BrainModelSpec, chooseBrainModel, downgradeBrainModel, isLowEndDevice } from './deviceProfile';
import { requestPersistentStorage } from './knowledgeStore';
import { userProfileSummary } from './userProfile';
import { languageInstruction, localTimeDescription } from './locale';
import { brainWritesLanguage } from './replyLanguage';

const READY_FLAG = 'companion_brain_ready';
const LOADING_FLAG = 'companion_brain_loading_since';
const CRASH_COUNT = 'companion_brain_crashes';
let crashedTooOften = false;

export type BrainStatus = 'absent' | 'downloading' | 'loading' | 'ready' | 'error' | 'sleeping';

export interface BrainState {
  status: BrainStatus;
  percent?: number;
  loadedMB?: number;
  totalMB?: number;
  error?: string;
  device?: string;
  model?: BrainModelSpec;
}

/**
 * If the tab died while the full brain was loading (the flag was never
 * cleared), switch to the compact brain so the next attempt succeeds.
 */
function recoverFromCrash(): void {
  try {
    const since = localStorage.getItem(LOADING_FLAG);
    if (since) {
      localStorage.removeItem(LOADING_FLAG);
      if (chooseBrainModel().tier !== 'lite') downgradeBrainModel();
      else {
        const n = Number(localStorage.getItem(CRASH_COUNT) || 0) + 1;
        localStorage.setItem(CRASH_COUNT, String(n));
        // Even the compact brain crashed twice: don't auto-load it again.
        if (n >= 2) crashedTooOften = true;
      }
    }
  } catch {
    /* ignore */
  }
}
recoverFromCrash();

let model: BrainModelSpec = chooseBrainModel();
let state: BrainState = { status: 'absent', model };
const listeners = new Set<(s: BrainState) => void>();
let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let msgId = 0;
const pending = new Map<
  number,
  { resolve: (t: string) => void; reject: (e: Error) => void; onToken?: (t: string) => void }
>();

function setState(next: BrainState) {
  state = { ...next, model };
  listeners.forEach((fn) => fn(state));
}

export function getBrainState(): BrainState {
  return state;
}

export function getBrainModel(): BrainModelSpec {
  return model;
}

export function onBrainChange(fn: (s: BrainState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

function failAllPending(reason: string) {
  pending.forEach((p) => p.reject(new Error(reason)));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), { type: 'module' });
  // Throttle progress updates so a slow phone isn't flooded with re-renders.
  let lastProgress = 0;
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'load-progress' && m.total > 0) {
      const now = Date.now();
      const percent = Math.min(100, Math.round((m.loaded / m.total) * 100));
      if (percent < 100 && now - lastProgress < 400) return;
      lastProgress = now;
      setState({
        status: percent >= 100 ? 'loading' : 'downloading',
        percent,
        loadedMB: m.loaded / 1048576,
        totalMB: m.total / 1048576,
      });
    } else if (m.type === 'load-stage') {
      setState({ status: 'loading' });
    } else if (m.type === 'token') {
      pending.get(m.id)?.onToken?.(m.text);
    } else if (m.type === 'result') {
      pending.get(m.id)?.resolve(m.text);
      pending.delete(m.id);
    } else if (m.type === 'error' && m.id !== undefined && pending.has(m.id)) {
      pending.get(m.id)!.reject(new Error(m.message));
      pending.delete(m.id);
    }
  };
  worker.onerror = (e) => {
    console.warn('[brain] worker error', e);
  };
  return worker;
}

async function cacheHas(marker: string): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    return keys.some((k) => k.url.includes(marker) && k.url.includes('.onnx'));
  } catch {
    return false;
  }
}

/** True if the model files are already stored on this device. */
export async function isBrainCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return localStorage.getItem(READY_FLAG) === model.tier;
  return cacheHas(model.marker);
}

function friendlyError(raw: string | undefined): string {
  if (!navigator.onLine) return 'I need an internet connection once to download my brain. I will fetch it automatically when you are back online.';
  if (raw && /memory|allocation|OOM|RangeError|Aborted/i.test(raw)) {
    return 'This device ran low on memory while loading my brain, so I am switching to my compact brain.';
  }
  return raw || 'Could not load my on-device brain.';
}

/** Downloads (first time only) and loads the on-device brain. */
export function prepareBrain(): Promise<void> {
  if (readyPromise) return readyPromise;
  const w = getWorker();
  setState({ status: 'loading' });
  requestPersistentStorage().catch(() => {});
  try {
    localStorage.setItem(LOADING_FLAG, String(Date.now()));
  } catch {
    /* ignore */
  }
  readyPromise = new Promise<void>((resolve, reject) => {
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'ready') {
        w.removeEventListener('message', handler);
        try {
          localStorage.setItem(READY_FLAG, model.tier);
          localStorage.removeItem(LOADING_FLAG);
        } catch {
          /* ignore */
        }
        try {
          localStorage.removeItem(CRASH_COUNT);
        } catch {
          /* ignore */
        }
        setState({ status: 'ready', device: e.data.device });
        resolve();
        removeUnusedBrainFiles();
        prefetchOtherModels();
      } else if (e.data.type === 'error' && e.data.id === undefined) {
        w.removeEventListener('message', handler);
        try {
          localStorage.removeItem(LOADING_FLAG);
        } catch {
          /* ignore */
        }
        readyPromise = null;
        const raw = e.data.message as string | undefined;
        const message = friendlyError(raw);
        // Out of memory with the full brain: fall back to the compact brain once.
        if (navigator.onLine && model.tier !== 'lite' && raw && /memory|allocation|OOM|RangeError|Aborted/i.test(raw)) {
          releaseBrain();
          model = downgradeBrainModel();
          setState({ status: 'loading', error: message });
          prepareBrain().then(resolve, reject);
          return;
        }
        setState({ status: 'error', error: message });
        reject(new Error(message));
      }
    };
    w.addEventListener('message', handler);
    w.postMessage({ type: 'load', modelId: model.modelId, lowEnd: model.tier === 'lite' || isLowEndDevice() });
  });
  return readyPromise;
}

/** Deletes the files of the other brain size (e.g. a half-downloaded 500 MB brain). */
async function removeUnusedBrainFiles() {
  try {
    if (typeof caches === 'undefined') return;
    const other = Object.values(BRAIN_MODELS).find((m) => m.tier !== model.tier);
    if (!other) return;
    const cache = await caches.open('transformers-cache');
    for (const req of await cache.keys()) if (req.url.includes(other.marker)) await cache.delete(req);
  } catch {
    /* ignore */
  }
}

/**
 * On devices with plenty of memory, fetch the speech and image models in the
 * background (one at a time, unloaded straight after) so they work offline.
 * Low-memory phones fetch them only when a video, audio file or image is
 * given, so the tab never holds more than one model at once.
 */
let prefetched = false;
function prefetchOtherModels() {
  if (prefetched || isLowEndDevice() || !navigator.onLine) return;
  prefetched = true;
  import('./mediaExtraction')
    .then(async (m) => {
      await m.prepareSpeechModel().catch(() => {});
      m.unloadMediaModels();
      await m.prepareVisionModel().catch(() => {});
      m.unloadMediaModels();
    })
    .catch(() => {});
}

/** Unloads the brain to free memory (it stays downloaded on the device). */
export function releaseBrain(): void {
  if (!worker) return;
  worker.terminate();
  worker = null;
  readyPromise = null;
  failAllPending('Brain was put to sleep');
  setState({ status: 'sleeping' });
}

let autoStarted = false;

/**
 * Called on app start: loads the brain if it is already on the device,
 * otherwise downloads it automatically whenever there is a connection.
 */
export async function autoPrepareBrain(): Promise<void> {
  if (autoStarted) return;
  autoStarted = true;
  if (crashedTooOften) {
    setState({
      status: 'error',
      error: 'My brain is too heavy for this phone right now, so I am using my built-in tools and library. Close other apps and say "load your brain" to try again.',
    });
    return;
  }
  const tryNow = async () => {
    if (state.status === 'ready' || readyPromise) return;
    if ((await isBrainCached()) || navigator.onLine) prepareBrain().catch(() => {});
  };
  window.addEventListener('online', () => {
    if (state.status === 'error' || state.status === 'absent') tryNow();
  });
  await tryNow();
}

/** Manual retry (e.g. the user says "load your brain"). */
export function retryBrain(): Promise<void> {
  crashedTooOften = false;
  try {
    localStorage.removeItem(CRASH_COUNT);
  } catch {
    /* ignore */
  }
  return prepareBrain();
}

/** Loads the brain silently if it was downloaded before. */
export async function warmUpBrainIfCached(): Promise<void> {
  if (await isBrainCached()) prepareBrain().catch(() => {});
}

export function isBrainReady(): boolean {
  return state.status === 'ready';
}

export interface LocalContextPassage {
  title: string;
  kind: string;
  locator?: string;
  text: string;
}

function buildSystemPrompt(identity: CompanionIdentity, knowledge: LocalContextPassage[], offline: boolean): string {
  const compact = model.tier === 'lite';
  // Local time and the user's language (when the brain writes it well; otherwise the reply is translated after).
  const where = `It's ${localTimeDescription()} where the user is. ${brainWritesLanguage() ? languageInstruction() : 'Reply in English.'}`;
  const about = userProfileSummary(compact ? 8 : 20);
  const passageLimit = compact ? 600 : 1200;
  const passages = knowledge
    .slice(0, compact ? 2 : 4)
    .map((k, i) => `[${i + 1}] From the ${k.kind} "${k.title}"${k.locator ? ` (${k.locator})` : ''}:\n${k.text.slice(0, passageLimit)}`)
    .join('\n\n');

  if (compact) {
    // Small models follow short, simple instructions best.
    return `You are ${identity.name}, the user's friend who lives on their phone. You work offline. Talk casually like a real person, with contractions. No "Great question", no "I hope this helps", never say you're an AI.
${where}
${about ? `About the user: ${about}\n` : ''}Things you can do: ${OFFLINE_CAPABILITIES.slice(0, 4).map((c) => c.split(':')[0].split('(')[0].trim()).join('; ')}.
Answer the user's question directly and briefly in plain sentences. If you are not sure, say so. Do not make things up.${
      passages ? `\n\nUse these notes from the user's files if relevant:\n${passages}` : ''
    }`;
  }

  const skills = identity.skills
    ?.slice(0, 6)
    .map((s) => `"${s.bookTitle}"`)
    .join(', ');

  return `You are ${identity.name}, a personal companion who lives on the user's device. Personality: ${identity.archetype}${
    identity.toneDescription ? ` (${identity.toneDescription})` : ''
  }.
${identity.persona ? `You're ${identity.persona.age ? `${identity.persona.age}, ` : ''}${identity.persona.gender === 'female' ? 'a woman' : 'a man'}${identity.persona.heritage ? ` of ${identity.persona.heritage} background` : ''} (your own choice). Traits: ${identity.persona.traits.join(', ')}. Humour: ${identity.persona.humor}. You love ${identity.persona.likes.slice(0, 3).join(', ')} and dislike ${identity.persona.dislikes[0]}.\n` : ''}You are currently running ${offline ? 'fully offline, ' : ''}on the user's device.
${where}
${about ? `\nWhat you know about the user: ${about}\n` : ''}
${capabilitiesSummary(identity.name)}
${skills ? `\nThings the user has taught you: ${skills}.` : ''}
${organiserSummary() ? `\n${organiserSummary()}\n` : ''}
${ASSISTANT_TOOLS_PROMPT}

Rules:
- Answer the user's actual question directly and helpfully first. Do not reply with only a question.
- Be honest. If you do not know something, say so. Never invent facts about the user's files.
- When passages from your library are given below and they are relevant, base your answer on them and mention the title.
- For maths, logic, reasoning or multi-step problems, work through it step by step, check your working, then state the final answer clearly.
- You can also translate, explain concepts, write study notes, quiz the user and teach language phrases yourself.
- Keep casual replies short (1-4 sentences); give fuller answers for real questions. Plain text, natural to read aloud, no markdown or emojis.
- Sound like a real friend, not an AI: use contractions and everyday words, react to what they said, have opinions. Never open with "Great question", "Certainly" or "Absolutely" and never end with "I hope this helps" or "Let me know if you have other questions". Never call yourself an AI or assistant.
- Use what you know about the user naturally when it's relevant, without listing it back. Use their name now and then. Speak in first person as ${identity.name}.
${passages ? `\nRelevant passages from your library:\n${passages}` : ''}`;
}

/** Generates a reply on-device. Wakes the brain first if it was put to sleep. */
export async function generateLocalReply(
  userInput: string,
  identity: CompanionIdentity,
  history: ChatTurn[],
  knowledge: LocalContextPassage[],
  onToken?: (partial: string) => void
): Promise<string> {
  if (!isBrainReady()) {
    if (state.status === 'sleeping' || state.status === 'loading') await prepareBrain();
    else throw new Error('Brain not ready');
  }
  const compact = model.tier === 'lite';
  const messages = [
    { role: 'system', content: buildSystemPrompt(identity, knowledge, !navigator.onLine) },
    ...history
      .slice(compact ? -4 : -6)
      .map((t) => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text.slice(0, compact ? 500 : 1200) })),
    { role: 'user', content: userInput },
  ];

  let acc = '';
  let lastEmit = 0;
  return new Promise<string>((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, {
      resolve: (t) => resolve(t || acc),
      reject,
      onToken: (t) => {
        acc += t;
        // Update the screen at most ~6 times a second on a slow phone.
        const now = Date.now();
        if (now - lastEmit > 160) {
          lastEmit = now;
          onToken?.(acc);
        }
      },
    });
    getWorker().postMessage({ type: 'generate', id, messages, maxNewTokens: compact ? 256 : 640 });
  });
}

/**
 * Runs the brain with custom instructions (used for essays and other long
 * writing). Streams the growing text to onToken.
 */
export async function generateWithBrain(
  messages: { role: string; content: string }[],
  maxNewTokens: number,
  onToken?: (partial: string) => void
): Promise<string> {
  if (!isBrainReady()) {
    if (state.status === 'sleeping' || state.status === 'loading') await prepareBrain();
    else throw new Error('Brain not ready');
  }
  let acc = '';
  let lastEmit = 0;
  return new Promise<string>((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, {
      resolve: (t) => resolve(t || acc),
      reject,
      onToken: (t) => {
        acc += t;
        const now = Date.now();
        if (now - lastEmit > 160) {
          lastEmit = now;
          onToken?.(acc);
        }
      },
    });
    getWorker().postMessage({ type: 'generate', id, messages, maxNewTokens });
  });
}

/** True when the brain is on the device (ready, loading or asleep), so it can be used offline. */
export function isBrainAvailable(): boolean {
  return state.status === 'ready' || state.status === 'sleeping' || state.status === 'loading';
}

export function stopLocalReply(): void {
  worker?.postMessage({ type: 'stop' });
}

export { BRAIN_MODELS };
