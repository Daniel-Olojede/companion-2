/**
 * Turns any file the user gives the companion into text it can learn from.
 * Runs entirely in the browser, so it works with no internet connection.
 *
 * Supported: PDF, Word (.docx), PowerPoint (.pptx), OpenDocument (.odt),
 * EPUB e-books, HTML, RTF, plain text/Markdown/CSV/JSON, subtitles (.srt/.vtt),
 * and any video or audio file the browser can decode (speech is transcribed
 * on-device).
 */
import type { SourceKind } from './knowledgeStore';
import type { TextSegment } from './learning';
import { isLowEndDevice } from './deviceProfile';
import { releaseBrain, warmUpBrainIfCached } from './localBrain';

export interface ExtractionProgress {
  stage: string;
  /** 0-100, or undefined when indeterminate. */
  percent?: number;
  /** Text recovered so far (used to show a live transcript). */
  preview?: string;
}

export interface ExtractedContent {
  title: string;
  kind: SourceKind;
  fileName: string;
  segments: TextSegment[];
  detail?: string;
  /** True when the user stopped a long transcription early. */
  partial?: boolean;
}

type ProgressFn = (p: ExtractionProgress) => void;

const TEXT_EXT = [
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'log', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env',
  'tex', 'bib', 'org', 'rst', 'adoc', 'asciidoc', 'textile', 'wiki', 'nfo', 'srt2', 'ics', 'vcf', 'eml', 'mbox', 'svg',
  // source code
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'rb', 'php', 'java', 'kt', 'kts', 'swift', 'go', 'rs', 'c', 'h', 'cc', 'cpp',
  'hpp', 'cs', 'fs', 'scala', 'dart', 'lua', 'pl', 'r', 'jl', 'm', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'graphql',
  'css', 'scss', 'sass', 'less', 'vue', 'svelte', 'astro', 'ipynb', 'gradle', 'dockerfile', 'makefile', 'proto',
];
const SHEET_EXT = ['xlsx', 'xlsm', 'ods', 'numbers'];
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico'];
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'ogv', '3gp', 'mpeg', 'mpg', 'wmv', 'flv'];
const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'weba', 'amr'];

/** Every file type is accepted; unknown formats fall back to extracting any readable text. */
export const ACCEPTED_FILE_TYPES = '*/*';

