import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { fmtDate, isoDate, monthTitle } from './dates';

export type MarkKind = 'holiday' | 'approved' | 'pending' | 'rejected';

export interface DayMark {
  kind: MarkKind;
  label: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Month grid; tapping a marked day lists what's on it. */
export function MonthCalendar({
  year,
  month,
  onChange,
  marks,
}: {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
  marks: Record<string, DayMark[]>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const today = isoDate(new Date());
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= days; d++) cells.push(isoDate(new Date(year, month, d)));

  const step = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setSelected(null);
    onChange(next.getFullYear(), next.getMonth());
  };

  const picked = selected ? marks[selected] ?? [] : [];

  return (
    <div className="card pz-cal">
      <div className="pz-cal-head">
        <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous month">
          <Icon name="back" size={20} />
        </button>
        <strong>{monthTitle(year, month)}</strong>
        <button className="icon-btn" onClick={() => step(1)} aria-label="Next month">
          <Icon name="forward" size={20} />
        </button>
      </div>
      <div className="pz-cal-grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pz-cal-wd">
            {w}
          </div>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <div key={`b${i}`} />;
          const kinds = marks[iso]?.map((m) => m.kind) ?? [];
          const kind = kinds[0];
          return (
            <button
              key={iso}
              className={[
                'pz-cal-day',
                kind ? `is-${kind}` : '',
                iso === today ? 'is-today' : '',
                iso === selected ? 'is-selected' : '',
              ].join(' ')}
              onClick={() => setSelected(iso === selected ? null : iso)}
              aria-label={`${fmtDate(iso)}${marks[iso] ? `: ${marks[iso].map((m) => m.label).join(', ')}` : ''}`}
            >
              {Number(iso.slice(8))}
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="pz-cal-detail">
          <div className="small muted">{fmtDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {picked.length === 0 ? (
            <div className="small">Nothing scheduled</div>
          ) : (
            picked.map((m, i) => (
              <div key={i} className="row small" style={{ gap: 8 }}>
                <span className={`pz-dot is-${m.kind}`} />
                {m.label}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function Legend({ items }: { items: { kind: MarkKind; label: string }[] }) {
  return (
    <div className="row pz-legend">
      {items.map((it) => (
        <span key={it.kind} className="row small muted" style={{ gap: 6 }}>
          <span className={`pz-dot is-${it.kind}`} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
