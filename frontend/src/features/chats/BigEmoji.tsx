import { useEffect, useRef, useState } from 'react';
import { animatedSrc } from '@/domain/emojiEffects';

/** Each animation plays this many times, then rests on its last frame. */
const PLAYS = 3;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// The player is loaded on first use. The light build has no `eval` (allowed by the CSP) and its
// web worker stays off by default.
let player: Promise<typeof import('lottie-web')['default']> | null = null;
const loadPlayer = () => (player ??= import('lottie-web/build/player/lottie_light').then((m) => m.default));

// Raw JSON per URL; each animation parses its own copy because the player mutates the data.
const sources = new Map<string, Promise<string>>();
function loadSource(src: string): Promise<string> {
  let p = sources.get(src);
  if (!p) {
    p = fetch(src).then((r) => {
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(`emoji ${r.status}`);
      return r.text();
    });
    p.catch(() => sources.delete(src)); // retry next time (e.g. offline before first cache)
    sources.set(src, p);
  }
  return p;
}

/** An emoji-only message: large, animated when a Lottie file exists, otherwise the plain glyph. */
export function BigEmoji({ items }: { items: string[] }) {
  const size = items.length === 1 ? 112 : 80;
  return (
    <div className="big-emoji" role="img" aria-label={items.join(' ')}>
      {items.map((emoji, i) => (
        <Glyph key={i} emoji={emoji} size={size} />
      ))}
    </div>
  );
}

export function Glyph({ emoji, size }: { emoji: string; size: number }) {
  const outer = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLSpanElement>(null);
  const [animated, setAnimated] = useState(false);
  const src = reducedMotion() ? null : animatedSrc(emoji);

  useEffect(() => {
    const el = box.current;
    const watched = outer.current;
    if (!src || !el || !watched) return;
    let anim: import('lottie-web').AnimationItem | null = null;
    let visible = false;
    let started = false;
    let done = false;
    let alive = true;

    const start = async () => {
      started = true;
      try {
        const [lottie, json] = await Promise.all([loadPlayer(), loadSource(src)]);
        if (!alive) return;
        anim = lottie.loadAnimation({
          container: el,
          renderer: 'svg',
          loop: PLAYS - 1,
          autoplay: visible,
          animationData: JSON.parse(json),
        });
        anim.addEventListener('DOMLoaded', () => alive && setAnimated(true));
        anim.addEventListener('complete', () => (done = true));
      } catch {
        /* keep the plain glyph */
      }
    };

    // Animate only while on screen; scrolled-away emoji pause.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !started) void start();
      else if (anim && !done) {
        if (visible) anim.play();
        else anim.pause();
      }
    });
    io.observe(watched);
    return () => {
      alive = false;
      io.disconnect();
      anim?.destroy();
    };
  }, [src]);

  return (
    <span
      ref={outer}
      className={`big-emoji-glyph${animated ? ' animated' : ''}`}
      data-emoji={emoji}
      style={{ width: size, height: size, fontSize: size * 0.82 }}
    >
      {!animated && emoji}
      {/* Lottie owns this node; React never renders children into it. */}
      <span ref={box} className="big-emoji-anim" hidden={!animated} />
    </span>
  );
}