function ext(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

export function titleFromFileName(name: string): string {
  return name.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || name;
}

export function detectKind(file: File): SourceKind | 'unknown' {
  const e = ext(file.name);
  const type = file.type || '';
  if (e === 'pdf' || type === 'application/pdf') return 'pdf';
  if (e === 'epub') return 'ebook';
  if (['docx', 'pptx', 'odt', 'odp', 'rtf', 'html', 'htm', 'xhtml', 'mht'].includes(e)) return 'document';
  if (SHEET_EXT.includes(e)) return 'spreadsheet';
  if (e !== 'svg' && (IMAGE_EXT.includes(e) || type.startsWith('image/'))) return 'image';
  if (e === 'srt' || e === 'vtt') return 'subtitles';
  if (VIDEO_EXT.includes(e) || type.startsWith('video/')) return 'video';
  if (AUDIO_EXT.includes(e) || type.startsWith('audio/')) return 'audio';
  if (TEXT_EXT.includes(e) || type.startsWith('text/') || type === 'application/json') return 'text';
  return 'unknown';
}

export function isMediaFile(file: File): boolean {
  const k = detectKind(file);
  return k === 'video' || k === 'audio';
}

/**
 * On phones with little memory only one AI model can be loaded at a time, so
 * the brain is put to sleep while a video, audio or image model works, and
 * that model is unloaded again afterwards.
 */
export async function extractFromFile(file: File, onProgress: ProgressFn, signal?: AbortSignal): Promise<ExtractedContent> {
  const kind = detectKind(file);
  const usesModel = kind === 'video' || kind === 'audio' || kind === 'image';
  if (!usesModel || !isLowEndDevice()) return extractFromFileInner(file, onProgress, signal);
  releaseBrain();
  try {
    return await extractFromFileInner(file, onProgress, signal);
  } finally {
    unloadMediaModels();
    warmUpBrainIfCached();
  }
}

/** Frees the memory used by the speech and image models. */
export function unloadMediaModels(): void {
  resetWorker();
  visionWorker?.terminate();
  visionWorker = null;
}

async function extractFromFileInner(file: File, onProgress: ProgressFn, signal?: AbortSignal): Promise<ExtractedContent> {
  const kind = detectKind(file);
  const base = { title: titleFromFileName(file.name), fileName: file.name };
  const e = ext(file.name);

  switch (kind) {
    case 'pdf':
      return { ...base, kind, ...(await extractPdf(file, onProgress, signal)) };
    case 'ebook':
      onProgress({ stage: 'Opening e-book…' });
      return { ...base, kind, ...(await extractEpub(file, onProgress)) };
    case 'document':
      onProgress({ stage: 'Reading document…' });
      if (e === 'docx') return { ...base, kind, segments: [{ text: await extractDocx(file) }] };
      if (e === 'pptx') return { ...base, kind, ...(await extractPptx(file)) };
      if (e === 'odt' || e === 'odp') return { ...base, kind, segments: [{ text: await extractOdt(file) }] };
      if (e === 'rtf') return { ...base, kind, segments: [{ text: rtfToText(await file.text()) }] };
      return { ...base, kind, segments: [{ text: htmlToText(await file.text()) }] };
    case 'subtitles':
      onProgress({ stage: 'Reading subtitles…' });
      return { ...base, kind, segments: parseSubtitles(await file.text()) };
    case 'video':
    case 'audio':
      return { ...base, kind, ...(await transcribeMedia(file, onProgress, signal)) };
    case 'spreadsheet':
      onProgress({ stage: 'Reading spreadsheet…' });
      return { ...base, kind, ...(await extractSpreadsheet(file)) };
    case 'image':
      return { ...base, kind, ...(await extractImage(file, onProgress)) };
    case 'text':
      onProgress({ stage: 'Reading text…' });
      return { ...base, kind, segments: [{ text: await readText(file) }] };
    default:
      onProgress({ stage: 'Looking for readable content…' });
      return { ...base, ...(await extractAnything(file)) };
  }
}

// ---------------------------------------------------------------------------
// Universal fallback: any other file
// ---------------------------------------------------------------------------

function looksLikeText(sample: string): boolean {
  if (!sample.trim()) return false;
  const bad = sample.replace(/[\x20-\x7E\s -￼]/g, '').length + (sample.match(/�/g)?.length || 0);
  return bad / sample.length < 0.02;
}

/** Pulls runs of human-readable characters out of a binary file (like the Unix `strings` tool). */
function readableStrings(bytes: Uint8Array): string {
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes.length > 40_000_000 ? bytes.slice(0, 40_000_000) : bytes);
  const runs = decoded.match(/[\p{L}\p{N}\p{P}\p{Zs}]{6,}/gu) || [];
  return runs
    .map((r) => r.trim())
    .filter((r) => (r.match(/\p{L}{3,}/gu) || []).length >= 2)
    .join('\n');
}

async function extractAnything(file: File): Promise<{ kind: SourceKind; segments: TextSegment[]; detail?: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 4000));

  // Plain text with an unfamiliar extension
  if (looksLikeText(head)) {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    if (/^\s*</.test(text) && /<\/?(html|body|p|div)\b/i.test(text.slice(0, 3000))) {
      return { kind: 'document', segments: [{ text: htmlToText(text) }] };
    }
    return { kind: 'text', segments: [{ text }] };
  }

  // ZIP-based formats (Office, OpenDocument, archives): read every text/XML entry
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(bytes);
      const segments: TextSegment[] = [];
      for (const name of Object.keys(zip.files).sort()) {
        const entry = zip.files[name];
        if (entry.dir || segments.length > 400) continue;
        const e = ext(name);
        if (!['xml', 'html', 'htm', 'xhtml', ...TEXT_EXT].includes(e)) continue;
        const raw = await entry.async('string');
        const text = ['xml', 'html', 'htm', 'xhtml'].includes(e) ? decodeEntities(raw.replace(/<[^>]+>/g, ' ')) : raw;
        if (text.replace(/\s+/g, ' ').trim().length > 20) segments.push({ text, locator: name });
      }
      if (segments.length) return { kind: 'document', segments, detail: `${segments.length} parts read from archive` };
    } catch {
      /* not a readable zip, fall through */
    }
  }

  const strings = readableStrings(bytes);
  if (strings.split(/\s+/).length >= 15) {
    return { kind: 'file', segments: [{ text: strings }], detail: 'readable text recovered from file' };
  }

  const size = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
  return {
    kind: 'file',
    segments: [
      {
        text: `The user shared a file named "${file.name}" (${file.type || ext(file.name).toUpperCase() || 'unknown type'}, ${size}). It contains no human-readable text, so only its name and type are known.`,
      },
    ],
    detail: 'no readable text inside',
  };
}

