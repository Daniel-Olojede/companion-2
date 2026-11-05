/**
 * Offline learning engine.
 *
 * Turns raw text (from books, PDFs, documents, or transcribed video/audio)
 * into knowledge the companion can actually use: a short summary, key
 * concepts, searchable passages, and a derived skill. All processing runs
 * locally in the browser with no network access.
 */
import { BookSkill } from '../types';
import {
  KnowledgeChunk,
  KnowledgeSource,
  SourceKind,
  getAllChunks,
  getChunksForSource,
  listSources,
  requestPersistentStorage,
  saveKnowledge,
} from './knowledgeStore';

const STOPWORDS = new Set(
  `a about above after again against all am an and any are aren't as at be because been before being below between both but by
can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't
have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is
isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out
over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then
there there's these they they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll
we're we've were weren't what what's when when's where where's which while who who's whom why why's with won't would wouldn't you
you'd you'll you're you've your yours yourself yourselves also just like get got one two three may might must shall will can
said say says yes yeah okay ok oh uh um gonna wanna really thing things know think going go come came well right now even much
many every however thus therefore within without upon whether yet still back way make made us let put take took see seen
tell told want need new old good great first last long little own other another something anything nothing everything
someone anyone everyone page chapter figure table`.split(/\s+/)
);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [])
    .map((t) => t.replace(/['’]s$/, '').replace(/^[-']+|[-']+$/g, ''))
    .filter(Boolean);
}

function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => t.length > 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
}

/** Very light stemming so "learning", "learned" and "learns" match. */
function stem(t: string): string {
  return t
    .replace(/(ies)$/, 'y')
    .replace(/(ing|edly|ed|ly|es|s)$/, '')
    .slice(0, 12);
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?。！？])\s+(?=[\p{Lu}\p{N}"'“(\[])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .replace(/-\n(?=\p{Ll})/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export interface TextAnalysis {
  keywords: string[];
  summary: string[];
  wordCount: number;
}

/** Extracts key concepts and the most representative sentences from text. */
export function analyzeText(text: string, maxKeywords = 8, maxSummary = 3): TextAnalysis {
  const wordCount = countWords(text);
  // Cap the analysed text so very long books stay fast on phones.
  const sample = text.length > 600_000 ? text.slice(0, 600_000) : text;
  const tokens = contentTokens(sample);

  const freq = new Map<string, number>();
  const display = new Map<string, Map<string, number>>();
  for (const t of tokens) {
    const s = stem(t);
    freq.set(s, (freq.get(s) || 0) + 1);
    const forms = display.get(s) || new Map<string, number>();
    forms.set(t, (forms.get(t) || 0) + 1);
    display.set(s, forms);
  }

  // Two-word phrases that repeat are usually the real concepts ("natural selection").
  const words = tokenize(sample);
  const bigrams = new Map<string, number>();
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i];
    const b = words[i + 1];
    if (a.length < 3 || b.length < 3 || STOPWORDS.has(a) || STOPWORDS.has(b) || /^\d+$/.test(a) || /^\d+$/.test(b)) continue;
    const key = `${a} ${b}`;
    bigrams.set(key, (bigrams.get(key) || 0) + 1);
  }

  const bestForm = (s: string) => {
    const forms = display.get(s);
    if (!forms) return s;
    return [...forms.entries()].sort((x, y) => y[1] - x[1])[0][0];
  };

  const phraseCandidates = [...bigrams.entries()]
    .filter(([, n]) => n >= Math.max(2, Math.round(tokens.length / 4000)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.ceil(maxKeywords / 2))
    .map(([p, n]) => ({ term: p, score: n * 2.2 }));

  const singleCandidates = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords * 2)
    .map(([s, n]) => ({ term: bestForm(s), score: n }));

  const keywords: string[] = [];
  for (const { term } of [...phraseCandidates, ...singleCandidates].sort((a, b) => b.score - a.score)) {
    if (keywords.length >= maxKeywords) break;
    const covered = keywords.some((k) => k.includes(term) || term.includes(k));
    if (!covered) keywords.push(term);
  }

  // Score sentences by how many important terms they contain.
  const sentences = splitSentences(sample).filter((s) => {
    const n = countWords(s);
    return n >= 6 && n <= 60;
  });
  const topStems = new Map([...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60));
  const scored = sentences.slice(0, 6000).map((s, i) => {
    const toks = contentTokens(s).map(stem);
    const uniq = new Set(toks);
    let score = 0;
    uniq.forEach((t) => {
      score += topStems.get(t) || 0;
    });
    score = score / Math.sqrt(Math.max(4, toks.length));
    // Opening sentences of a work tend to state its subject.
    if (i < 5) score *= 1.25;
    return { s, i, score };
  });
  const summary = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSummary)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);

  if (summary.length === 0 && text.trim()) {
    summary.push(text.trim().slice(0, 240) + (text.trim().length > 240 ? '…' : ''));
  }

  return { keywords: keywords.map(titleCase), summary, wordCount };
}

