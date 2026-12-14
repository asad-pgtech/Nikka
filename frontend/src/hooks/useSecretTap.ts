import { useEffect, useMemo, useRef } from 'react';

interface Options {
  taps?: number;
  gapMs?: number;
  pauseMs?: number;
  maxPauseMs?: number;
}

/**
 * Hidden gesture: `taps - 1` quick taps (each within `gapMs`), then a pause of at least `pauseMs`
 * (and at most `maxPauseMs`), then one final tap. Anything else starts over.
 */
export function createSecretTap(
  onTrigger: () => void,
  { taps = 7, gapMs = 600, pauseMs = 2000, maxPauseMs = 5000 }: Options = {},
  now: () => number = () => performance.now(),
): () => void {
  let count = 0;
  let last = 0;
  return () => {
    const t = now();
    const delta = t - last;
    last = t;
    if (count === taps - 1) {
      if (delta >= pauseMs && delta <= maxPauseMs) {
        count = 0;
        onTrigger();
      } else {
        count = 1; // too early or too late: this tap starts a new sequence
      }
      return;
    }
    count = count === 0 || delta <= gapMs ? count + 1 : 1;
  };
}

export function useSecretTap(onTrigger: () => void, options?: Options): () => void {
  const trigger = useRef(onTrigger);
  useEffect(() => {
    trigger.current = onTrigger;
  }, [onTrigger]);
  return useMemo(() => createSecretTap(() => trigger.current(), options), []);
}
