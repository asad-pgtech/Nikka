import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import type { EffectKind } from '@/domain/emojiEffects';
import '@/styles/effects.css';

export interface Fx {
  /** Message id: locates the big emoji that triggered the effect. */
  id: string;
  emoji: string;
  kind: EffectKind;
}

/** How long each effect runs, in ms (longest particle, delays included). */
const DURATION: Record<EffectKind, number> = {
  rise: 2500,
  rain: 2600,
  stamp: 1300,
  wiggle: 1200,
  tongue: 1300,
  splash: 2000,
  avocado: 1700,
  roar: 1500,
};

/** Classes added for the effect's duration: on the chat view, and on the big emoji itself. */
const VIEW_CLASS: Partial<Record<EffectKind, string>> = { stamp: 'fx-shake', wiggle: 'fx-wiggle', roar: 'fx-shake-hard' };
const GLYPH_CLASS: Partial<Record<EffectKind, string>> = {
  tongue: 'fx-lick',
  splash: 'fx-gush',
  avocado: 'fx-hide',
  roar: 'fx-roar',
};

/** Full-screen layer for one-shot emoji effects. Never intercepts touches. */
export function EmojiEffects({ queue, onDone }: { queue: Fx[]; onDone: (id: string) => void }) {
  if (!queue.length) return null;
  return (
    <div className="fx-layer" aria-hidden="true">
      {queue.map((fx) => (
        <Effect key={fx.id} fx={fx} onDone={onDone} />
      ))}
    </div>
  );
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

type Origin = { x: number; y: number; size: number };

function glyphFor(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`.msg-row[data-id="${CSS.escape(id)}"] .big-emoji-glyph`);
}

function restart(el: Element, cls: string) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth; // reflow so a repeated effect plays again
  el.classList.add(cls);
}

function Effect({ fx, onDone }: { fx: Fx; onDone: (id: string) => void }) {
  const [origin, setOrigin] = useState<Origin | null>(null);

  useLayoutEffect(() => {
    const glyph = glyphFor(fx.id);
    if (glyph) {
      const r = glyph.getBoundingClientRect();
      setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width });
    }
    const view = document.querySelector('.messages');
    const viewCls = VIEW_CLASS[fx.kind];
    const glyphCls = GLYPH_CLASS[fx.kind];
    if (view && viewCls) restart(view, viewCls);
    if (glyph && glyphCls) restart(glyph, glyphCls);
    return () => {
      if (view && viewCls) view.classList.remove(viewCls);
      if (glyph && glyphCls) glyph.classList.remove(glyphCls);
    };
  }, [fx.id, fx.kind]);

  useEffect(() => {
    const t = window.setTimeout(() => onDone(fx.id), DURATION[fx.kind]);
    return () => window.clearTimeout(t);
  }, [fx.id, fx.kind, onDone]);

  const particles = useMemo(() => makeParticles(fx.kind), [fx.kind]);
  const needsOrigin = fx.kind === 'tongue' || fx.kind === 'splash' || fx.kind === 'avocado' || fx.kind === 'roar';
  if (needsOrigin && !origin) return null;
  const at: CSSProperties = origin ? { left: origin.x, top: origin.y } : {};

  switch (fx.kind) {
    case 'rise':
    case 'rain':
    case 'wiggle':
      return (
        <>
          {particles.map((p, i) => (
            <span key={i} className={`fx-p fx-${fx.kind}`} style={p}>
              {fx.emoji}
            </span>
          ))}
        </>
      );
    case 'stamp':
      return <span className="fx-stamp">{fx.emoji}</span>;
    case 'tongue':
    case 'splash':
      return (
        <>
          {particles.map((p, i) => (
            <span key={i} className={`fx-drop${fx.kind === 'splash' ? ' big' : ''}`} style={{ ...at, ...p }} />
          ))}
        </>
      );
    case 'avocado': {
      const box: CSSProperties = { ...at, width: origin!.size, height: origin!.size, fontSize: origin!.size * 0.82 };
      return (
        <>
          <span className="fx-half left" style={box}>
            {fx.emoji}
          </span>
          <span className="fx-half right" style={box}>
            {fx.emoji}
          </span>
          <span className="fx-pit" style={{ ...at, width: origin!.size * 0.3, height: origin!.size * 0.3 }} />
        </>
      );
    }
    case 'roar':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <span key={i} className="fx-arc" style={{ ...at, animationDelay: `${200 + i * 120}ms` }} />
          ))}
        </>
      );
  }
}

/** Random per-particle CSS variables, chosen once per effect. */
function makeParticles(kind: EffectKind): CSSProperties[] {
  const vars = (v: Record<string, string>) => v as CSSProperties;
  switch (kind) {
    case 'rise':
    case 'rain':
      return Array.from({ length: 12 }, () =>
        vars({
          '--x': `${rand(2, 92)}vw`,
          '--dx': `${rand(-40, 40)}px`,
          '--s': `${rand(28, 48)}px`,
          '--dur': `${rand(kind === 'rise' ? 1.6 : 2, kind === 'rise' ? 2.1 : 2.3)}s`,
          '--delay': `${rand(0, 0.3)}s`,
        }),
      );
    case 'wiggle':
      return Array.from({ length: 5 }, () =>
        vars({
          '--x': `${rand(10, 85)}vw`,
          '--h': `${rand(30, 50)}vh`,
          '--s': `${rand(32, 44)}px`,
          '--delay': `${rand(0, 0.2)}s`,
        }),
      );
    case 'tongue':
      return Array.from({ length: 10 }, () =>
        vars({ '--dx': `${rand(-60, 60)}px`, '--up': `${rand(40, 80)}px`, '--delay': `${rand(0, 0.5)}s` }),
      );
    case 'splash':
      // Three squeezes, each spurting 7 drops in an upward fan (−150°…−30°).
      return Array.from({ length: 21 }, (_, i) => {
        const angle = (rand(-150, -30) * Math.PI) / 180;
        const dist = rand(70, 130);
        return vars({
          '--dx': `${Math.cos(angle) * dist}px`,
          '--up': `${-Math.sin(angle) * dist}px`,
          '--delay': `${Math.floor(i / 7) * 0.4 + rand(0, 0.08)}s`,
        });
      });
    default:
      return [];
  }
}
