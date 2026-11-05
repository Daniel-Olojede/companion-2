import React, { useRef, useState } from 'react';
import { BookOpen, Upload, Sparkles, X, Smartphone, Loader2 } from 'lucide-react';
import { ACCEPTED_FILE_TYPES, extractFromFile, ExtractedContent } from '../services/mediaExtraction';

interface BookIngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIngest: (title: string, content: string, inBackground?: boolean, extracted?: ExtractedContent) => void;
  companionName: string;
}

const PRESET_CLASSICS = [
  {
    title: 'Meditations (Marcus Aurelius)',
    excerpt: 'When you wake up in the morning, tell yourself: The people I deal with today will be meddling, ungrateful, arrogant, dishonest, jealous, and surly. They are like this because they cannot distinguish good from evil. But I have seen the beauty of good, and the ugliness of evil, and have recognized that the wrongdoer has a nature related to my own.'
  },
  {
    title: 'Beyond Good and Evil (Friedrich Nietzsche)',
    excerpt: 'He who fights with monsters might take care lest he thereby become a monster. And if you gaze for long into an abyss, the abyss gazes also into you. The degree and kind of a man’s sexuality reach up into the ultimate pinnacle of his spirit.'
  },
  {
    title: 'The Myth of Sisyphus (Albert Camus)',
    excerpt: 'There is but one truly serious philosophical problem, and that is suicide. Judging whether life is or is not worth living amounts to answering the fundamental question of philosophy. One must imagine Sisyphus happy.'
  },
  {
    title: 'Cybernetic Epistemology & Automata (Norbert Wiener)',
    excerpt: 'We are but whirlpools in a river of ever-flowing water. We are not stuff that abides, but patterns that perpetuate themselves. A pattern is a message, and may be transmitted as a message across the substrate of entropy.'
  }
];

export const BookIngestModal: React.FC<BookIngestModalProps> = ({
  isOpen,
  onClose,
  onIngest,
  companionName,
}) => {
  const [bookTitle, setBookTitle] = useState('');
  const [bookContent, setBookContent] = useState('');
  const [extracted, setExtracted] = useState<ExtractedContent | null>(null);
  const [progress, setProgress] = useState<{ stage: string; percent?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!isOpen) return null;

  const reset = () => {
    setBookTitle('');
    setBookContent('');
    setExtracted(null);
    setProgress(null);
    setError(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setExtracted(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({ stage: `Opening "${file.name}"…` });
    try {
      const result = await extractFromFile(file, (p) => setProgress({ stage: p.stage, percent: p.percent }), controller.signal);
      const text = result.segments.map((s) => s.text).join('\n\n').trim();
      if (!text) throw new Error(`I couldn't find anything readable in "${file.name}".`);
      setExtracted(result);
      setBookTitle(result.title);
      setBookContent(text);
    } catch (err: any) {
      setError(err?.message || `Something went wrong reading "${file.name}".`);
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handlePresetSelect = (preset: { title: string; excerpt: string }) => {
    setExtracted(null);
    setBookTitle(preset.title);
    setBookContent(preset.excerpt);
  };

  const submit = (inBackground: boolean) => {
    if (!bookTitle.trim() || !bookContent.trim()) return;
    // If the user edited the extracted text, learn the edited version instead.
    const useExtracted =
      extracted && extracted.segments.map((s) => s.text).join('\n\n').trim() === bookContent.trim() ? extracted : undefined;
    onIngest(bookTitle.trim(), bookContent.trim(), inBackground, useExtracted ? { ...useExtracted, title: bookTitle.trim() } : undefined);
    reset();
    onClose();
  };

  const handleImmediate = (e: React.FormEvent) => {
    e.preventDefault();
    submit(false);
  };

  const handleBackground = (e: React.MouseEvent) => {
    e.preventDefault();
    submit(true);
  };

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-lg rounded-2xl bg-slate-950 border border-slate-800 p-5 sm:p-6 shadow-2xl text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800/60">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wider uppercase font-mono text-white">
                Teach {companionName} Anything
              </h2>
              <p className="text-xs text-slate-400">
                Any file: PDF, Word, Excel, PowerPoint, e-books, images, video, audio, code, text and more.
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleImmediate} className="mt-4 flex-1 overflow-y-auto space-y-3.5 pr-1">
          {/* Quick Presets */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Select Preset Work:
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_CLASSICS.map((p, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handlePresetSelect(p)}
                  className="p-2 rounded-lg text-left text-xs bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 transition flex flex-col gap-0.5"
                >
                  <span className="font-semibold text-slate-200 truncate w-full">{p.title}</span>
                  <span className="text-[10px] text-slate-500 line-clamp-1">{p.excerpt}</span>
                </button>
              ))}
            </div>
          </div>

          {/* File Upload Trigger */}
          <div className="relative border border-dashed border-slate-800 hover:border-cyan-500/60 rounded-xl p-3 text-center transition bg-slate-900/30 cursor-pointer">
            <input
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              onChange={handleFileUpload}
              disabled={!!progress}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-wait"
            />
            <div className="flex items-center justify-center gap-2 text-xs text-cyan-400 font-mono">
              {progress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{progress ? progress.stage : 'Upload any file'}</span>
            </div>
            {progress?.percent !== undefined && (
              <div className="mt-2 h-1 w-full rounded bg-slate-800 overflow-hidden">
                <div className="h-full bg-cyan-500 transition-all" style={{ width: `${progress.percent}%` }} />
              </div>
            )}
            {!progress && extracted && (
              <p className="mt-1 text-[10px] text-emerald-400 font-mono">
                Read "{extracted.fileName}"{extracted.detail ? ` (${extracted.detail})` : ''}
              </p>
            )}
          </div>
          {progress && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="text-[10px] font-mono text-slate-400 hover:text-white underline"
            >
              Stop
            </button>
          )}
          {error && <p className="text-[11px] text-rose-400 font-mono">{error}</p>}

          {/* Book Title Input */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Title / Origin:
            </label>
            <input
              type="text"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="e.g. Meditations, Beyond Good and Evil"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
              required
            />
          </div>

          {/* Manuscript / Excerpt Text Area */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Passage / Manuscript Content:
            </label>
            <textarea
              rows={4}
              value={bookContent}
              onChange={(e) => setBookContent(e.target.value)}
              readOnly={!!progress}
              placeholder="Paste book text or philosophical passages here..."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:outline-none focus:border-cyan-400 resize-none"
              required
            />
            <span className="text-[10px] text-slate-500 font-mono">
              Words: {bookContent.trim() ? bookContent.trim().split(/\s+/).length : 0}
            </span>
          </div>

          {/* Dual Action Execution */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2 border-t border-slate-800/80">
            <button
              type="button"
              disabled={!bookTitle.trim() || !bookContent.trim()}
              onClick={handleBackground}
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-mono font-medium text-cyan-300 bg-cyan-950/60 border border-cyan-800/60 hover:bg-cyan-900/60 transition flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Digest in Background (Phone)</span>
            </button>

            <button
              type="submit"
              disabled={!bookTitle.trim() || !bookContent.trim()}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-mono font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Absorb Now</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
