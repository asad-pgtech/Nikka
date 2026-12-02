/** Password gate: wrong passwords stay on the lock screen; the right one unlocks. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createVault } from '@/lib/crypto/vault';
import { deleteDatabase, setVaultMeta } from '@/lib/storage/db';
import { useSession } from '@/state/session';
import { attemptUnlock, lock, UNLOCK_FLOOR_MS } from './session';

vi.mock('./config', () => ({
  getServerConfig: async () => ({
    max_file_bytes: 1, chunk_bytes: 1, max_payload_bytes: 1, autolock_default_seconds: 120, media_ttl_days: 30, vapid_public_key: null,
  }),
}));

const PASSWORD = 'the-real-password';

beforeEach(async () => {
  await deleteDatabase();
  const { meta } = await createVault(PASSWORD, 50_000);
  await setVaultMeta(meta);
});

describe('password gate', () => {
  it('wrong passwords stay on the lock screen', async () => {
    for (const pw of ['wrong', 'the-real-passwor', 'THE-REAL-PASSWORD', '']) {
      useSession.setState({ phase: 'lock' });
      expect(await attemptUnlock(pw)).toBe(false);
      expect(useSession.getState().phase).toBe('lock');
    }
  });

  it('the right password unlocks', async () => {
    useSession.setState({ phase: 'lock' });
    const started = performance.now();
    await attemptUnlock(PASSWORD).catch(() => false);
    expect(performance.now() - started).toBeGreaterThanOrEqual(UNLOCK_FLOOR_MS - 5);
    expect(useSession.getState().phase).not.toBe('lock');
    lock();
  });
});
