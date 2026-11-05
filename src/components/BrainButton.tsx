import React from 'react';
import { Brain, Loader2, Check, AlertTriangle } from 'lucide-react';
import { BrainState, BRAIN_DOWNLOAD_MB, prepareBrain } from '../services/localBrain';
import { prepareSpeechModel, prepareVisionModel } from '../services/mediaExtraction';

/** After the brain, fetch the speech and image models too so every feature works offline. */
function prepareOtherOfflineModels() {
  prepareSpeechModel()
    .catch(() => {})
    .then(() => prepareVisionModel())
    .catch(() => {});
}

/**
 * Lets the user download the on-device language model once, so the companion
 * can genuinely think and answer with no internet connection.
 */
export const BrainButton: React.FC<{ state: BrainState }> = ({ state }) => {
  const busy = state.status === 'downloading' || state.status === 'loading';

  const handleClick = () => {
    if (busy || state.status === 'ready') return;
    if (!navigator.onLine) {
      alert('Connect to the internet once to download the on-device brain. After that it works fully offline.');
      return;
    }
    prepareBrain()
      .then(prepareOtherOfflineModels)
      .catch(() => {});
  };

  let label: string;
  let icon = <Brain className="w-3.5 h-3.5" />;
  let tone = 'text-amber-300 border-amber-700/60 bg-amber-950/60 hover:bg-amber-900/60';

  if (state.status === 'ready') {
    label = `Offline brain ready${state.device === 'webgpu' ? ' (GPU)' : ''}`;
    icon = <Check className="w-3.5 h-3.5" />;
    tone = 'text-emerald-300 border-emerald-800/60 bg-emerald-950/50 cursor-default';
  } else if (state.status === 'downloading') {
    label = `Downloading brain ${state.percent ?? 0}%${
      state.totalMB ? ` (${(state.loadedMB || 0).toFixed(0)}/${state.totalMB.toFixed(0)} MB)` : ''
    }`;
    icon = <Loader2 className="w-3.5 h-3.5 animate-spin" />;
    tone = 'text-cyan-300 border-cyan-800/60 bg-cyan-950/60 cursor-wait';
  } else if (state.status === 'loading') {
    label = 'Waking up brain…';
    icon = <Loader2 className="w-3.5 h-3.5 animate-spin" />;
    tone = 'text-cyan-300 border-cyan-800/60 bg-cyan-950/60 cursor-wait';
  } else if (state.status === 'error') {
    label = 'Brain download failed. Tap to retry';
    icon = <AlertTriangle className="w-3.5 h-3.5" />;
    tone = 'text-rose-300 border-rose-800/60 bg-rose-950/60 hover:bg-rose-900/60';
  } else {
    label = `Download offline brain (~${BRAIN_DOWNLOAD_MB} MB, one time)`;
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title={state.error || 'A language model that runs on this device so I can think without internet.'}
      className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-mono shadow-lg backdrop-blur transition ${tone}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};
