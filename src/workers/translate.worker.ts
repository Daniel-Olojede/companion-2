/// <reference lib="webworker" />
/**
 * Offline translation worker. Runs small neural translation models
 * (Helsinki-NLP OPUS-MT, ~110 MB per language pack) on the phone. Each pack is
 * streamed straight into on-device storage the first time it is needed, then
 * works with no internet.
 */
import { pipeline, env, Tensor } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;
const onnx = (env as any).backends?.onnx;
if (onnx?.wasm) onnx.wasm.numThreads = 1;

const CACHE_NAME = 'transformers-cache';
const FILES = [
  'config.json',
  'generation_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];
const url = (model: string, f: string) => `https://huggingface.co/${model}/resolve/main/${f}`;

const loaded = new Map<string, Promise<any>>();

async function isCached(model: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(CACHE_NAME);
  for (const f of FILES) if (!(await cache.match(url(model, f)))) return false;
  return true;
}

/** Streams each file to disk chunk by chunk so the download barely uses RAM. */
async function download(model: string, id: number): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(CACHE_NAME);
  const missing: string[] = [];
  for (const f of FILES) if (!(await cache.match(url(model, f)))) missing.push(f);
  if (!missing.length) return;
  if (!self.navigator.onLine) {
    throw new Error('OFFLINE_NOT_DOWNLOADED');
  }
  const sizes = await Promise.all(
    missing.map(async (f) => {
      try {
        const h = await fetch(url(model, f), { method: 'HEAD' });
        return Number(h.headers.get('x-linked-size') || h.headers.get('content-length') || 0);
      } catch {
        return 0;
      }
    })
  );
  const total = sizes.reduce((a, b) => a + b, 0);
  try {
    const est = await (self.navigator as any).storage?.estimate?.();
    if (est?.quota && total && est.quota - (est.usage || 0) < total * 1.1) {
      throw new Error(
        `Not enough free storage for this language pack: it needs about ${Math.ceil(total / 1048576)} MB.`
      );
    }
  } catch (err: any) {
    if (err?.message?.startsWith('Not enough')) throw err;
  }
  let done = 0;
  let last = 0;
  for (let i = 0; i < missing.length; i++) {
    const f = missing[i];
    const res = await fetch(url(model, f));
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, c) {
        done += chunk.byteLength;
        const now = Date.now();
        if (now - last > 300) {
          last = now;
          self.postMessage({ type: 'progress', id, loaded: done, total: Math.max(total, done) });
        }
        c.enqueue(chunk);
      },
    });
    const headers = new Headers(res.headers);
    if (sizes[i]) headers.set('content-length', String(sizes[i]));
    await cache.put(url(model, f), new Response(res.body.pipeThrough(counter), { status: 200, headers }));
  }
}

function load(model: string, id: number): Promise<any> {
  let p = loaded.get(model);
  if (!p) {
    p = (async () => {
      await download(model, id);
      return (pipeline as any)('translation', model, { device: 'wasm', dtype: 'q8' });
    })().catch((err) => {
      loaded.delete(model);
      throw err;
    });
    loaded.set(model, p);
  }
  return p;
}

/** Splits long text into sentence-sized pieces the model handles well. */
function chunks(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    const sentences = line.match(/[^.!?。！？]+[.!?。！？]*\s*/g) || [line];
    let buf = '';
    for (const s of sentences) {
      if ((buf + s).length > 300 && buf) {
        out.push(buf.trim());
        buf = '';
      }
      buf += s;
    }
    if (buf.trim()) out.push(buf.trim());
    out.push('\n');
  }
  out.pop();
  return out;
}

/**
 * Multilingual packs need a target-language tag (e.g. >>yor<<) in front of
 * the text. The tokenizer splits the tag up if it is sent as text, so the
 * tag's token id is inserted directly and the model is run by hand.
 */
async function translateOne(translator: any, text: string, tag?: string): Promise<string> {
  if (!tag) {
    const out = await translator(text, { max_new_tokens: 256 });
    return String(out?.[0]?.translation_text ?? '').trim();
  }
  const tok = translator.tokenizer;
  const tagId = tok.convert_tokens_to_ids([tag])[0];
  if (tagId === undefined || tagId === tok.unk_token_id) throw new Error(`Language tag ${tag} is not supported`);
  const enc = tok(text);
  const ids = [BigInt(tagId), ...Array.from(enc.input_ids.data as BigInt64Array)];
  const input_ids = new Tensor('int64', BigInt64Array.from(ids), [1, ids.length]);
  const attention_mask = new Tensor('int64', BigInt64Array.from(ids.map(() => 1n)), [1, ids.length]);
  const out = await translator.model.generate({ input_ids, attention_mask, max_new_tokens: 256 });
  return String(tok.decode(out[0], { skip_special_tokens: true })).trim();
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'status') {
      self.postMessage({ type: 'status', id: m.id, cached: await isCached(m.model) });
      return;
    }
    if (m.type === 'download') {
      await download(m.model, m.id);
      self.postMessage({ type: 'done', id: m.id });
      return;
    }
    if (m.type === 'unload') {
      const p = loaded.get(m.model);
      loaded.delete(m.model);
      p?.then((t) => t?.dispose?.()).catch(() => {});
      return;
    }
    if (m.type === 'translate') {
      const translator = await load(m.model, m.id);
      const parts = chunks(m.text);
      const results: string[] = [];
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part === '\n') {
          results.push('\n');
          continue;
        }
        results.push(await translateOne(translator, part, m.prefix));
        self.postMessage({ type: 'step', id: m.id, done: i + 1, total: parts.length });
      }
      const text = results.join(' ').replace(/ ?\n ?/g, '\n').trim();
      self.postMessage({ type: 'result', id: m.id, text });
    }
  } catch (err: any) {
    self.postMessage({ type: 'error', id: m?.id, message: err?.message || String(err) });
  }
};
