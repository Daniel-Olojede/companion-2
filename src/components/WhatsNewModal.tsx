import React from 'react';
import { Sparkles } from 'lucide-react';
import type { Release } from '../services/releaseNotes';

interface Props {
  releases: Release[];
  companionName: string;
  onClose: () => void;
}

/** Shown once after the app has updated itself, listing the new features. */
export const WhatsNewModal: React.FC<Props> = ({ releases, companionName, onClose }) => {
  if (!releases.length) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full sm:max-w-md max-h-[88vh] bg-[#070b16] border border-slate-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <div className="flex items-center gap-2 text-cyan-300 text-xs font-mono uppercase tracking-wider">
            <Sparkles className="w-4 h-4" /> {companionName} just updated
          </div>
          <h2 className="text-white text-lg font-semibold mt-1">{releases[0].title}</h2>
        </div>
        <div className="flex-1 overflow-y-auto px-5 space-y-3" style={{ touchAction: 'pan-y' }}>
          {releases.flatMap((r) => r.features).map((f, i) => (
            <div key={i} className="rounded-xl bg-slate-900/60 border border-slate-800 p-3">
              <p className="text-white text-sm font-medium">{f.name}</p>
              <p className="text-slate-300 text-xs mt-1 leading-relaxed">{f.detail}</p>
              {f.tryIt && <p className="text-cyan-300/80 text-[11px] mt-1.5">Try: {f.tryIt}</p>}
            </div>
          ))}
        </div>
        <div className="p-5">
          <button onClick={onClose} className="w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm">
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
