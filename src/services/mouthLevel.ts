// Tiny store for how open the companion's mouth is while speaking.
// Voice playback reports this up to 60 times a second; keeping it out of
// React app state means only the mouth redraws, not the whole screen
// (which used to make typing in the message bar lag while it talked).
import { useSyncExternalStore } from 'react';

let level = 0;
let pending: number | null = null;
let frame = 0;
const listeners = new Set<() => void>();

const flush = () => {
  frame = 0;
  if (pending === null) return;
  const next = pending;
  pending = null;
  if (next === level) return;
  level = next;
  listeners.forEach((l) => l());
};

export function setMouthLevel(value: number): void {
  // Round so tiny changes don't trigger a redraw, and batch to one per frame.
  const v = Math.round(Math.max(0, Math.min(1, value)) * 20) / 20;
  if (v === 0) {
    pending = 0;
    if (frame) cancelAnimationFrame(frame);
    flush();
    return;
  }
  pending = v;
  if (!frame) frame = requestAnimationFrame(flush);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const get = () => level;

export function useMouthLevel(): number {
  return useSyncExternalStore(subscribe, get, get);
}
