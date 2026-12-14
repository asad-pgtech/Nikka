import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import type { EffectKind } from '@/domain/emojiEffects';
import '@/styles/effects.css';
import { Glyph } from './BigEmoji';

export interface Fx {
  /** Message id: locates the big animated emoji the effect bursts out of. */
  id: string;
  emoji: string;
  kind: EffectKind;
}

/** How long each effect runs, in ms (longest particle, delays included). */
const DURATION: Record<EffectKind, number> = {
  tongue: 1400,
  splash: 2000,
  avocado: 1700,
  roar: 1500,
  love: 2300,
  fire: 2400,
  sad: 2800,
  angry: 1600,
  laugh: 1700,
  party: 2700,
  wow: 1500,
  cold: 3400,
  sleepy: 2800,
  sparkle: 1600,
};

/** Classes added for the effect's duration: on the chat view, and on the big emoji itself. */
const VIEW_CLASS: Partial<Record<EffectKind, string>> = {
  roar: 'fx-shake-hard',
  angry: 'fx-shake',
  wow: 'fx-shake',
  laugh: 'fx-wiggle',
};
const GLYPH_CLASS: Record<EffectKind, string> = {
  tongue: 'fx-lick',
  splash: 'fx-gush',
  avocado: 'fx-hide',
  roar: 'fx-roar',
  love: 'fx-beat',
  fire: 'fx-beat',
  sad: 'fx-droop',
  angry: 'fx-shiver',
  laugh: 'fx-bounce',
  party: 'fx-pop',
  wow: 'fx-pop',
  cold: 'fx-shiver',
  sleepy: 'fx-sway',
  sparkle: 'fx-pop',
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
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

type Origin = { x: number; y: number; size: number };

function glyphFor(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`.msg-row[data-id="${CSS.escape(id)}"] .big-emoji-glyph`);
}

function restart(el: Element, cls: string) {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth; // reflow so a repeated effect plays again
  el.classList.add(cls);
}

const HEART =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const STAR = 'M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0Z';

function Shape({ d, style, className }: { d: string; style: CSSProperties; className: string }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24">
      <path d={d} />
    </svg>
  );
}

