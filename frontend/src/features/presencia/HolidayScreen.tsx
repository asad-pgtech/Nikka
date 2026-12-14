import { useMemo, useState } from 'react';
import { presencia } from '@/lib/api/presencia';
import { eachDay, fmtRange, isoDate } from './dates';
import { MonthCalendar, type DayMark } from './MonthCalendar';
import { LoadState, SubBar, useLoad } from './PresenciaApp';

export function HolidayScreen({ onBack, onSignedOut }: { onBack: () => void; onSignedOut: () => void }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const { data, error, loading, reload } = useLoad(() => presencia.holidays(ym.y), onSignedOut, [ym.y]);

  const holidays = useMemo(() => [...(data ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate)), [data]);
  const marks = useMemo(() => {
    const out: Record<string, DayMark[]> = {};
    for (const h of holidays) for (const d of eachDay(h.startDate, h.endDate)) (out[d] ??= []).push({ kind: 'holiday', label: h.name });
    return out;
  }, [holidays]);

  const today = isoDate(now);
  const next = holidays.find((h) => h.endDate >= today);

  return (
    <>
      <SubBar title="Holiday Calendar" onBack={onBack} />
      <div className="scroll">
        <div className="content stack">
          {next && (
            <div className="pz-hero">
              <span className="pz-pill">{next.startDate <= today ? 'Today' : 'Next holiday'}</span>
              <h2 style={{ margin: '8px 0 2px' }}>{next.name}</h2>
              <div style={{ opacity: 0.9 }}>{fmtRange(next.startDate, next.endDate)}</div>
            </div>
          )}
          <MonthCalendar year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} marks={marks} />
          <LoadState loading={loading && !data} error={error} onRetry={reload} />
          {data && (
            <>
              <div className="section-title">Holidays · {ym.y}</div>
              {holidays.length === 0 ? (
                <p className="muted small center">No holidays published for {ym.y}.</p>
              ) : (
                <div className="list">
                  {holidays.map((h) => (
                    <div key={h.id} className={`list-item pz-hist${h.endDate < today ? ' pz-past' : ''}`}>
                      <div className="grow">
                        <div>{h.name}</div>
                        <div className="tiny muted">{fmtRange(h.startDate, h.endDate)}</div>
                      </div>
                      <span className="pz-tag info">
                        {h.numberOfDays} day{h.numberOfDays === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
