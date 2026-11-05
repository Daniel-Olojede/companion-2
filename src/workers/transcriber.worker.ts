/// <reference lib="webworker" />
/**
 * On-device speech-to-text worker (Whisper).
 *
 * The model and its runtime are downloaded once and kept in the browser's
 * cache, after which videos and audio are transcribed fully offline.
 */
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

export const SPEECH_MODEL_ID = 'onnx-community/whisper-base';

type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<any>;
let transcriberPromise: Promise<Transcriber> | null = null;

function load(): Promise<Transcriber> {
  if (!transcriberPromise) {
    const files = new Map<string, { loaded: number; total: number }>();
    transcriberPromise = (pipeline as any)('automatic-speech-recognition', SPEECH_MODEL_ID, {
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
      transcriberPromise = null;
      throw err;
    }) as Promise<Transcriber>;
  }
  return transcriberPromise!;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      await load();
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'transcribe') {
      const transcriber = await load();
      const options: Record<string, unknown> = { task: 'transcribe' };
      if (msg.language) options.language = msg.language;
      const out = await transcriber(msg.audio as Float32Array, options);
      const text = (Array.isArray(out) ? out.map((o: any) => o.text).join(' ') : out?.text || '').trim();
      self.postMessage({ type: 'result', id: msg.id, text });
    }
  } catch (err: any) {
    self.postMessage({ type: 'error', id: msg?.id, message: err?.message || String(err) });
  }
};