function Effect({ fx, onDone }: { fx: Fx; onDone: (id: string) => void }) {
  const [origin, setOrigin] = useState<Origin | null>(null);

  useLayoutEffect(() => {
    const glyph = glyphFor(fx.id);
    if (glyph) {
      const r = glyph.getBoundingClientRect();
      setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width });
    } else {
      setOrigin({ x: window.innerWidth / 2, y: window.innerHeight / 2, size: 112 });
    }
    const view = document.querySelector('.messages');
    const viewCls = VIEW_CLASS[fx.kind];
    const glyphCls = GLYPH_CLASS[fx.kind];
    if (view && viewCls) restart(view, viewCls);
    if (glyph) restart(glyph, glyphCls);
    return () => {
      if (view && viewCls) view.classList.remove(viewCls);
      if (glyph) glyph.classList.remove(glyphCls);
    };
  }, [fx.id, fx.kind]);

  useEffect(() => {
    const t = window.setTimeout(() => onDone(fx.id), DURATION[fx.kind]);
    return () => window.clearTimeout(t);
  }, [fx.id, fx.kind, onDone]);

  const particles = useMemo(() => makeParticles(fx.kind), [fx.kind]);
  if (!origin) return null;
  const at: CSSProperties = { left: origin.x, top: origin.y };
  const each = (render: (p: CSSProperties, i: number) => JSX.Element) => particles.map(render);

  switch (fx.kind) {
    case 'tongue':
    case 'splash':
      return (
        <>{each((p, i) => <span key={i} className={`fx-drop${fx.kind === 'splash' ? ' big' : ''}`} style={{ ...at, ...p }} />)}</>
      );
    case 'avocado':
      return <Avocado origin={origin} emoji={fx.emoji} />;
    case 'roar':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <span key={i} className="fx-arc" style={{ ...at, animationDelay: `${200 + i * 120}ms` }} />
          ))}
        </>
      );
    case 'love':
      return (
        <>
          <span className="fx-vignette" style={{ '--c': 'rgba(255, 64, 129, 0.45)' } as CSSProperties} />
          {each((p, i) => <Shape key={i} d={HEART} className="fx-burst fx-heart" style={{ ...at, ...p }} />)}
        </>
      );
    case 'fire':
      return (
        <>
          <span className="fx-glow" />
          {each((p, i) => <span key={i} className="fx-burst fx-ember" style={{ ...at, ...p }} />)}
        </>
      );
    case 'sad':
      return (
        <>
          <span className="fx-vignette" style={{ '--c': 'rgba(40, 80, 160, 0.5)' } as CSSProperties} />
          {each((p, i) =>
            i < 8 ? (
              <span key={i} className="fx-drop" style={{ ...at, ...p }} />
            ) : (
              <span key={i} className="fx-streak" style={p} />
            ),
          )}
        </>
      );
    case 'angry':
      return (
        <>
          <span className="fx-vignette fast" style={{ '--c': 'rgba(230, 30, 30, 0.55)' } as CSSProperties} />
          {each((p, i) => <span key={i} className="fx-burst fx-steam" style={{ ...at, ...p }} />)}
        </>
      );
    case 'laugh':
      return <>{each((p, i) => <span key={i} className="fx-drop" style={{ ...at, ...p }} />)}</>;
    case 'party':
      return <>{each((p, i) => <span key={i} className="fx-burst fx-confetti" style={{ ...at, ...p }} />)}</>;
    case 'wow':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <span key={i} className="fx-ring" style={{ ...at, animationDelay: `${i * 150}ms` }} />
          ))}
          {each((p, i) => <Shape key={i} d={STAR} className="fx-burst fx-star" style={{ ...at, ...p }} />)}
        </>
      );
    case 'cold':
      return (
        <>
          <span className="fx-vignette slow" style={{ '--c': 'rgba(170, 220, 255, 0.6)' } as CSSProperties} />
          {each((p, i) => <span key={i} className="fx-snow" style={p} />)}
        </>
      );
    case 'sleepy':
      return (
        <>
          {each((p, i) => (
            <span key={i} className="fx-burst fx-z" style={{ ...at, ...p }}>
              z
            </span>
          ))}
        </>
      );
    case 'sparkle':
      return <>{each((p, i) => <Shape key={i} d={STAR} className="fx-burst fx-star" style={{ ...at, ...p }} />)}</>;
  }
}

/** The big emoji splits in two (each half its own live animation) and its pit bounces away. */
function Avocado({ origin, emoji }: { origin: Origin; emoji: string }) {
  const at: CSSProperties = { left: origin.x, top: origin.y };
  const box: CSSProperties = { ...at, width: origin.size, height: origin.size };
  return (
    <>
      <span className="fx-half left" style={box}>
        <Glyph emoji={emoji} size={origin.size} />
      </span>
      <span className="fx-half right" style={box}>
        <Glyph emoji={emoji} size={origin.size} />
      </span>
      <span className="fx-pit" style={{ ...at, width: origin.size * 0.3, height: origin.size * 0.3 }} />
    </>
  );
}

const vars = (v: Record<string, string>) => v as CSSProperties;

/** `n` particles flying out from the emoji at angles `from`…`to` (degrees, 0 = right, −90 = up). */
function burst(
  n: number,
  from: number,
  to: number,
  dist: [number, number],
  extra: () => Record<string, string> = () => ({}),
): CSSProperties[] {
  return Array.from({ length: n }, () => {
    const a = (rand(from, to) * Math.PI) / 180;
    const d = rand(...dist);
    return vars({
      '--dx': `${Math.cos(a) * d}px`,
      '--dy': `${Math.sin(a) * d}px`,
      '--delay': `${rand(0, 0.25)}s`,
      ...extra(),
    });
  });
}

