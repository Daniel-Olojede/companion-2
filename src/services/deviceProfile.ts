/**
 * Works out how much the device can handle, so budget phones (e.g. an Itel
 * A80 with 3–4 GB of RAM) get a brain that fits in memory instead of
 * crashing the browser tab ("Aw, Snap!").
 */

export type BrainTier = 'lite' | 'standard';

export interface BrainModelSpec {
  tier: BrainTier;
  modelId: string;
  /** Marker used to detect the model files in the browser cache. */
  marker: string;
  label: string;
  downloadMB: number;
}

export const BRAIN_MODELS: Record<BrainTier, BrainModelSpec> = {
  lite: {
    tier: 'lite',
    modelId: 'HuggingFaceTB/SmolLM2-135M-Instruct',
    marker: 'SmolLM2-135M-Instruct',
    label: 'compact brain',
    downloadMB: 140,
  },
  standard: {
    tier: 'standard',
    modelId: 'onnx-community/Qwen2.5-0.5B-Instruct',
    marker: 'Qwen2.5-0.5B-Instruct',
    label: 'full brain',
    downloadMB: 500,
  },
};

function isMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaData = (navigator as any).userAgentData;
  if (uaData && typeof uaData.mobile === 'boolean') return uaData.mobile;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/** RAM in GB as reported by the browser (rounded down, capped at 8), if known. */
export function deviceMemoryGB(): number | undefined {
  const m = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory : undefined;
  return typeof m === 'number' && m > 0 ? m : undefined;
}

let lowEnd: boolean | null = null;

/** True for phones and other devices that can only safely run one small model. */
export function isLowEndDevice(): boolean {
  if (lowEnd !== null) return lowEnd;
  const mem = deviceMemoryGB();
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  if (mem !== undefined) lowEnd = mem <= 4 || (isMobile() && mem < 8);
  else lowEnd = isMobile() || cores <= 4;
  return lowEnd;
}

const TIER_KEY = 'companion_brain_tier';

/** The brain model this device should use. Remembered once chosen. */
export function chooseBrainModel(): BrainModelSpec {
  try {
    const saved = localStorage.getItem(TIER_KEY) as BrainTier | null;
    if (saved && BRAIN_MODELS[saved]) return BRAIN_MODELS[saved];
  } catch {
    /* ignore */
  }
  const spec = isLowEndDevice() ? BRAIN_MODELS.lite : BRAIN_MODELS.standard;
  try {
    localStorage.setItem(TIER_KEY, spec.tier);
  } catch {
    /* ignore */
  }
  return spec;
}

/** Called when the full brain crashed or ran out of memory: use the compact one from now on. */
export function downgradeBrainModel(): BrainModelSpec {
  try {
    localStorage.setItem(TIER_KEY, 'lite');
  } catch {
    /* ignore */
  }
  lowEnd = true;
  return BRAIN_MODELS.lite;
}