function titleCase(s: string): string {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export interface TextSegment {
  text: string;
  locator?: string;
}

/** Splits text into ~150 word passages that respect sentence boundaries. */
function chunkSegments(segments: TextSegment[], targetWords = 150): { text: string; locator?: string }[] {
  const out: { text: string; locator?: string }[] = [];
  let buf: string[] = [];
  let bufWords = 0;
  let bufLocator: string | undefined;

  const flush = () => {
    if (buf.length) out.push({ text: buf.join(' '), locator: bufLocator });
    buf = [];
    bufWords = 0;
    bufLocator = undefined;
  };

  for (const seg of segments) {
    for (const sentence of splitSentences(seg.text)) {
      const n = countWords(sentence);
      if (bufWords > 0 && bufWords + n > targetWords) flush();
      if (bufLocator === undefined) bufLocator = seg.locator;
      buf.push(sentence);
      bufWords += n;
    }
  }
  flush();
  return out;
}

const KIND_LABEL: Record<SourceKind, string> = {
  pdf: 'PDF',
  document: 'document',
  ebook: 'e-book',
  text: 'text',
  video: 'video',
  audio: 'audio recording',
  subtitles: 'subtitles',
  web: 'web research',
  pasted: 'passage',
  spreadsheet: 'spreadsheet',
  image: 'image',
  file: 'file',
};

export function kindLabel(kind: SourceKind): string {
  return KIND_LABEL[kind] || 'source';
}

export interface LearnInput {
  title: string;
  kind: SourceKind;
  text?: string;
  segments?: TextSegment[];
  fileName?: string;
  detail?: string;
}

export interface LearnResult {
  source: KnowledgeSource;
  skill: BookSkill;
  critique: string;
}

/** Derives a skill (name, concepts, signature insight) from analysed text. */
export function deriveSkill(title: string, kind: SourceKind, analysis: TextAnalysis, sourceId?: string): BookSkill {
  const lead = analysis.keywords[0] || title.slice(0, 24);
  const second = analysis.keywords[1];
  const skillName = second ? `${lead} & ${second}` : `${lead} Mastery`;
  const insight =
    analysis.summary[0] ||
    `Distilled ${analysis.wordCount.toLocaleString()} words of "${title}" into working knowledge.`;

  return {
    id: `skill-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    bookTitle: title,
    skillName: skillName.length > 48 ? `${skillName.slice(0, 45)}…` : skillName,
    description: `Learned from the ${kindLabel(kind)} "${title}" (${analysis.wordCount.toLocaleString()} words absorbed).`,
    learnedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    extractedConcepts: analysis.keywords.slice(0, 5).length ? analysis.keywords.slice(0, 5) : ['Pattern Extraction'],
    signatureInsight: insight.length > 280 ? `${insight.slice(0, 277)}…` : insight,
    sourceId,
    sourceKind: kind,
  };
}

/** Analyses text, stores it in the on-device library and returns the new skill. */
export async function learnFromText(input: LearnInput): Promise<LearnResult> {
  const segments: TextSegment[] =
    input.segments && input.segments.length
      ? input.segments.map((s) => ({ ...s, text: normalizeText(s.text) }))
      : [{ text: normalizeText(input.text || '') }];
  const fullText = segments.map((s) => s.text).join('\n\n');
  if (!fullText.trim()) throw new Error('No readable text was found to learn from.');

  const analysis = analyzeText(fullText);
  const id = `src-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  const source: KnowledgeSource = {
    id,
    title: input.title,
    kind: input.kind,
    fileName: input.fileName,
    addedAt: Date.now(),
    wordCount: analysis.wordCount,
    summary: analysis.summary,
    keywords: analysis.keywords,
    detail: input.detail,
  };

  const chunks: KnowledgeChunk[] = chunkSegments(segments).map((c, i) => ({
    id: `${id}-${i}`,
    sourceId: id,
    index: i,
    text: c.text,
    locator: c.locator,
  }));

  await saveKnowledge(source, chunks);
  requestPersistentStorage();

  const skill = deriveSkill(input.title, input.kind, analysis, id);
  const label = kindLabel(input.kind);
  const conceptList = analysis.keywords.slice(0, 3).join(', ');
  const critique =
    `I've finished taking in the ${label} "${input.title}". ` +
    (analysis.summary[0] ? `What stood out most: "${analysis.summary[0]}" ` : '') +
    (conceptList ? `The key ideas are ${conceptList}. ` : '') +
    `It's all in my memory now, so ask me anything about it, even offline.`;

  return { source, skill, critique };
}

// ---------------------------------------------------------------------------
// Retrieval
// ---------------------------------------------------------------------------

export interface KnowledgeHit {
  chunk: KnowledgeChunk;
  source: KnowledgeSource;
  score: number;
}

/** BM25 search over every passage the companion has learned. */
export async function searchKnowledge(query: string, limit = 4): Promise<KnowledgeHit[]> {
  const qTerms = [...new Set(contentTokens(query).map(stem))];
  if (qTerms.length === 0) return [];

  const [chunks, sources] = await Promise.all([getAllChunks(), listSources()]);
  if (chunks.length === 0) return [];
  const sourceById = new Map(sources.map((s) => [s.id, s]));

  const N = chunks.length;
  const tokenized = chunks.map((c) => contentTokens(c.text).map(stem));
  const avgLen = tokenized.reduce((a, t) => a + t.length, 0) / N || 1;
  const df = new Map<string, number>();
  for (const q of qTerms) {
    let n = 0;
    for (const toks of tokenized) if (toks.includes(q)) n++;
    df.set(q, n);
  }

  const k1 = 1.4;
  const b = 0.75;
  const hits: KnowledgeHit[] = [];
  for (let i = 0; i < N; i++) {
    const toks = tokenized[i];
    let score = 0;
    let matched = 0;
    for (const q of qTerms) {
      const n = df.get(q) || 0;
      if (!n) continue;
      let tf = 0;
      for (const t of toks) if (t === q) tf++;
      if (!tf) continue;
      matched++;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * toks.length) / avgLen)));
    }
    if (!matched) continue;
    // Reward passages that cover more of the question.
    score *= 0.6 + 0.4 * (matched / qTerms.length);
    const source = sourceById.get(chunks[i].sourceId);
    if (source) hits.push({ chunk: chunks[i], source, score });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Picks the sentences from retrieved passages that best answer the question. */