// ---------------------------------------------------------------------------
// Spreadsheets (.xlsx, .ods)
// ---------------------------------------------------------------------------

async function extractSpreadsheet(file: File): Promise<{ segments: TextSegment[]; detail?: string }> {
  const e = ext(file.name);
  let zip: any;
  try {
    zip = await loadZip(file);
  } catch {
    const fallback = await extractAnything(file);
    return { segments: fallback.segments, detail: fallback.detail };
  }
  const segments: TextSegment[] = [];

  if (e === 'ods') {
    const xml = (await zip.file('content.xml')?.async('string')) || '';
    for (const table of xml.split(/<\/table:table>/)) {
      const name = table.match(/<table:table [^>]*table:name="([^"]+)"/)?.[1];
      const rows = table
        .split(/<\/table:table-row>/)
        .map((row: string) =>
          [...row.matchAll(/<table:table-cell[^>]*>([\s\S]*?)<\/table:table-cell>/g)]
            .map((c) => decodeEntities(c[1].replace(/<text:p[^>]*>/g, ' ').replace(/<[^>]+>/g, '')).trim())
            .join(' | ')
        )
        .filter((r: string) => r.replace(/[|\s]/g, ''));
      if (rows.length) segments.push({ text: rows.join('\n'), locator: name ? `sheet ${decodeEntities(name)}` : undefined });
    }
  } else {
    const shared = xmlText((await zip.file('xl/sharedStrings.xml')?.async('string')) || '', 'si');
    const workbook = (await zip.file('xl/workbook.xml')?.async('string')) || '';
    const sheetNames = [...workbook.matchAll(/<sheet\b[^>]*name="([^"]+)"/g)].map((m) => decodeEntities(m[1]));
    const sheets = Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort((a, b) => +a.match(/(\d+)\.xml$/)![1] - +b.match(/(\d+)\.xml$/)![1]);

    for (let i = 0; i < sheets.length; i++) {
      const xml: string = await zip.file(sheets[i])!.async('string');
      const rows: string[] = [];
      for (const row of xml.split(/<\/row>/)) {
        const cells: string[] = [];
        for (const c of row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const attrs = c[1];
          const inner = c[2] || '';
          const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
          let value = '';
          if (/t="s"/.test(attrs) && v !== undefined) value = shared[+v] || '';
          else if (/t="inlineStr"/.test(attrs)) value = xmlText(inner, 't').join('');
          else if (v !== undefined) value = decodeEntities(v);
          if (value.trim()) cells.push(value.trim());
        }
        if (cells.length) rows.push(cells.join(' | '));
        if (rows.length > 20000) break;
      }
      if (rows.length) segments.push({ text: rows.join('\n'), locator: `sheet ${sheetNames[i] || i + 1}` });
    }
  }
  if (!segments.length) {
    const fallback = await extractAnything(file);
    return { segments: fallback.segments, detail: fallback.detail };
  }
  return { segments, detail: `${segments.length} sheet${segments.length === 1 ? '' : 's'}` };
}

// ---------------------------------------------------------------------------
// Images: read text and describe them online, or caption them on-device offline
// ---------------------------------------------------------------------------

