/// <reference lib="webworker" />
/**
 * On-device vision worker ("eyes"). Uses Florence-2, a small vision model
 * that can both describe what it sees in detail and read the text in a photo
 * (OCR), entirely offline once it has been downloaded (~230 MB, one time).
 *
 * Messages:
 *  - { type: 'download' }  stream the files to on-disk storage only (no RAM)
 *  - { type: 'load' }      download if needed and load into memory
 *  - { type: 'caption', id, image }  -> combined description + text
 *  - { type: 'scan', id, image }     -> { caption, text }
 */
import { Florence2ForConditionalGeneration, AutoProcessor, RawImage, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = 'onnx-community/Florence-2-base-ft';
const HF = 'https://huggingface.co';
const CACHE_NAME = 'transformers-cache';
// Session file -> precision. Kept small so it fits on budget phones.
const DTYPE = {
  embed_tokens: 'q8',
  vision_encoder: 'q8',
  encoder_model: 'q4',
  decoder_model_merged: 'q4',
} as const;
const SUFFIX: Record<string, string> = { q8: '_quantized', q4: '_q4' };
const FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  ...Object.entries(DTYPE).map(([f, d]) => `onnx/${f}${SUFFIX[d]}.onnx`),
];
const fileUrl = (f: string) => `${HF}/${MODEL_ID}/resolve/main/${f}`;

/** Streams any missing files straight to disk, so memory use stays tiny. */
async function downloadToStorage(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(CACHE_NAME);
  const missing: string[] = [];
  for (const f of FILES) if (!(await cache.match(fileUrl(f)))) missing.push(f);
  if (!missing.length) return;
  let loaded = 0;
  let lastPost = 0;
  for (const f of missing) {
    const res = await fetch(fileUrl(f));
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}) for ${f}`);
    const total = Number(res.headers.get('content-length') || 0);
    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        const now = Date.now();
        if (now - lastPost > 400) {
          lastPost = now;
          self.postMessage({ type: 'load-progress', loaded, total: Math.max(loaded, 230 * 1048576) });
        }
        controller.enqueue(chunk);
      },
    });
    const headers = new Headers(res.headers);
    if (total) headers.set('content-length', String(total));
    await cache.put(fileUrl(f), new Response(res.body.pipeThrough(counter), { status: 200, headers }));
  }
}

let ready: Promise<{ model: any; processor: any }> | null = null;

function load() {
  if (!ready) {
    ready = (async () => {
      try {
        await downloadToStorage();
      } catch (err) {
        if (!self.navigator.onLine) throw err;
        console.warn('[eyes] streaming download failed, using default loader', err);
      }
      const onnx = (env as any).backends?.onnx;
      if (onnx?.wasm) onnx.wasm.numThreads = 1;
      const model = await (Florence2ForConditionalGeneration as any).from_pretrained(MODEL_ID, { dtype: DTYPE, device: 'wasm' });
      const processor = await (AutoProcessor as any).from_pretrained(MODEL_ID);
      return { model, processor };
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

async function runTask(image: any, task: string, maxTokens: number): Promise<string> {
  const { model, processor } = await load();
  const prompts = processor.construct_prompts(task);
  const textInputs = processor.tokenizer(prompts);
  const visionInputs = await processor(image);
  const ids = await model.generate({ ...textInputs, ...visionInputs, max_new_tokens: maxTokens });
  const raw = processor.batch_decode(ids, { skip_special_tokens: false })[0];
  const result = processor.post_process_generation(raw, task, image.size);
  const out = result?.[task];
  return String(typeof out === 'string' ? out : '').replace(/<\/?s>|<pad>/g, '').trim();
}

async function scan(blob: Blob) {
  const image = await RawImage.fromBlob(blob);
  const caption = await runTask(image, '<MORE_DETAILED_CAPTION>', 96);
  const text = await runTask(image, '<OCR>', 256);
  return { caption, text: text.length >= 2 ? text : '' };
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'download') {
      await downloadToStorage();
      self.postMessage({ type: 'downloaded' });
    } else if (msg.type === 'load') {
      await load();
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'caption') {
      const r = await scan(msg.image as Blob);
      const text = `${r.caption || 'an image'}${r.text ? ` Text in the image: "${r.text}"` : ''}`;
      self.postMessage({ type: 'result', id: msg.id, text });
    } else if (msg.type === 'scan') {
      const r = await scan(msg.image as Blob);
      self.postMessage({ type: 'result', id: msg.id, ...r });
    }
  } catch (err: any) {
    const id = msg.type === 'load' || msg.type === 'download' ? 'load' : msg.id;
    self.postMessage({ type: 'error', id, message: err?.message || String(err) });
  }
};