function bestSentences(query: string, hits: KnowledgeHit[], max = 3): { text: string; source: KnowledgeSource; locator?: string }[] {
  const qTerms = new Set(contentTokens(query).map(stem));
  const candidates: { text: string; source: KnowledgeSource; locator?: string; score: number; order: number }[] = [];
  hits.forEach((h, hi) => {
    splitSentences(h.chunk.text).forEach((s, si) => {
      const toks = contentTokens(s).map(stem);
      let overlap = 0;
      new Set(toks).forEach((t) => {
        if (qTerms.has(t)) overlap++;
      });
      if (!overlap) return;
      candidates.push({
        text: s,
        source: h.source,
        locator: h.chunk.locator,
        score: overlap / Math.sqrt(Math.max(5, toks.length)) + h.score * 0.05,
        order: hi * 1000 + si,
      });
    });
  });
  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .sort((a, b) => a.order - b.order);
}

/** Minimum BM25 score for a passage to count as genuinely relevant. */
const RELEVANCE_THRESHOLD = 1.2;

export interface KnowledgeAnswer {
  response: string;
  sourceTitles: string[];
}

/** Builds a fully offline answer from the library, or null if nothing relevant was learned. */
export async function answerFromKnowledge(query: string): Promise<KnowledgeAnswer | null> {
  const sourceAnswer = await answerAboutSource(query);
  if (sourceAnswer) return sourceAnswer;

  const hits = (await searchKnowledge(query, 4)).filter((h) => h.score >= RELEVANCE_THRESHOLD);
  if (!hits.length) return null;
  const picks = bestSentences(query, hits, 3);
  if (!picks.length) return null;

  const titles = [...new Set(picks.map((p) => p.source.title))];
  const where = (p: { source: KnowledgeSource; locator?: string }) =>
    p.locator ? `"${p.source.title}" (${p.locator})` : `"${p.source.title}"`;

  const intro =
    titles.length === 1
      ? `From what I learned in ${where(picks[0])}: `
      : `Pulling together what I learned from ${titles.map((t) => `"${t}"`).join(' and ')}: `;
  const body = picks.map((p) => p.text).join(' ');
  return { response: `${intro}${body}`, sourceTitles: titles };
}