async function imageToJpeg(file: File, maxSide: number): Promise<{ blob: Blob; width: number; height: number } | null> {
  try {
    let source: CanvasImageSource;
    let w: number;
    let h: number;
    try {
      const bmp = await createImageBitmap(file);
      source = bmp;
      w = bmp.width;
      h = bmp.height;
    } catch {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      source = img;
      w = img.naturalWidth;
      h = img.naturalHeight;
    }
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? { blob, width: w, height: h } : null;
  } catch {
    return null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function describeImageOnline(jpeg: Blob, fileName: string): Promise<string | null> {
  if (!navigator.onLine) return null;
  try {
    const res = await fetch('/api/describe-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: await blobToBase64(jpeg), mimeType: 'image/jpeg', fileName }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.text === 'string' && data.text.trim() ? data.text.trim() : null;
  } catch {
    return null;
  }
}

let visionWorker: Worker | null = null;

/** Downloads the on-device image model ahead of time so images can be learned offline. */
export function prepareVisionModel(): Promise<void> {
  if (!visionWorker) {
    visionWorker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' });
  }
  const w = visionWorker;
  return new Promise((resolve, reject) => {
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'ready') {
        w.removeEventListener('message', handler);
        resolve();
      } else if (e.data.type === 'error' && e.data.id === 'load') {
        w.removeEventListener('message', handler);
        reject(new Error(e.data.message));
      }
    };
    w.addEventListener('message', handler);
    w.postMessage({ type: 'load' });
  });
}
let visionMsgId = 0;
function captionOnDevice(jpeg: Blob, onProgress: ProgressFn): Promise<string> {
  if (!visionWorker) {
    visionWorker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' });
  }
  const w = visionWorker;
  const id = ++visionMsgId;
  return new Promise((resolve, reject) => {
    const handler = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'load-progress' && m.total > 0) {
        const pct = Math.min(100, Math.round((m.loaded / m.total) * 100));
        onProgress({
          stage: `Downloading image model (one time only): ${(m.loaded / 1048576).toFixed(0)} / ${(m.total / 1048576).toFixed(0)} MB`,
          percent: pct,
        });
      } else if (m.id === id && m.type === 'result') {
        w.removeEventListener('message', handler);
        resolve(m.text);
      } else if (m.id === id && m.type === 'error') {
        w.removeEventListener('message', handler);
        reject(new Error(m.message));
      }
    };
    w.addEventListener('message', handler);
    w.postMessage({ type: 'caption', id, image: jpeg });
  });
}

async function extractImage(file: File, onProgress: ProgressFn): Promise<{ segments: TextSegment[]; detail?: string }> {
  onProgress({ stage: 'Looking at the image…' });
  const jpeg = await imageToJpeg(file, 1600);
  if (!jpeg) {
    return {
      segments: [{ text: `The user shared an image named "${file.name}", but this device cannot open its format to look at it.` }],
      detail: 'image format not viewable on this device',
    };
  }
  const dims = `${jpeg.width}×${jpeg.height}`;

  onProgress({ stage: 'Reading text and details in the image…' });
  const online = await describeImageOnline(jpeg.blob, file.name);
  if (online) return { segments: [{ text: online }], detail: `${dims} image, read online` };

  onProgress({ stage: 'Describing the image on-device…' });
  try {
    const small = (await imageToJpeg(file, 512))?.blob || jpeg.blob;
    const caption = await captionOnDevice(small, onProgress);
    return {
      segments: [{ text: `Image "${file.name}" (${dims}). What it shows: ${caption.replace(/\s+/g, ' ').trim()}.` }],
      detail: `${dims} image, described on-device`,
    };
  } catch {
    if (!navigator.onLine) {
      throw new Error('To learn from images offline I need my image model. Connect to the internet once and add any image to download it.');
    }
    throw new Error(`I couldn't look at "${file.name}" right now. Please try again.`);
  }
}

export interface ScanResult {
  /** What the photo shows. */
  caption: string;
  /** Text read from the photo (may be empty). */
  text: string;
  source: 'online' | 'on-device';
}

/**
 * Downloads the on-device vision model to storage without loading it into
 * memory, so scanning works offline later. Safe to run next to the brain.
 */
export function downloadVisionModel(): Promise<void> {
  const w = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<void>((resolve, reject) => {
    w.onmessage = (e) => {
      if (e.data.type === 'downloaded') resolve();
      else if (e.data.type === 'error') reject(new Error(e.data.message));
      else return;
      w.terminate();
    };
    w.postMessage({ type: 'download' });
  });
}

/**
 * Looks at a photo from the camera or gallery: reads the text in it and
 * describes what it shows. Uses the cloud when online (more accurate) and
 * the on-device vision model otherwise.
 */
