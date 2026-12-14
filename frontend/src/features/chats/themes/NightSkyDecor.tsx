import { useMemo, type CSSProperties } from 'react';

const STARS = 38;

/** Night Sky backdrop: twinkling stars and a crescent moon, fixed behind the messages. */
export function NightSkyDecor() {
  // Random but stable for as long as the conversation stays open.
  const stars = useMemo(
    () =>
      Array.from({ length: STARS }, (_, i) => ({
        sparkle: i % 9 === 0,
        style: {
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 100}%`,
          '--s': `${(1 + Math.random() * 1.6).toFixed(1)}px`,
          '--d': `${(2.5 + Math.random() * 3).toFixed(1)}s`,
          '--dl': `${(-Math.random() * 5).toFixed(1)}s`,
        } as CSSProperties,
      })),
    [],
  );
  return (
    <div className="chat-decor" aria-hidden="true">
      {stars.map((s, i) => (
        <span key={i} className={`ns-star${s.sparkle ? ' sparkle' : ''}`} style={s.style} />
      ))}
      <span className="ns-moon" />
    </div>
  );
}