/** Handles "what did you learn from X", "summarize X", "what is X about". */
async function answerAboutSource(query: string): Promise<KnowledgeAnswer | null> {
  const m = query.match(
    /(?:what did you (?:learn|get|take away) from|summari[sz]e|sum up|what (?:is|was) (?:the (?:book|video|movie|film|pdf|document) )?|tell me about|what happened in)\s+["“']?(.+?)["”']?\s*(?:about)?\s*[?.!]*$/i
  );
  if (!m) return null;
  const target = m[1].toLowerCase().replace(/^the\s+/, '').trim();
  if (target.length < 3) return null;

  const sources = await listSources();
  const source = sources.find((s) => {
    const t = s.title.toLowerCase();
    return t === target || t.includes(target) || (target.includes(t) && t.length > 3);
  });
  if (!source) return null;

  const chunks = await getChunksForSource(source.id);
  const opener = chunks[0]?.text ? splitSentences(chunks[0].text).slice(0, 1).join(' ') : '';
  const summary = source.summary.length ? source.summary.join(' ') : opener;
  const concepts = source.keywords.slice(0, 5).join(', ');
  return {
    response:
      `Here's what I took from the ${kindLabel(source.kind)} "${source.title}": ${summary}` +
      (concepts ? ` The main ideas running through it are ${concepts}.` : '') +
      ` Ask me about any part of it and I'll find the exact passage.`,
    sourceTitles: [source.title],
  };
}

/** Relevant passages to send to the online AI so it can answer from what was learned. */
export async function getKnowledgeContext(query: string, maxChars = 3500): Promise<{ title: string; kind: string; locator?: string; text: string }[]> {
  const hits = (await searchKnowledge(query, 5)).filter((h) => h.score >= RELEVANCE_THRESHOLD * 0.8);
  const out: { title: string; kind: string; locator?: string; text: string }[] = [];
  let used = 0;
  for (const h of hits) {
    if (used + h.chunk.text.length > maxChars) break;
    out.push({ title: h.source.title, kind: kindLabel(h.source.kind), locator: h.chunk.locator, text: h.chunk.text });
    used += h.chunk.text.length;
  }
  return out;
}