export async function scanImage(image: Blob, onProgress: ProgressFn = () => {}): Promise<ScanResult> {
  const file = image instanceof File ? image : new File([image], 'scan.jpg', { type: image.type || 'image/jpeg' });
  const jpeg = await imageToJpeg(file, 1600);
  if (!jpeg) throw new Error("I couldn't open that picture. Try taking it again.");

  onProgress({ stage: 'Looking closely…' });
  const online = await describeImageOnline(jpeg.blob, 'camera scan');
  if (online) {
    const m = online.match(/TEXT IN IMAGE:\s*([\s\S]*?)\s*DESCRIPTION:\s*([\s\S]*)$/i);
    const text = m ? m[1].trim() : '';
    return {
      caption: m ? m[2].trim() : online,
      text: /^"?none"?\.?$/i.test(text) ? '' : text,
      source: 'online',
    };
  }

  // Low-memory phones: rest the brain while the eyes work, then wake it again.
  const lowEnd = isLowEndDevice();
  if (lowEnd) releaseBrain();
  try {
    const small = (await imageToJpeg(file, 768))?.blob || jpeg.blob;
    if (!visionWorker) {
      visionWorker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module' });
    }
    const w = visionWorker;
    const id = ++visionMsgId;
    const r = await new Promise<{ caption: string; text: string }>((resolve, reject) => {
      const handler = (e: MessageEvent) => {
        const m = e.data;
        if (m.type === 'load-progress' && m.total > 0) {
          onProgress({ stage: 'Getting my eyes ready…', percent: Math.min(100, Math.round((m.loaded / m.total) * 100)) });
        } else if (m.id === id && m.type === 'result') {
          w.removeEventListener('message', handler);
          resolve({ caption: m.caption || '', text: m.text || '' });
        } else if (m.id === id && m.type === 'error') {
          w.removeEventListener('message', handler);
          reject(new Error(m.message));
        }
      };
      w.addEventListener('message', handler);
      w.postMessage({ type: 'scan', id, image: small });
    });
    return { ...r, source: 'on-device' };
  } catch (err) {
    if (!navigator.onLine) {
      throw new Error("My eyes haven't finished downloading yet, so I can't scan offline right now. They'll be ready after I've been online for a bit.");
    }
    throw err;
  } finally {
    if (lowEnd) {
      unloadMediaModels();
      warmUpBrainIfCached();
    }
  }
}

async function readText(file: File): Promise<string> {
  const text = await file.text();
  if (ext(file.name) === 'json') {
    try {
      return jsonToText(JSON.parse(text));
    } catch {
      return text;
    }
  }
  return text;
}

function jsonToText(value: unknown, depth = 0): string {
  if (depth > 12 || value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((v) => jsonToText(v, depth + 1)).filter(Boolean).join('\n');
  return Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => {
      const inner = jsonToText(v, depth + 1);
      return inner ? `${k}: ${inner}` : '';
    })
    .filter(Boolean)
    .join('\n');
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

async function extractPdf(file: File, onProgress: ProgressFn, signal?: AbortSignal) {
  onProgress({ stage: 'Opening PDF…' });
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;
  const pageCount = doc.numPages;
  const segments: TextSegment[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      if (signal?.aborted) break;
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = '';
      for (const item of content.items as any[]) {
        if (typeof item.str !== 'string') continue;
        text += item.str;
        text += item.hasEOL ? '\n' : item.str.endsWith(' ') ? '' : ' ';
      }
      if (text.trim()) segments.push({ text, locator: `page ${i}` });
      page.cleanup();
      onProgress({ stage: `Reading page ${i} of ${doc.numPages}…`, percent: Math.round((i / doc.numPages) * 100) });
    }
  } finally {
    loadingTask.destroy();
  }
  if (!segments.length) {
    throw new Error('This PDF has no selectable text (it looks like scanned images), so there are no words for me to read.');
  }
  return { segments, detail: `${pageCount} pages`, partial: signal?.aborted || undefined };
}

// ---------------------------------------------------------------------------
// Office / e-book formats
// ---------------------------------------------------------------------------

async function extractDocx(file: File): Promise<string> {
  const mod: any = await import('mammoth/mammoth.browser.js');
  const mammoth = mod.default || mod;
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return result.value || '';
}

