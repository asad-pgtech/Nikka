import { useEffect } from 'react';
import { Spinner } from '@/components/ui';
import { AssistantScreen } from '@/features/assistant/AssistantScreen';
import { ChatShell } from '@/features/chats/ChatShell';
import { LockScreen } from '@/features/lock/LockScreen';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { useAutoLock } from '@/hooks/useAutoLock';
import { getVaultMeta } from '@/lib/storage/db';
import { useSession } from '@/state/session';
import { getController, hasController } from '@/services/session';

const PARAM_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Notification taps arrive as `/?ref=…` (cold start) or a service-worker message (warm). */
function takeNotificationRef(): string | null {
  const url = new URL(location.href);
  const ref = url.searchParams.get('ref');
  if (ref) {
    url.searchParams.delete('ref');
    history.replaceState(null, '', url.pathname + url.search);
  }
  return ref && PARAM_RE.test(ref) ? ref : null;
}

export function App() {
  const phase = useSession((s) => s.phase);
  const setPhase = useSession((s) => s.setPhase);
  const setPendingRef = useSession((s) => s.setPendingRef);

  useAutoLock(phase === 'unlocked' || phase === 'unlocking');

  useEffect(() => {
    void (async () => {
      const ref = takeNotificationRef();
      if (!(await getVaultMeta())) {
        setPhase('onboarding');
        return;
      }
      // A notification tap lands on the assistant (owner's choice); the ref is kept so a later
      // manual unlock opens that conversation.
      if (ref) setPendingRef(ref);
      setPhase('tasks');
    })();
  }, [setPhase, setPendingRef]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; ref?: string } | null;
      if (data?.type !== 'open-ref') return;
      if (typeof data.ref !== 'string' || !PARAM_RE.test(data.ref)) return;
      setPendingRef(data.ref);
      const current = useSession.getState().phase;
      if (current === 'unlocked' && hasController()) getController().resolvePendingRef();
      // Locked: stay on whatever is showing (normally the assistant).
      // While unlocking, the controller resolves the ref after its first sync.
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [setPhase, setPendingRef]);

  switch (phase) {
    case 'boot':
      return null;
    case 'onboarding':
      return <Onboarding />;
    case 'tasks':
      return <AssistantScreen />;
    case 'lock':
      return <LockScreen />;
    case 'unlocking':
      return (
        <div className="screen center">
          <Spinner label="Opening" />
        </div>
      );
    case 'unlocked':
      return hasController() ? <ChatShell /> : null;
  }
}
