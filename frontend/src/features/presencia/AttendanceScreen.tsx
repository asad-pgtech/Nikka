import { useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Spinner } from '@/components/ui';
import { presencia, PresenciaError, SignedOutError, type AttendanceRecord } from '@/lib/api/presencia';
import { fmtDate, fmtTime, monthKey, monthTitle } from './dates';
import { LoadState, SubBar, useLoad } from './PresenciaApp';

function position(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Location is not available on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      reject(
        new Error(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission is needed to mark attendance. Allow it in your browser settings.'
            : 'Could not get your location. Move to an open area and try again.',
        ),
      );
    }, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 });
  });
}

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function AttendanceScreen({ onBack, onSignedOut }: { onBack: () => void; onSignedOut: () => void }) {
  const now = useClock();
  const state = useLoad(
    async () => {
      const [settings, today] = await Promise.all([presencia.settings(), presencia.today()]);
      return { settings, today };
    },
    onSignedOut,
    [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [needReason, setNeedReason] = useState(false);
  const [reason, setReason] = useState('');
  const [historyTick, setHistoryTick] = useState(0);

  const today = state.data?.today ?? null;
  const geo = state.data?.settings.attendanceMode === 'GEOLOCATION_BASED';
  const checkingOut = !!today?.checkInTime;
  const done = !!today?.checkOutTime;

  const mark = async () => {
    if (busy || done) return;
    if (needReason && !reason.trim()) {
      setError('Please enter a reason.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const why = needReason ? reason.trim() : undefined;
      if (geo) {
        const { coords } = await position();
        if (checkingOut) await presencia.checkOutGeo(coords.latitude, coords.longitude, why);
        else await presencia.checkInGeo(coords.latitude, coords.longitude, why);
      } else if (checkingOut) await presencia.checkOut(why);
      else await presencia.checkIn(why);
      setNotice(checkingOut ? 'Checked out. See you tomorrow!' : 'Checked in. Have a great day!');
      setNeedReason(false);
      setReason('');
      state.reload();
      setHistoryTick((t) => t + 1);
    } catch (e) {
      if (e instanceof SignedOutError) return onSignedOut();
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      if (e instanceof PresenciaError && /reason required/i.test(msg)) {
        setNeedReason(true);
        setError(checkingOut ? 'You are leaving early. Please add a reason.' : 'You are late. Please add a reason.');
      } else setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const label = done ? 'Done for today' : checkingOut ? 'Check Out' : 'Check In';

  return (
    <>
      <SubBar title="Mark Attendance" onBack={onBack} />
      <div className="scroll">
        <div className="content stack">
          <div className="pz-hero center" style={{ textAlign: 'center' }}>
            <div className="pz-clock">
              {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={{ opacity: 0.9 }}>
              {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          </div>

          <LoadState loading={state.loading && !state.data} error={state.error} onRetry={state.reload} />

          {state.data && (
            <div className="card stack">
              <div className="pz-times">
                <div>
                  <div className="tiny muted">Check in</div>
                  <strong>{fmtTime(today?.checkInTime)}</strong>
                </div>
                <div>
                  <div className="tiny muted">Check out</div>
                  <strong>{fmtTime(today?.checkOutTime)}</strong>
                </div>
                <div>
                  <div className="tiny muted">Office hours</div>
                  <strong>
                    {fmtTime(state.data.settings.standardCheckInTime)} – {fmtTime(state.data.settings.standardCheckOutTime)}
                  </strong>
                </div>
              </div>
              {geo && (
                <div className="row tiny muted" style={{ gap: 6 }}>
                  <Icon name="pin" size={14} /> Uses your location to confirm you are at the office.
                </div>
              )}
              {needReason && !done && (
                <textarea
                  className="input"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={checkingOut ? 'Reason for leaving early' : 'Reason for being late'}
                />
              )}
              {error && <div className="error-text small">{error}</div>}
              {notice && <div className="small pz-ok">{notice}</div>}
              {busy ? (
                <div className="center">
                  <Spinner label="Marking attendance" />
                </div>
              ) : (
                <button className={`btn block pz-mark${checkingOut ? ' out' : ''}`} disabled={done} onClick={() => void mark()}>
                  <Icon name={done ? 'check' : 'clock'} size={20} /> {label}
                </button>
              )}
            </div>
          )}

          <History onSignedOut={onSignedOut} tick={historyTick} />
        </div>
      </div>
    </>
  );
}

function History({ onSignedOut, tick }: { onSignedOut: () => void; tick: number }) {
  const [ym, setYm] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const { data, error, loading, reload } = useLoad(
    () => presencia.history(monthKey(ym.y, ym.m)),
    onSignedOut,
    [ym.y, ym.m, tick],
  );
  const step = (delta: number) => {
    const d = new Date(ym.y, ym.m + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const rows = [...(data ?? [])].sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));

  return (
    <>
      <div className="pz-cal-head" style={{ marginTop: 8 }}>
        <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous month">
          <Icon name="back" size={20} />
        </button>
        <strong>History · {monthTitle(ym.y, ym.m)}</strong>
        <button className="icon-btn" onClick={() => step(1)} aria-label="Next month">
          <Icon name="forward" size={20} />
        </button>
      </div>
      <LoadState loading={loading} error={error} onRetry={reload} />
      {!loading && !error && rows.length === 0 && <p className="muted small center">No attendance this month.</p>}
      {!loading && rows.length > 0 && (
        <div className="list">
          {rows.map((r) => (
            <HistoryRow key={r.id ?? r.attendanceDate} r={r} />
          ))}
        </div>
      )}
    </>
  );
}

const STATUS_TONE: Record<string, string> = {
  PRESENT: 'ok',
  FLEXIBLE_DAY: 'ok',
  LATE_CHECK_IN: 'warn',
  EARLY_CHECK_OUT: 'warn',
  LATE_AND_EARLY: 'warn',
  ABSENT: 'bad',
  HOLIDAY: 'info',
  ON_LEAVE: 'info',
};

function HistoryRow({ r }: { r: AttendanceRecord }) {
  const text = r.statusDisplay || r.status?.replace(/_/g, ' ').toLowerCase();
  return (
    <div className="list-item pz-hist">
      <div className="grow">
        <div>{fmtDate(r.attendanceDate)}</div>
        <div className="tiny muted">
          {fmtTime(r.checkInTime)} → {fmtTime(r.checkOutTime)}
        </div>
      </div>
      <span className={`pz-tag ${STATUS_TONE[r.status] ?? 'info'}`}>{text}</span>
    </div>
  );
}