async function loadZip(file: File) {
  const JSZip = (await import('jszip')).default;
  return JSZip.loadAsync(await file.arrayBuffer());
}

function xmlText(xml: string, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(decodeEntities(m[1].replace(/<[^>]+>/g, '')));
  return out;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

async function extractPptx(file: File) {
  const zip = await loadZip(file);
  const slides = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => +a.match(/(\d+)\.xml$/)![1] - +b.match(/(\d+)\.xml$/)![1]);
  const segments: TextSegment[] = [];
  for (let i = 0; i < slides.length; i++) {
    const xml = await zip.file(slides[i])!.async('string');
    const paragraphs = xml.split(/<\/a:p>/).map((p) => xmlText(p, 'a:t').join('')).filter((t) => t.trim());
    const text = paragraphs.map((p) => (/[.!?]$/.test(p.trim()) ? p : `${p}.`)).join(' ');
    if (text.trim()) segments.push({ text, locator: `slide ${i + 1}` });
  }
  return { segments, detail: `${slides.length} slides` };
}

async function extractOdt(file: File): Promise<string> {
  const zip = await loadZip(file);
  const xml = (await zip.file('content.xml')?.async('string')) || '';
  return xml
    .replace(/<text:(p|h)[^>]*>/g, '\n')
    .replace(/<text:tab\/>/g, ' ')
    .replace(/<text:s[^>]*\/>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map(decodeEntities)
    .join('\n');
}

async function extractEpub(file: File, onProgress: ProgressFn) {
  const zip = await loadZip(file);
  const container = (await zip.file('META-INF/container.xml')?.async('string')) || '';
  const opfPath = container.match(/full-path="([^"]+)"/)?.[1] || Object.keys(zip.files).find((n) => n.endsWith('.opf'));
  const segments: TextSegment[] = [];
  let chapterFiles: string[] = [];

  if (opfPath) {
    const opf = (await zip.file(opfPath)?.async('string')) || '';
    const baseDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const manifest = new Map<string, string>();
    for (const m of opf.matchAll(/<item\b[^>]*>/g)) {
      const id = m[0].match(/\bid="([^"]+)"/)?.[1];
      const href = m[0].match(/\bhref="([^"]+)"/)?.[1];
      if (id && href) manifest.set(id, baseDir + decodeURIComponent(href));
    }
    chapterFiles = [...opf.matchAll(/<itemref\b[^>]*idref="([^"]+)"/g)]
      .map((m) => manifest.get(m[1]))
      .filter((p): p is string => !!p && !!zip.file(p));
  }
  if (!chapterFiles.length) {
    chapterFiles = Object.keys(zip.files).filter((n) => /\.x?html?$/i.test(n)).sort();
  }

  for (let i = 0; i < chapterFiles.length; i++) {
    const html = await zip.file(chapterFiles[i])!.async('string');
    const text = htmlToText(html);
    if (text.trim()) segments.push({ text, locator: `chapter ${segments.length + 1}` });
    onProgress({ stage: `Reading chapter ${i + 1} of ${chapterFiles.length}…`, percent: Math.round(((i + 1) / chapterFiles.length) * 100) });
  }
  return { segments, detail: `${segments.length} chapters` };
}

function htmlToText(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript,nav').forEach((el) => el.remove());
    doc.querySelectorAll('p,div,br,li,h1,h2,h3,h4,h5,h6,tr,section,article').forEach((el) => el.append('\n'));
    return doc.body?.textContent || '';
  }
  return decodeEntities(html.replace(/<[^>]+>/g, ' '));
}

function rtfToText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode(+n < 0 ? +n + 65536 : +n))
    .replace(/\{\\\*[^{}]*\}/g, '')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '');
}

// ---------------------------------------------------------------------------
// Subtitles
// ---------------------------------------------------------------------------

