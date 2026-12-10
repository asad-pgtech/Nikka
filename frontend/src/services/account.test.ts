import { afterEach, describe, expect, it, vi } from 'vitest';
import { wipeDevice } from './account';

afterEach(() => vi.unstubAllGlobals());

describe('wipeDevice', () => {
  it('deletes the animated emoji cache', async () => {
    const del = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', { delete: del });
    await wipeDevice(async () => undefined);
    expect(del).toHaveBeenCalledWith('emoji-v1');
  });
});
