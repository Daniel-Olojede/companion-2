/// <reference lib="webworker" />
/**
 * On-device image captioning worker. Downloaded once (~250 MB), then lets the
 * companion describe images it is given with no internet connection.
 */
import { pipeline, env, RawImage } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

const VISION_MODEL_ID = 'Xenova/vit-gpt2-image-captioning';
let captionerPromise: Promise<any> | null = null;

function load(): Promise<any> {
  if (!captionerPromise) {
    const files = new Map<string, { loaded: number; total: number }>();
    captionerPromise = (pipeline as any)('image-to-text', VISION_MODEL_ID, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (p: any) => {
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
      },
    }).catch((err: unknown) => {
      captionerPromise = null;
      throw err;
    });
  }
  return captionerPromise!;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'load') {
    try {
      await load();
      self.postMessage({ type: 'ready' });
    } catch (err: any) {
      self.postMessage({ type: 'error', id: 'load', message: err?.message || String(err) });
    }
    return;
  }
  if (msg.type !== 'caption') return;
  try {
    const captioner = await load();
    const image = await RawImage.fromBlob(msg.image as Blob);
    const out = await captioner(image, { max_new_tokens: 40 });
    const text = Array.isArray(out) ? out[0]?.generated_text : out?.generated_text;
    self.postMessage({ type: 'result', id: msg.id, text: String(text || 'an image').trim() });
  } catch (err: any) {
    self.postMessage({ type: 'error', id: msg.id, message: err?.message || String(err) });
  }
};
