/// <reference lib="webworker" />
/**
 * On-device language model worker ("offline brain").
 *
 * Runs a small instruction-tuned model (Qwen2.5 0.5B) entirely in the browser.
 * It is downloaded once and kept in the browser cache, after which the
 * companion can genuinely think and converse with no internet connection.
 * Uses WebGPU when the device supports it, otherwise WebAssembly.
 */
import { pipeline, env, TextStreamer, InterruptableStoppingCriteria } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

export const BRAIN_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

type Generator = any;
let generatorPromise: Promise<Generator> | null = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
const stopping = new InterruptableStoppingCriteria();

async function hasWebGPU(): Promise<boolean> {
  try {
    const gpu = (self.navigator as any).gpu;
    if (!gpu) return false;
    const adapter = await gpu.requestAdapter();
    return !!adapter;
  } catch {
    return false;
  }
}

function load(): Promise<Generator> {
  if (!generatorPromise) {
    generatorPromise = (async () => {
      const files = new Map<string, { loaded: number; total: number }>();
      const progress_callback = (p: any) => {
        if (p?.status === 'progress' && p.file) {
          files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
          let loaded = 0;
          let total = 0;
          files.forEach((f) => {
            loaded += f.loaded;
            total += f.total;
          });
          self.postMessage({ type: 'load-progress', loaded, total });
        }
      };

      if (await hasWebGPU()) {
        try {
          const gen = await (pipeline as any)('text-generation', BRAIN_MODEL_ID, {
            device: 'webgpu',
            dtype: 'q4f16',
            progress_callback,
          });
          activeDevice = 'webgpu';
          return gen;
        } catch (err) {
          console.warn('[brain] WebGPU unavailable, falling back to WebAssembly', err);
          files.clear();
        }
      }
      const gen = await (pipeline as any)('text-generation', BRAIN_MODEL_ID, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback,
      });
      activeDevice = 'wasm';
      return gen;
    })().catch((err: unknown) => {
      generatorPromise = null;
      throw err;
    });
  }
  return generatorPromise!;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      await load();
      self.postMessage({ type: 'ready', device: activeDevice });
    } else if (msg.type === 'stop') {
      stopping.interrupt();
    } else if (msg.type === 'generate') {
      const generator = await load();
      stopping.reset();
      let streamed = '';
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => {
          streamed += text;
          self.postMessage({ type: 'token', id: msg.id, text });
        },
      });
      const output = await generator(msg.messages, {
        max_new_tokens: msg.maxNewTokens ?? 384,
        do_sample: true,
        temperature: 0.3,
        top_p: 0.9,
        repetition_penalty: 1.1,
        return_full_text: false,
        streamer,
        stopping_criteria: stopping,
      });
      let text = streamed;
      const generated = output?.[0]?.generated_text;
      if (typeof generated === 'string' && generated.trim()) text = generated;
      else if (Array.isArray(generated)) text = generated[generated.length - 1]?.content ?? streamed;
      self.postMessage({ type: 'result', id: msg.id, text: String(text).trim() });
    }
  } catch (err: any) {
    self.postMessage({ type: 'error', id: msg?.id, message: err?.message || String(err) });
  }
};
