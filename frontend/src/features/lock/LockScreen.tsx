/**
 * Presented as an "Organization API Access" admin prompt inside the assistant. A wrong password
 * shows "Incorrect password" and stays here.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Spinner } from '@/components/ui';
import { attemptUnlock } from '@/services/session';
import { useSession } from '@/state/session';

export function LockScreen() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const setPhase = useSession((s) => s.setPhase);
  const setPendingRef = useSession((s) => s.setPendingRef);

  useEffect(() => inputRef.current?.focus(), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError('');
    const pw = password;
    setPassword('');
    inputRef.current?.blur();
    if (!(await attemptUnlock(pw))) {
      setBusy(false);
      // A failed load after a correct password returns to the assistant; only a wrong one stays here.
      if (useSession.getState().phase === 'lock') {
        setError('Incorrect password');
        inputRef.current?.focus();
      }
    }
  };

  const cancel = () => {
    setPendingRef(null);
    setPhase('tasks');
  };

  return (
    <div className="screen assistant">
      <form className="center lock stack" onSubmit={submit} style={{ flex: 1, justifyContent: 'flex-start' }}>
        <div className="lock-icon">
          <Icon name="lock" size={32} />
        </div>
        <h2 style={{ margin: 0 }}>Organization API Access</h2>
        <p className="muted small" style={{ margin: 0, maxWidth: 320 }}>
          To view Organization API Access, please provide your superadmin password.
        </p>
        <input
          ref={inputRef}
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError('');
          }}
          aria-label="Superadmin password"
          placeholder="Superadmin password"
          disabled={busy}
          style={{ maxWidth: 320, textAlign: 'center' }}
        />
        {error && (
          <span className="error-text" role="alert">
            {error}
          </span>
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
