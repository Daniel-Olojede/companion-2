/**
 * On-device knowledge library.
 *
 * Everything the companion learns from (books, PDFs, documents, video and
 * audio transcripts) is stored in the browser's IndexedDB so it stays on the
 * device, survives reloads and is fully usable with no internet connection.
 */

export type SourceKind = 'pdf' | 'document' | 'ebook' | 'text' | 'video' | 'audio' | 'subtitles' | 'web' | 'pasted' | 'spreadsheet' | 'image' | 'file';

export interface KnowledgeSource {
  id: string;
  title: string;
  kind: SourceKind;
  fileName?: string;
  addedAt: number;
  wordCount: number;
  summary: string[];
  keywords: string[];
  /** Optional details such as page count or media duration. */
  detail?: string;
}

export interface KnowledgeChunk {
  id: string;
  sourceId: string;
  index: number;
  text: string;
  /** Where in the source this came from, e.g. "page 12" or "00:14:05". */
  locator?: string;
}

const DB_NAME = 'companion-knowledge';
const DB_VERSION = 1;
const SOURCES = 'sources';
const CHUNKS = 'chunks';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available on this device'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SOURCES)) {
        db.createObjectStore(SOURCES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CHUNKS)) {
        const store = db.createObjectStore(CHUNKS, { keyPath: 'id' });
        store.createIndex('sourceId', 'sourceId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const listeners = new Set<() => void>();
export function onKnowledgeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  chunkCache = null;
  listeners.forEach((fn) => fn());
}

export async function saveKnowledge(source: KnowledgeSource, chunks: KnowledgeChunk[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([SOURCES, CHUNKS], 'readwrite');
  tx.objectStore(SOURCES).put(source);
  const chunkStore = tx.objectStore(CHUNKS);
  for (const c of chunks) chunkStore.put(c);
  await txDone(tx);
  notify();
}

export async function listSources(): Promise<KnowledgeSource[]> {
  try {
    const db = await openDb();
    const all = await promisify(db.transaction(SOURCES).objectStore(SOURCES).getAll());
    return (all as KnowledgeSource[]).sort((a, b) => b.addedAt - a.addedAt);
  } catch {
    return [];
  }
}

export async function getSource(id: string): Promise<KnowledgeSource | undefined> {
  const db = await openDb();
  return (await promisify(db.transaction(SOURCES).objectStore(SOURCES).get(id))) as KnowledgeSource | undefined;
}

export async function deleteSource(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([SOURCES, CHUNKS], 'readwrite');
  tx.objectStore(SOURCES).delete(id);
  const idx = tx.objectStore(CHUNKS).index('sourceId');
  const keys = await promisify(idx.getAllKeys(IDBKeyRange.only(id)));
  for (const k of keys) tx.objectStore(CHUNKS).delete(k);
  await txDone(tx);
  notify();
}

let chunkCache: KnowledgeChunk[] | null = null;

/** All chunks, cached in memory for fast offline search. */
export async function getAllChunks(): Promise<KnowledgeChunk[]> {
  if (chunkCache) return chunkCache;
  try {
    const db = await openDb();
    chunkCache = (await promisify(db.transaction(CHUNKS).objectStore(CHUNKS).getAll())) as KnowledgeChunk[];
  } catch {
    chunkCache = [];
  }
  return chunkCache;
}

export async function getChunksForSource(sourceId: string): Promise<KnowledgeChunk[]> {
  const db = await openDb();
  const idx = db.transaction(CHUNKS).objectStore(CHUNKS).index('sourceId');
  const rows = (await promisify(idx.getAll(IDBKeyRange.only(sourceId)))) as KnowledgeChunk[];
  return rows.sort((a, b) => a.index - b.index);
}

/** Ask the browser not to evict the library when storage runs low. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* best effort */
  }
}
