import { useRef } from 'react';

/** Calls `onTrigger` after `count` taps, each within `gapMs` of the previous one. */
export function useMultiTap(onTrigger: () => void, count = 5, gapMs = 600) {
  const taps = useRef<number[]>([]);
  return () => {
    const now = Date.now();
    const recent = taps.current.filter((t) => now - t <= gapMs * count);
    if (recent.length && now - recent[recent.length - 1]! > gapMs) recent.length = 0;
    recent.push(now);
    taps.current = recent;
    if (recent.length >= count) {
      taps.current = [];
      onTrigger();
    }
  };
}
