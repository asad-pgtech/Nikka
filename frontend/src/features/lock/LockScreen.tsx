/** Superadmin password prompt. A wrong password stays here with an error. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Spinner } from '@/components/ui';
import { attemptUnlock } from '@/services/session';
import { useSession } from '@/state/session';

export function LockScreen() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const setPhase = useSession((s) => s.setPhase);
  const setPendingRef = useSession((s) => s.setPendingRef);

  useEffect(() => inputRef.current?.focus(), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    const pw = password;
    setPassword('');
    inputRef.current?.blur();
    setFailed(false);
    const ok = await attemptUnlock(pw);
    if (!ok && useSession.getState().phase === 'lock') {
      setBusy(false);
      setFailed(true);
      inputRef.current?.focus();
    }
  };

  const cancel = () => {
    setPendingRef(null);
    setPhase('presencia');
  };

  return (
    <div className="screen">
      <form className="center lock stack" onSubmit={submit} style={{ flex: 1, justifyContent: 'flex-start' }}>
        <div className="lock-icon">
          <Icon name="lock" size={32} />
        </div>
        <h2 style={{ margin: 0 }}>Superadmin Access</h2>
        <p className="muted small" style={{ margin: 0 }}>
          To access as Superadmin Provide your Password
        </p>
        <input
          ref={inputRef}
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setFailed(false);
          }}
          aria-label="Password"
          placeholder="Password"
          disabled={busy}
          style={{ maxWidth: 320, textAlign: 'center' }}
        />
        {failed && (
          <div className="error-text" role="alert">
            Incorrect Password, Contact Administration!
          </div>
        )}
        {busy ? (
          <Spinner label="Verifying" />
        ) : (
          <div className="row" style={{ maxWidth: 320, width: '100%' }}>
            <button type="button" className="btn secondary grow" onClick={cancel}>
              Cancel
            </button>
            <button type="submit" className="btn grow" disabled={!password}>
              Continue
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
