/**
 * Offline text scanner (OCR). Reads printed text from a camera photo with no
 * internet, using Tesseract running on the phone. The engine and English
 * language data are served from this site (/ocr/) and cached on the device
 * the first time they are used, so later scans work completely offline.
 */
import { isLowEndDevice } from './deviceProfile';

type TessWorker = import('tesseract.js').Worker;

let workerPromise: Promise<TessWorker> | null = null;
let progressFn: ((pct: number, stage: string) => void) | null = null;
const READY_FLAG = 'companion_ocr_ready';

function base(): string {
  return `${location.origin}/ocr`;
}

function getWorker(): Promise<TessWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      const w = await createWorker('eng', 1 /* LSTM only */, {
        workerPath: `${base()}/worker.min.js`,
        corePath: `${base()}/core`,
        langPath: `${base()}/lang`,
        gzip: false,
        workerBlobURL: false,
        cacheMethod: 'write',
        logger: (m) => {
          if (!progressFn) return;
          const stage =
            m.status === 'recognizing text'
              ? 'Reading the text…'
              : /load|initializ/i.test(m.status)
                ? 'Getting the scanner ready…'
                : m.status;
          progressFn(Math.round((m.progress || 0) * 100), stage);
        },
      });
      try {
        localStorage.setItem(READY_FLAG, '1');
      } catch {
        /* ignore */
      }
      return w;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

/** True once the scanner has been used (or pre-downloaded) on this device. */
export function isOcrReady(): boolean {
  try {
    return localStorage.getItem(READY_FLAG) === '1';
  } catch {
    return false;
  }
}

/** Downsizes a photo so OCR is fast and light on memory on budget phones. */
async function prepareImage(image: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(image);
    const max = isLowEndDevice() ? 1600 : 2200;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale >= 1) {
      bmp.close?.();
      return image;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b || image), 'image/jpeg', 0.92));
  } catch {
    return image;
  }
}

export interface OcrResult {
  text: string;
  confidence: number;
}

/** Reads the text in a photo, fully on-device. */
export async function readTextFromImage(
  image: Blob,
  onProgress?: (pct: number, stage: string) => void
): Promise<OcrResult> {
  progressFn = onProgress || null;
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(await prepareImage(image));
    const text = (data.text || '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { text, confidence: data.confidence || 0 };
  } finally {
    progressFn = null;
    // Budget phones: free the scanner's memory straight away.
    if (isLowEndDevice()) releaseOcr();
  }
}

export function releaseOcr(): void {
  const p = workerPromise;
  workerPromise = null;
  p?.then((w) => w.terminate()).catch(() => {});
}

/** Quietly downloads the scanner while online so the first offline scan works. */
export async function prefetchOcr(): Promise<void> {
  if (isOcrReady() || !navigator.onLine) return;
  try {
    await getWorker();
  } catch (err) {
    console.warn('[ocr] prefetch failed', err);
  } finally {
    releaseOcr();
  }
}
