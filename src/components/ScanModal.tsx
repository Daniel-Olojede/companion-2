import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, Image as ImageIcon, Languages, HelpCircle, FileText, Calculator, Send, RotateCcw } from 'lucide-react';

export type ScanAction = 'translate' | 'what' | 'read' | 'solve' | 'ask';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Called with the photo and what the user wants done with it. */
  onScan: (photo: Blob, action: ScanAction, question?: string) => void;
}

/**
 * Camera scanner. Shows a live camera view (or lets the user pick a photo),
 * then asks what to do: translate it, say what it is, read the text, solve
 * the problem in it, or answer a custom question. All of it works offline.
 */
export const ScanModal: React.FC<Props> = ({ isOpen, onClose, onScan }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [cameraError, setCameraError] = useState('');
  const [question, setQuestion] = useState('');

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!isOpen || photo) return;
    let cancelled = false;
    setCameraError('');
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError("I can't open the camera here. Allow camera access, or pick a photo instead.");
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, photo]);

  useEffect(() => {
    if (!isOpen) {
      setPhoto(null);
      setQuestion('');
      if (preview) URL.revokeObjectURL(preview);
      setPreview('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const usePhoto = (b: Blob) => {
    stopCamera();
    setPhoto(b);
    setPreview(URL.createObjectURL(b));
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => b && usePhoto(b), 'image/jpeg', 0.92);
  };

  const go = (action: ScanAction) => {
    if (!photo) return;
    if (action === 'ask' && !question.trim()) return;
    onScan(photo, action, question.trim() || undefined);
    onClose();
  };

  const actions: { id: ScanAction; label: string; icon: React.ReactNode }[] = [
    { id: 'translate', label: 'Translate this', icon: <Languages className="w-4 h-4" /> },
    { id: 'what', label: 'What is this?', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'read', label: 'Read the text', icon: <FileText className="w-4 h-4" /> },
    { id: 'solve', label: 'Solve this', icon: <Calculator className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="font-semibold text-sm">Scan</span>
        <button onClick={onClose} aria-label="Close" className="p-2">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black">
        {preview ? (
          <img src={preview} alt="Scanned" className="max-h-full max-w-full object-contain" />
        ) : cameraError ? (
          <p className="text-slate-300 text-sm px-8 text-center">{cameraError}</p>
        ) : (
          <video ref={videoRef} playsInline muted className="max-h-full max-w-full object-contain" />
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) usePhoto(f);
          e.target.value = '';
        }}
      />

      {!photo ? (
        <div className="flex items-center justify-around py-6 bg-black">
          <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-1 text-slate-300 text-[11px]">
            <ImageIcon className="w-6 h-6" /> Photo
          </button>
          <button
            onClick={capture}
            disabled={!!cameraError}
            aria-label="Take photo"
            className="w-16 h-16 rounded-full border-4 border-white bg-white/20 active:scale-95 disabled:opacity-30 flex items-center justify-center"
          >
            <Camera className="w-6 h-6 text-white" />
          </button>
          <span className="w-10" />
        </div>
      ) : (
        <div className="bg-[#070b16] px-4 pt-4 pb-6 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {actions.map((a) => (
              <button
                key={a.id}
                onClick={() => go(a.id)}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white active:bg-slate-800"
              >
                {a.icon} {a.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go('ask');
            }}
            className="flex items-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-3"
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder='Or ask, e.g. "translate this to Yoruba"'
              className="flex-1 bg-transparent py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none"
            />
            <button type="submit" disabled={!question.trim()} aria-label="Ask" className="text-cyan-300 disabled:opacity-30">
              <Send className="w-4 h-4" />
            </button>
          </form>
          <button
            onClick={() => {
              setPhoto(null);
              if (preview) URL.revokeObjectURL(preview);
              setPreview('');
            }}
            className="flex items-center gap-1 mx-auto text-xs text-slate-400"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Retake
          </button>
        </div>
      )}
    </div>
  );
};
