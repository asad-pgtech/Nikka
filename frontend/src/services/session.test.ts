import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createVault } from '@/lib/crypto/vault';
import { deleteDatabase, setVaultMeta } from '@/lib/storage/db';
import { useSession } from '@/state/session';
import { attemptUnlock } from './session';

vi.mock('./config', () => ({
  getServerConfig: async () => ({
    max_file_bytes: 1, chunk_bytes: 1, max_payload_bytes: 1, autolock_default_seconds: 120, media_ttl_days: 30, vapid_public_key: null,
  }),
}));

beforeEach(async () => {
  await deleteDatabase();
  const { meta } = await createVault('the-real-password', 50_000);
  await setVaultMeta(meta);
});

describe('password gate', () => {
  it('a wrong password fails and stays on the lock screen', async () => {
    useSession.setState({ phase: 'lock' });
    expect(await attemptUnlock('wrong')).toBe(false);
    expect(useSession.getState().phase).toBe('lock');
  });
});
