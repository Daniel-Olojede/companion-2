/**
 * Main-thread controller for the on-device language model ("offline brain").
 * Lets the companion genuinely think and answer with no internet connection.
 */
import { CompanionIdentity } from '../types';
import type { ChatTurn } from './companionChat';
import { capabilitiesSummary } from './capabilities';

const MODEL_MARKER = 'Qwen2.5-0.5B-Instruct';
const READY_FLAG = 'companion_brain_ready';
export const BRAIN_DOWNLOAD_MB = 500;

export type BrainStatus = 'absent' | 'downloading' | 'loading' | 'ready' | 'error';

export interface BrainState {
  status: BrainStatus;
  percent?: number;
  loadedMB?: number;
  totalMB?: number;
  error?: string;
  device?: string;
}

let state: BrainState = { status: 'absent' };
const listeners = new Set<(s: BrainState) => void>();
let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let msgId = 0;
const pending = new Map<
  number,
  { resolve: (t: string) => void; reject: (e: Error) => void; onToken?: (t: string) => void }
>();

function setState(next: BrainState) {
  state = next;
  listeners.forEach((fn) => fn(state));
}

export function getBrainState(): BrainState {
  return state;
}

export function onBrainChange(fn: (s: BrainState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/llm.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'load-progress' && m.total > 0) {
      const percent = Math.min(100, Math.round((m.loaded / m.total) * 100));
      setState({
        status: percent >= 100 ? 'loading' : 'downloading',
        percent,
        loadedMB: m.loaded / 1048576,
        totalMB: m.total / 1048576,
      });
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

/** True if the model files are already stored on this device. */
export async function isBrainCached(): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return localStorage.getItem(READY_FLAG) === '1';
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    return keys.some((k) => k.url.includes(MODEL_MARKER) && k.url.includes('.onnx'));
  } catch {
    return localStorage.getItem(READY_FLAG) === '1';
  }
}

/** Downloads (first time only) and loads the on-device brain. */
export function prepareBrain(): Promise<void> {
  if (readyPromise) return readyPromise;
  const w = getWorker();
  setState({ status: 'loading' });
  readyPromise = new Promise<void>((resolve, reject) => {
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'ready') {
        w.removeEventListener('message', handler);
        try {
          localStorage.setItem(READY_FLAG, '1');
        } catch {
          /* ignore */
        }
        setState({ status: 'ready', device: e.data.device });
        resolve();
      } else if (e.data.type === 'error' && e.data.id === undefined) {
        w.removeEventListener('message', handler);
        readyPromise = null;
        const message = !navigator.onLine
          ? 'Connect to the internet once to download my on-device brain.'
          : e.data.message || 'Could not load the on-device brain.';
        setState({ status: 'error', error: message });
        reject(new Error(message));
      }
    };
    w.addEventListener('message', handler);
    w.postMessage({ type: 'load' });
  });
  return readyPromise;
}

/** Loads the brain silently on start-up if it was downloaded before. */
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
  const skills = identity.skills
    ?.slice(0, 6)
    .map((s) => `"${s.bookTitle}"`)
    .join(', ');
  const passages = knowledge
    .map((k, i) => `[${i + 1}] From the ${k.kind} "${k.title}"${k.locator ? ` (${k.locator})` : ''}:\n${k.text.slice(0, 1200)}`)
    .join('\n\n');

  return `You are ${identity.name}, a personal companion who lives on the user's device. Personality: ${identity.archetype}${
    identity.toneDescription ? ` (${identity.toneDescription})` : ''
  }.
You are currently running ${offline ? 'fully offline, ' : ''}on the user's device.

${capabilitiesSummary(identity.name)}
${skills ? `\nThings the user has taught you: ${skills}.` : ''}

Rules:
- Answer the user's actual question directly and helpfully first. Do not reply with only a question.
- Be honest. If you do not know something, say so. Never invent facts about the user's files.
- When passages from your library are given below and they are relevant, base your answer on them and mention the title.
- For maths, logic, reasoning or multi-step problems, work through it step by step, check your working, then state the final answer clearly.
- You can also translate, explain concepts, write study notes, quiz the user and teach language phrases yourself.
- Keep casual replies short (1-4 sentences); give fuller, structured answers for real questions. Plain text, natural to read aloud. Speak in first person as ${identity.name}.
${passages ? `\nRelevant passages from your library:\n${passages}` : ''}`;
}

/** Generates a reply on-device. Rejects if the brain isn't loaded. */
export async function generateLocalReply(
  userInput: string,
  identity: CompanionIdentity,
  history: ChatTurn[],
  knowledge: LocalContextPassage[],
  onToken?: (partial: string) => void
): Promise<string> {
  if (!isBrainReady()) throw new Error('Brain not ready');
  const messages = [
    { role: 'system', content: buildSystemPrompt(identity, knowledge, !navigator.onLine) },
    ...history.slice(-6).map((t) => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text.slice(0, 1200) })),
    { role: 'user', content: userInput },
  ];

  let acc = '';
  return new Promise<string>((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, {
      resolve: (t) => resolve(t || acc),
      reject,
      onToken: (t) => {
        acc += t;
        onToken?.(acc);
      },
    });
    getWorker().postMessage({ type: 'generate', id, messages, maxNewTokens: 640 });
  });
}
