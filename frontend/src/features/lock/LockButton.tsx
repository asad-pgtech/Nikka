import { Icon } from '@/components/Icon';
import { lock } from '@/services/session';

/** Locks the hidden chat and returns to Presencia. `compact` shows only the icon (cramped headers). */
export function LockButton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <button className="icon-btn" onClick={lock} aria-label="Lock">
        <Icon name="lock" size={22} />
      </button>
    );
  }
  return (
    <button className="btn small secondary" onClick={lock} style={{ gap: 6 }}>
      <Icon name="lock" size={16} /> Lock
    </button>
  );
}
