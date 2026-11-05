/// <reference lib="webworker" />
/**
 * On-device language model worker ("offline brain").
 *
 * Runs a small instruction-tuned model entirely in the browser: a compact
 * SmolLM2 135M on phones with little memory, Qwen2.5 0.5B elsewhere.
 * It is downloaded once and kept in the browser cache, after which the
 * companion can genuinely think and converse with no internet connection.
 * Uses WebGPU when the device supports it, otherwise WebAssembly.
 */
import { pipeline, env, TextStreamer, InterruptableStoppingCriteria } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

type Generator = any;
let generatorPromise: Promise<Generator> | null = null;
let modelId = 'HuggingFaceTB/SmolLM2-135M-Instruct';
let lowEnd = true;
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

const CACHE_NAME = 'transformers-cache';
const HF = 'https://huggingface.co';
const SUPPORT_FILES = ['config.json', 'generation_config.json', 'tokenizer.json', 'tokenizer_config.json'];

const fileUrl = (file: string) => `${HF}/${modelId}/resolve/main/${file}`;

/**
 * Downloads the model straight to the phone's storage (ROM), never into RAM.
 *
 * Normally the AI library collects the entire file in memory while it
 * downloads and only then copies it to storage, which can need two to three
 * times the model's size in RAM and crashes phones with little memory. Here
 * each file is streamed chunk by chunk from the network into the browser's
 * on-disk Cache Storage, so memory use stays at a few kilobytes however big
 * the file is. Interrupted downloads restart only the unfinished files.
 */
async function downloadToStorage(weightsFile: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(CACHE_NAME);
  const files = [...SUPPORT_FILES, weightsFile];

  const missing: string[] = [];
  for (const f of files) if (!(await cache.match(fileUrl(f)))) missing.push(f);
  if (!missing.length) return;

  // Find the sizes first so progress is accurate and free space can be checked.
  const sizes = new Map<string, number>();
  await Promise.all(
    missing.map(async (f) => {
      try {
        const head = await fetch(fileUrl(f), { method: 'HEAD' });
        const len = Number(head.headers.get('x-linked-size') || head.headers.get('content-length') || 0);
        if (len) sizes.set(f, len);
      } catch {
        /* size unknown */
      }
    })
  );
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);

  try {
    const est = await (self.navigator as any).storage?.estimate?.();
    if (est?.quota && total && est.quota - (est.usage || 0) < total * 1.1) {
      const needMB = Math.ceil((total * 1.1) / 1048576);
      const freeMB = Math.floor((est.quota - (est.usage || 0)) / 1048576);
      throw new Error(
        `Not enough free storage on this phone for my brain: it needs about ${needMB} MB but only ${freeMB} MB is available. Free up some space and say "load your brain".`
      );
    }
  } catch (err: any) {
    if (err?.message?.startsWith('Not enough free storage')) throw err;
  }

  let loaded = 0;
  let lastPost = 0;
  const report = (force = false) => {
    const now = Date.now();
    if (!force && now - lastPost < 300) return;
    lastPost = now;
    self.postMessage({ type: 'load-progress', loaded, total: Math.max(total, loaded) });
  };

  // Small files first, the big weights file last, one at a time.
  missing.sort((a, b) => (sizes.get(a) || 0) - (sizes.get(b) || 0));
  for (const f of missing) {
    const res = await fetch(fileUrl(f));
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}) for ${f}`);
    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        report();
        controller.enqueue(chunk);
      },
    });
    const headers = new Headers(res.headers);
    const size = sizes.get(f) || Number(res.headers.get('content-length') || 0);
    if (size) headers.set('content-length', String(size));
    // cache.put consumes the stream and writes it to disk as it arrives.
    await cache.put(fileUrl(f), new Response(res.body.pipeThrough(counter), { status: 200, headers }));
  }
  report(true);
}

function load(): Promise<Generator> {
  if (!generatorPromise) {
    generatorPromise = (async () => {
      const files = new Map<string, { loaded: number; total: number }>();
      // Once the files are on disk, loading them is not a download: don't report it as one.
      let forwardProgress = false;
      const progress_callback = (p: any) => {
        if (forwardProgress && p?.status === 'progress' && p.file) {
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

      // One thread keeps memory use down on budget phones.
      const onnx = (env as any).backends?.onnx;
      if (lowEnd && onnx?.wasm) onnx.wasm.numThreads = 1;

      const useGpu = !lowEnd && (await hasWebGPU());
      try {
        await downloadToStorage(useGpu ? 'onnx/model_q4f16.onnx' : 'onnx/model_quantized.onnx');
      } catch (err: any) {
        if (err?.message?.startsWith('Not enough free storage')) throw err;
        if (!self.navigator.onLine) throw err;
        // Fall back to the library's own downloader.
        console.warn('[brain] streaming download failed, using default loader', err);
        forwardProgress = true;
      }
      self.postMessage({ type: 'load-stage', stage: 'loading' });

      // Low-end phone GPUs are unreliable with WebGPU, so they use WebAssembly.
      if (useGpu) {
        try {
          const gen = await (pipeline as any)('text-generation', modelId, {
            device: 'webgpu',
            dtype: 'q4f16',
            progress_callback,
          });
          activeDevice = 'webgpu';
          return gen;
        } catch (err) {
          console.warn('[brain] WebGPU unavailable, falling back to WebAssembly', err);
          files.clear();
          forwardProgress = true;
        }
      }
      const gen = await (pipeline as any)('text-generation', modelId, {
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
      if (msg.modelId) modelId = msg.modelId;
      if (typeof msg.lowEnd === 'boolean') lowEnd = msg.lowEnd;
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
        max_new_tokens: msg.maxNewTokens ?? 320,
        do_sample: true,
        temperature: 0.3,
        top_p: 0.9,
        repetition_penalty: lowEnd ? 1.2 : 1.1,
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
