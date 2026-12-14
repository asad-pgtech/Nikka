import { Icon } from '@/components/Icon';
import { presencia } from '@/lib/api/presencia';
import { fmtTime } from './dates';
import { BrandBar, LoadState, useLoad, type View } from './PresenciaApp';

export function HomeScreen({
  onOpen,
  onSignedOut,
  onLogout,
}: {
  onOpen: (v: View) => void;
  onSignedOut: () => void;
  onLogout: () => void;
}) {
  const { data, error, loading, reload } = useLoad(
    async () => {
      const [profile, today] = await Promise.all([presencia.profile().catch(() => null), presencia.today()]);
      return { name: profile?.employeeDetailDTO?.name ?? null, today };
    },
    onSignedOut,
    [],
  );

  const today = data?.today ?? null;
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const done = !!today?.checkOutTime;
  const status = done
    ? 'Done for the day'
    : today?.checkInTime
      ? `Checked in at ${fmtTime(today.checkInTime)}`
      : 'Ready to check in for today?';
  const action = done ? 'Done Today' : today?.checkInTime ? 'Ready To Check Out' : 'Mark Attendance';

  return (
    <>
      <BrandBar
        right={
          <button className="icon-btn" onClick={onLogout} aria-label="Sign out">
            <Icon name="logout" />
          </button>
        }
      />
      <div className="scroll">
        <div className="content stack">
          <div className="pz-hero">
            <span className="pz-pill">
              <Icon name="calendar" size={14} /> {date}
            </span>
            <h2 className="pz-welcome">
              Welcome,
              <br />
              {data?.name ?? (loading ? '…' : 'there')}!
            </h2>
            <p style={{ margin: 0, opacity: 0.9 }}>Wishing you a productive and positive day ahead.</p>
          </div>

          <LoadState loading={false} error={error} onRetry={reload} />

          <div className="card pz-status">
            <div className="row" style={{ gap: 12 }}>
              <span className="pz-badge">
                <Icon name="check" size={26} />
              </span>
              <div className="grow">
                <div className="pz-status-title">Attendance Status</div>
                <div className={`small ${today?.checkInTime ? 'pz-ok' : 'muted'}`}>{loading ? 'Loading…' : status}</div>
              </div>
            </div>
            <button className="btn block" disabled={loading || done} onClick={() => onOpen('attendance')}>
              {action}
              <Icon name="forward" size={18} />
            </button>
          </div>

          <div className="pz-tiles">
            <button className="card pz-tile" onClick={() => onOpen('attendance')}>
              <Icon name="clock" size={26} />
              <span>Attendance</span>
            </button>
            <button className="card pz-tile" onClick={() => onOpen('leave')}>
              <Icon name="calendar" size={26} />
              <span>Leave Calendar</span>
            </button>
            <button className="card pz-tile" onClick={() => onOpen('holidays')}>
              <Icon name="sun" size={26} />
              <span>Holiday Calendar</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