export function parseSubtitles(raw: string): TextSegment[] {
  const blocks = raw.replace(/\r/g, '').replace(/^WEBVTT[^\n]*\n/, '').split(/\n{2,}/);
  const segments: TextSegment[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;
    const start = timeLine.split('-->')[0].trim().replace(',', '.');
    const text = lines
      .slice(lines.indexOf(timeLine) + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\{\\[^}]+\}/g, '')
      .trim();
    if (!text) continue;
    const prev = segments[segments.length - 1];
    if (prev && prev.text.endsWith(text)) continue; // de-duplicate rolling captions
    segments.push({ text: /[.!?…"]$/.test(text) ? text : `${text}.`, locator: start.split('.')[0].replace(/^00:/, '') });
  }
  return mergeTimedSegments(segments, 45);
}

/** Groups short timed captions into ~45 second blocks so passages read naturally. */
function mergeTimedSegments(segments: TextSegment[], seconds: number): TextSegment[] {
  const toSec = (loc?: string) => {
    if (!loc) return 0;
    return loc.split(':').reduce((acc, part) => acc * 60 + (parseFloat(part) || 0), 0);
  };
  const out: TextSegment[] = [];
  let current: TextSegment | null = null;
  let startSec = 0;
  for (const s of segments) {
    const t = toSec(s.locator);
    if (!current || t - startSec >= seconds) {
      current = { text: s.text, locator: s.locator };
      startSec = t;
      out.push(current);
    } else {
      current.text += ` ${s.text}`;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Video & audio (on-device speech recognition)
// ---------------------------------------------------------------------------

const SAMPLE_RATE = 16000;
const WINDOW_SECONDS = 30;
const MAX_MEDIA_BYTES = 1.5 * 1024 * 1024 * 1024;
const SPEECH_MODEL_MARKER = 'whisper-base';

let worker: Worker | null = null;
let msgId = 0;
const pending = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
let loadListeners: ((loaded: number, total: number) => void)[] = [];
let readyPromise: Promise<void> | null = null;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/transcriber.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'load-progress') loadListeners.forEach((fn) => fn(m.loaded, m.total));
    if (m.type === 'result') {
      pending.get(m.id)?.resolve(m.text);
      pending.delete(m.id);
    }
    if (m.type === 'error') {
      if (m.id !== undefined && pending.has(m.id)) {
        pending.get(m.id)!.reject(new Error(m.message));
        pending.delete(m.id);
      }
    }
  };
  return worker;
}

function resetWorker() {
  worker?.terminate();
  worker = null;
  readyPromise = null;
  pending.forEach((p) => p.reject(new DOMException('Stopped', 'AbortError')));
  pending.clear();
}

/** Downloads (once) and loads the on-device speech model. */
export function prepareSpeechModel(onProgress?: (percent: number, loadedMB: number, totalMB: number) => void): Promise<void> {
  const listener = (loaded: number, total: number) => {
    if (total > 0) onProgress?.(Math.min(100, Math.round((loaded / total) * 100)), loaded / 1048576, total / 1048576);
  };
  loadListeners.push(listener);
  if (!readyPromise) {
    const w = getWorker();
    readyPromise = new Promise<void>((resolve, reject) => {
      const handler = (e: MessageEvent) => {
        if (e.data.type === 'ready') {
          w.removeEventListener('message', handler);
          try {
            localStorage.setItem('companion_speech_model_ready', '1');
          } catch {
            /* ignore */
          }
          resolve();
        } else if (e.data.type === 'error' && e.data.id === undefined) {
          w.removeEventListener('message', handler);
          readyPromise = null;
          reject(new Error(e.data.message));
        }
      };
      w.addEventListener('message', handler);
      w.postMessage({ type: 'load' });
    });
  }
  return readyPromise.finally(() => {
    loadListeners = loadListeners.filter((l) => l !== listener);
  });
}

/** Whether the speech model is already stored on this device for offline use. */
export async function isSpeechModelCached(): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    return keys.some((k) => k.url.includes(SPEECH_MODEL_MARKER) && k.url.includes('.onnx'));
  } catch {
    return localStorage.getItem('companion_speech_model_ready') === '1';
  }
}

function transcribeWindow(audio: Float32Array, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    const onAbort = () => resetWorker();
    signal?.addEventListener('abort', onAbort, { once: true });
    pending.set(id, {
      resolve: (t) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(t);
      },
      reject: (e) => {
        signal?.removeEventListener('abort', onAbort);
        reject(e);
      },
    });
    getWorker().postMessage({ type: 'transcribe', id, audio }, [audio.buffer]);
  });
}

