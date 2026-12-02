/**
 * The decoy (spec F2): a working Presencia employee app (attendance, leave and holiday calendars)
 * talking to the real Presencia API through our relay. Seven taps on the "Presencia" title
 * (the last one after a 2-second pause) open the superadmin lock screen.
 */
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Spinner } from '@/components/ui';
import { useSecretTap } from '@/hooks/useSecretTap';
import { loadSession, login, logout, PresenciaError, SignedOutError } from '@/lib/api/presencia';
import { useSession } from '@/state/session';
import { AttendanceScreen } from './AttendanceScreen';
import { HolidayScreen } from './HolidayScreen';
import { HomeScreen } from './HomeScreen';
import { LeaveScreen } from './LeaveScreen';

export type View = 'home' | 'attendance' | 'leave' | 'holidays';

export function PresenciaApp() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [view, setView] = useState<View>('home');

  useEffect(() => {
    void loadSession().then((s) => setSignedIn(!!s));
  }, []);

  const signedOut = useCallback(() => {
    setView('home');
    setSignedIn(false);
  }, []);

  if (signedIn === null) return <div className="screen presencia" />;
  if (!signedIn) return <LoginScreen onDone={() => setSignedIn(true)} />;

  const back = () => setView('home');
  return (
    <div className="screen presencia">
      {view === 'home' && (
        <HomeScreen
          onOpen={setView}
          onSignedOut={signedOut}
          onLogout={() => void logout().then(signedOut)}
        />
      )}
      {view === 'attendance' && <AttendanceScreen onBack={back} onSignedOut={signedOut} />}
      {view === 'leave' && <LeaveScreen onBack={back} onSignedOut={signedOut} />}
      {view === 'holidays' && <HolidayScreen onBack={back} onSignedOut={signedOut} />}
    </div>
  );
}

/** Header with the hidden unlock gesture (7 taps on the title, pausing 2s before the last). */
export function BrandBar({ right }: { right?: ReactNode }) {
  const setPhase = useSession((s) => s.setPhase);
  const onTitleTap = useSecretTap(useCallback(() => setPhase('lock'), [setPhase]));
  return (
    <header className="topbar pz-brand">
      <img src="/icons/icon-192.png" alt="" width={30} height={30} />
      <h1 onClick={onTitleTap}>Presencia</h1>
      {right}
    </header>
  );
}

export function SubBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label="Back">
        <Icon name="back" />
      </button>
      <h2>{title}</h2>
    </header>
  );
}

/** Load data for a screen; a dead Presencia session sends the user back to sign-in. */
export function useLoad<T>(load: () => Promise<T>, onSignedOut: () => void, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    load()
      .then((d) => live && setData(d))
      .catch((e: unknown) => {
        if (!live) return;
        if (e instanceof SignedOutError) onSignedOut();
        else setError(e instanceof PresenciaError ? e.message : 'Something went wrong.');
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [...deps, tick]);

  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading) return <div className="center" style={{ padding: 24 }}><Spinner /></div>;
  if (!error) return null;
  return (
    <div className="card pz-error">
      <span>{error}</span>
      <button className="btn small secondary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function LoginScreen({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      setPassword('');
      onDone();
    } catch (err) {
      setError(err instanceof PresenciaError ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen presencia">
      <BrandBar />
      <div className="scroll">
        <form className="content stack pz-login" onSubmit={submit}>
          <div className="pz-hero">
            <h2 style={{ margin: 0 }}>Welcome back</h2>
            <p style={{ margin: '6px 0 0', opacity: 0.9 }}>Sign in with your Presencia account.</p>
          </div>
          <label className="stack" style={{ gap: 6 }}>
            <span className="small muted">Email</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              disabled={busy}
            />
          </label>
          <label className="stack" style={{ gap: 6 }}>
            <span className="small muted">Password</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              disabled={busy}
            />
          </label>
          {error && <div className="error-text small">{error}</div>}
          <button className="btn block" type="submit" disabled={busy || !email.trim() || !password}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
