import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, X } from 'lucide-react';

export type ScanMode = 'identify' | 'translate' | 'read' | 'solve';

interface ScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (image: Blob, mode: ScanMode, language: string) => void;
  color: string;
  initialMode?: ScanMode;
  initialLanguage?: string;
}

const MODES: { id: ScanMode; label: string; hint: string }[] = [
  { id: 'identify', label: 'What is this?', hint: 'Point at anything: a plant, a gadget, a sign, food…' },
  { id: 'translate', label: 'Translate', hint: 'Point at a menu, sign, label or page.' },
  { id: 'read', label: 'Read text', hint: 'I read out and copy the text for you.' },
  { id: 'solve', label: 'Solve', hint: 'Point at a maths, physics or homework question.' },
];

export const ScanModal: React.FC<ScanModalProps> = ({ isOpen, onClose, onScan, color, initialMode, initialLanguage }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState<ScanMode>(initialMode || 'identify');
  const [language, setLanguage] = useState(initialLanguage || 'English');
  const [cameraError, setCameraError] = useState(false);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
    if (initialLanguage) setLanguage(initialLanguage);
  }, [initialMode, initialLanguage, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCameraError(false);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 } }, audio: false })
      .then((stream) => {
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => setCameraError(true));
    if (!navigator.mediaDevices?.getUserMedia) setCameraError(true);
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const submit = (blob: Blob) => {
    onScan(blob, mode, language.trim() || 'English');
    onClose();
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return fileRef.current?.click();
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    canvas.toBlob((b) => b && submit(b), 'image/jpeg', 0.92);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-mono text-xs tracking-[0.2em] uppercase text-slate-300">Scan</span>
        <button onClick={onClose} aria-label="Close" className="p-2 text-slate-300">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        {cameraError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-8 text-slate-400 text-sm">
            <Camera className="w-8 h-8" />
            I can't open the camera here. Pick a photo instead.
          </div>
        ) : (
          <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        )}
        <div className="absolute inset-8 border-2 rounded-3xl pointer-events-none opacity-60" style={{ borderColor: color }} />
      </div>

      <div className="px-4 pt-3 pb-6 space-y-3 bg-black">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm border ${mode === m.id ? 'text-slate-950 border-transparent' : 'text-slate-300 border-slate-700'}`}
              style={mode === m.id ? { backgroundColor: color } : undefined}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">{MODES.find((m) => m.id === mode)?.hint}</p>
        {mode === 'translate' && (
          <label className="flex items-center gap-2 text-sm text-slate-300">
            Into
            <input
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white focus:outline-none"
              placeholder="English"
            />
          </label>
        )}
        <div className="flex items-center justify-center gap-10">
          <button onClick={() => fileRef.current?.click()} aria-label="Pick a photo" className="p-3 rounded-full bg-slate-900 text-slate-200">
            <ImageUp className="w-5 h-5" />
          </button>
          <button
            onClick={capture}
            aria-label="Take picture"
            className="w-16 h-16 rounded-full border-4 border-white active:scale-95 transition"
            style={{ backgroundColor: color }}
          />
          <span className="w-11" />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) submit(f);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
};