async function decodeToMono16k(file: File): Promise<Float32Array> {
  const Ctx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) throw new Error('This browser cannot decode audio.');
  const ctx = new Ctx({ sampleRate: SAMPLE_RATE });
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0).slice();
    const out = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) out[i] += data[i] / buffer.numberOfChannels;
    }
    return out;
  } finally {
    ctx.close().catch(() => {});
  }
}

function formatTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function isSilent(samples: Float32Array): boolean {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 8) sum += samples[i] * samples[i];
  return Math.sqrt(sum / (samples.length / 8)) < 0.004;
}

async function transcribeMedia(file: File, onProgress: ProgressFn, signal?: AbortSignal) {
  if (file.size > MAX_MEDIA_BYTES) {
    throw new Error(
      `"${file.name}" is too large to process on this device (${(file.size / 1073741824).toFixed(1)} GB). Add its subtitle file (.srt or .vtt) instead, or use a shorter clip.`
    );
  }

  const cached = await isSpeechModelCached();
  onProgress({ stage: cached ? 'Loading on-device speech model…' : 'Downloading speech model (one time only)…', percent: 0 });
  try {
    await prepareSpeechModel((percent, loaded, total) =>
      onProgress({ stage: `Downloading speech model (one time only): ${loaded.toFixed(0)} / ${total.toFixed(0)} MB`, percent })
    );
  } catch (err: any) {
    if (!navigator.onLine) {
      throw new Error('The speech model hasn\'t been downloaded to this device yet. Connect once and tap "Prepare offline video learning", or add a subtitle file instead.');
    }
    throw err;
  }

  onProgress({ stage: 'Extracting the soundtrack…' });
  let audio: Float32Array;
  try {
    audio = await decodeToMono16k(file);
  } catch {
    throw new Error(
      `I couldn't read the soundtrack of "${file.name}" on this device. Try an MP4, WebM, MP3, M4A or WAV file, or add its subtitle file (.srt or .vtt).`
    );
  }

  const duration = audio.length / SAMPLE_RATE;
  const windowSize = WINDOW_SECONDS * SAMPLE_RATE;
  const total = Math.ceil(audio.length / windowSize);
  const segments: TextSegment[] = [];
  const started = Date.now();
  let partial = false;
  let heardSeconds = 0;

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      partial = true;
      break;
    }
    const startSample = i * windowSize;
    const slice = audio.slice(startSample, Math.min(audio.length, startSample + windowSize));
    if (!isSilent(slice)) {
      let text = '';
      try {
        text = await transcribeWindow(slice, signal);
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal?.aborted) {
          partial = true;
          break;
        }
        throw err;
      }
      const cleaned = text.replace(/\[(?:music|applause|laughter|silence|blank_audio)[^\]]*\]|\((?:music|applause|laughter)[^)]*\)|♪/gi, ' ').trim();
      if (cleaned && !/^(?:you|thank you\.?|\.+)$/i.test(cleaned)) {
        segments.push({ text: cleaned, locator: formatTime(startSample / SAMPLE_RATE) });
      }
    }
    const done = i + 1;
    heardSeconds = Math.min(duration, done * WINDOW_SECONDS);
    const elapsed = (Date.now() - started) / 1000;
    const remaining = Math.max(0, Math.round((elapsed / done) * (total - done)));
    onProgress({
      stage: `Listening and transcribing ${formatTime(Math.min(duration, done * WINDOW_SECONDS))} of ${formatTime(duration)}` +
        (done < total ? ` (about ${remaining > 90 ? `${Math.round(remaining / 60)} min` : `${remaining}s`} left)` : ''),
      percent: Math.round((done / total) * 100),
      preview: segments.slice(-3).map((s) => s.text).join(' '),
    });
  }

  if (!segments.length) {
    throw new Error(
      partial
        ? 'Stopped before any speech was heard.'
        : `I couldn't hear any speech in "${file.name}". If it has subtitles, add the .srt or .vtt file instead.`
    );
  }
  return {
    segments,
    detail: partial ? `first ${formatTime(heardSeconds)} of ${formatTime(duration)} transcribed` : `${formatTime(duration)} transcribed`,
    partial: partial || undefined,
  };
}
