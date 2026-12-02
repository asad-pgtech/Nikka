import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui';
import { presencia, PresenciaError, SignedOutError, type LeaveStatus } from '@/lib/api/presencia';
import { daysInclusive, eachDay, fmtRange, isoDate } from './dates';
import { Legend, MonthCalendar, type DayMark, type MarkKind } from './MonthCalendar';
import { LoadState, SubBar, useLoad } from './PresenciaApp';

const KIND: Record<LeaveStatus, MarkKind> = { APPROVED: 'approved', PENDING: 'pending', REJECTED: 'rejected' };

export function LeaveScreen({ onBack, onSignedOut }: { onBack: () => void; onSignedOut: () => void }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [applying, setApplying] = useState(false);
  const { data, error, loading, reload } = useLoad(
    async () => {
      const [requests, balances] = await Promise.all([presencia.leaveRequests(), presencia.leaveBalances(ym.y)]);
      return { requests, balances };
    },
    onSignedOut,
    [ym.y],
  );

  const requests = useMemo(
    () => [...(data?.requests ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [data],
  );

  const marks = useMemo(() => {
    const out: Record<string, DayMark[]> = {};
    for (const r of requests) {
      for (const d of eachDay(r.startDate, r.endDate)) {
        (out[d] ??= []).push({ kind: KIND[r.status] ?? 'pending', label: `${r.leaveTypeName} · ${r.status.toLowerCase()}` });
      }
    }
    return out;
  }, [requests]);

  return (
    <>
      <SubBar title="Leave Calendar" onBack={onBack} />
      <div className="scroll">
        <div className="content stack">
          <MonthCalendar year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} marks={marks} />
          <Legend
            items={[
              { kind: 'approved', label: 'Approved' },
              { kind: 'pending', label: 'Pending' },
              { kind: 'rejected', label: 'Rejected' },
            ]}
          />
          <button className="btn block" onClick={() => setApplying(true)}>
            <Icon name="plus" size={20} /> Apply for Leave
          </button>

          <LoadState loading={loading && !data} error={error} onRetry={reload} />

          {data && data.balances.length > 0 && (
            <>
              <div className="section-title">Balance · {ym.y}</div>
              <div className="pz-balances">
                {data.balances.map((b) => (
                  <div key={b.leaveTypeSettingId} className="card pz-balance">
                    <div className="small muted ellipsis">{b.leaveTypeName}</div>
                    <div className="pz-balance-num">{b.remainingDaysThisYear}</div>
                    <div className="tiny muted">
                      of {b.allowedDaysPerYear} left · {b.approvedDaysThisYear} used
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {data && (
            <>
              <div className="section-title">My Requests</div>
              {requests.length === 0 ? (
                <p className="muted small center">No leave requests yet.</p>
              ) : (
                <div className="list">
                  {requests.map((r) => (
                    <div key={r.id} className="list-item pz-hist">
                      <div className="grow">
                        <div>
                          {r.leaveTypeName} · {r.numberOfDays} day{r.numberOfDays === 1 ? '' : 's'}
                        </div>
                        <div className="tiny muted">{fmtRange(r.startDate, r.endDate)}</div>
                        {r.managerComment && <div className="tiny muted">“{r.managerComment}”</div>}
                      </div>
                      <span className={`pz-tag ${r.status === 'APPROVED' ? 'ok' : r.status === 'REJECTED' ? 'bad' : 'warn'}`}>
                        {r.status.toLowerCase()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {applying && (
        <ApplySheet
          onClose={() => setApplying(false)}
          onSignedOut={onSignedOut}
          onDone={() => {
            setApplying(false);
            reload();
          }}
        />
      )}
    </>
  );
}

function ApplySheet({ onClose, onDone, onSignedOut }: { onClose: () => void; onDone: () => void; onSignedOut: () => void }) {
  const types = useLoad(() => presencia.leaveTypes(), onSignedOut, []);
  const today = isoDate(new Date());
  const [typeId, setTypeId] = useState('');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [half, setHalf] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const span = daysInclusive(start, end);
  const days = half && span === 1 ? 0.5 : span;
  const valid = !!typeId && span > 0 && reason.trim().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await presencia.applyLeave({
        leaveTypeSettingId: Number(typeId),
        startDate: start,
        endDate: end,
        numberOfDays: days,
        reason: reason.trim(),
      });
      onDone();
    } catch (err) {
      if (err instanceof SignedOutError) return onSignedOut();
      setError(err instanceof PresenciaError ? err.message : 'Could not submit the request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Apply for Leave" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="stack" style={{ gap: 6 }}>
          <span className="small muted">Leave type</span>
          <select className="input" value={typeId} onChange={(e) => setTypeId(e.target.value)} disabled={busy}>
            <option value="">{types.loading ? 'Loading…' : 'Select a leave type'}</option>
            {(types.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.applyBeforeDays ? ` (apply ${t.applyBeforeDays}d before)` : ''}
              </option>
            ))}
          </select>
        </label>
        {types.error && <div className="error-text small">{types.error}</div>}
        <div className="row" style={{ gap: 10 }}>
          <label className="stack grow" style={{ gap: 6 }}>
            <span className="small muted">From</span>
            <input
              className="input"
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (end < e.target.value) setEnd(e.target.value);
              }}
              disabled={busy}
            />
          </label>
          <label className="stack grow" style={{ gap: 6 }}>
            <span className="small muted">To</span>
            <input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} disabled={busy} />
          </label>
        </div>
        {span === 1 && (
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} disabled={busy} /> Half day
          </label>
        )}
        <div className="small muted">
          {days} day{days === 1 ? '' : 's'}
        </div>
        <label className="stack" style={{ gap: 6 }}>
          <span className="small muted">Reason</span>
          <textarea
            className="input"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for leave"
            disabled={busy}
          />
        </label>
        {error && <div className="error-text small">{error}</div>}
        <button className="btn block" type="submit" disabled={!valid || busy}>
          {busy ? 'Submitting…' : 'Submit Request'}
        </button>
      </form>
    </Sheet>
  );
}