/** Random per-particle CSS variables, chosen once per effect. */
function makeParticles(kind: EffectKind): CSSProperties[] {
  switch (kind) {
    case 'tongue':
      return Array.from({ length: 12 }, () =>
        vars({ '--dx': `${rand(-70, 70)}px`, '--up': `${rand(40, 90)}px`, '--delay': `${rand(0, 0.6)}s` }),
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
    case 'love':
      return burst(16, -170, -10, [70, 170], () => ({
        '--fall': `${-rand(60, 140)}px`,
        '--rot': `${rand(-30, 30)}deg`,
        '--s': `${rand(16, 30)}px`,
        '--dur': `${rand(1.5, 2)}s`,
        '--c': pick(['#ff4081', '#ff1744', '#f06292', '#e91e63']),
      }));
    case 'fire':
      return burst(22, -130, -50, [60, 180], () => ({
        '--fall': `${-rand(120, 260)}px`,
        '--rot': '0deg',
        '--s': `${rand(5, 10)}px`,
        '--dur': `${rand(1.4, 2)}s`,
        '--c': pick(['#ffca28', '#ff9800', '#ff5722', '#ffeb3b']),
      }));
    case 'sad':
      return [
        // Tears running down from the emoji…
        ...Array.from({ length: 8 }, () =>
          vars({ '--dx': `${rand(-25, 25)}px`, '--up': `${rand(5, 20)}px`, '--delay': `${rand(0, 0.9)}s` }),
        ),
        // …and rain across the screen.
        ...Array.from({ length: 24 }, () =>
          vars({ '--x': `${rand(0, 100)}vw`, '--dur': `${rand(0.7, 1.1)}s`, '--delay': `${rand(0, 1.4)}s` }),
        ),
      ];
    case 'angry':
      return burst(10, -140, -40, [50, 110], () => ({
        '--fall': `${-rand(20, 50)}px`,
        '--rot': '0deg',
        '--s': `${rand(18, 30)}px`,
        '--dur': `${rand(0.9, 1.3)}s`,
      }));
    case 'laugh':
      // Tears squirting out to both sides, in two bursts.
      return Array.from({ length: 14 }, (_, i) =>
        vars({
          '--dx': `${(i % 2 ? 1 : -1) * rand(60, 120)}px`,
          '--up': `${rand(20, 60)}px`,
          '--delay': `${Math.floor(i / 7) * 0.5 + rand(0, 0.1)}s`,
        }),
      );
    case 'party':
      return burst(36, -165, -15, [120, 260], () => ({
        '--fall': `${rand(260, 420)}px`,
        '--rot': `${rand(360, 900) * (Math.random() < 0.5 ? -1 : 1)}deg`,
        '--s': `${rand(6, 10)}px`,
        '--dur': `${rand(1.8, 2.4)}s`,
        '--c': pick(['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb', '#ff6e40']),
      }));
    case 'wow':
      return burst(10, -180, 180, [80, 150], () => ({
        '--fall': '0px',
        '--rot': '90deg',
        '--s': `${rand(12, 20)}px`,
        '--dur': `${rand(0.8, 1.1)}s`,
        '--c': '#fff59d',
      }));
    case 'cold':
      return Array.from({ length: 30 }, () =>
        vars({
          '--x': `${rand(0, 100)}vw`,
          '--dx': `${rand(-40, 40)}px`,
          '--s': `${rand(4, 10)}px`,
          '--dur': `${rand(2.2, 3)}s`,
          '--delay': `${rand(0, 0.4)}s`,
        }),
      );
    case 'sleepy':
      return Array.from({ length: 3 }, (_, i) =>
        vars({
          '--dx': `${30 + i * 25}px`,
          '--dy': `${-70 - i * 30}px`,
          '--fall': '-40px',
          '--rot': `${rand(-20, 20)}deg`,
          '--s': `${22 + i * 8}px`,
          '--dur': '1.8s',
          '--delay': `${i * 0.4}s`,
        }),
      );
    case 'sparkle':
      return burst(14, -180, 180, [60, 140], () => ({
        '--fall': '-20px',
        '--rot': '120deg',
        '--s': `${rand(10, 20)}px`,
        '--dur': `${rand(0.9, 1.3)}s`,
        '--c': pick(['#ffd54f', '#fff59d', '#ffffff', '#ffe082']),
      }));
    default:
      return [];
  }
}
