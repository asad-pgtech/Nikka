import { describe, expect, it } from 'vitest';
import { createSecretTap } from './useSecretTap';

function run(gaps: number[]): number {
  let t = 1000;
  let fired = 0;
  const tap = createSecretTap(() => fired++, {}, () => t);
  for (const g of gaps) {
    t += g;
    tap();
  }
  return fired;
}

describe('secret tap', () => {
  const quick6 = [0, 200, 200, 200, 200, 200];
  it('opens on 6 quick taps then a 7th after a 2s pause', () => {
    expect(run([...quick6, 2100])).toBe(1);
  });
  it('does not open on 7 quick taps, too short or too long a pause', () => {
    expect(run([...quick6, 200])).toBe(0);
    expect(run([...quick6, 1500])).toBe(0);
    expect(run([...quick6, 6000])).toBe(0);
  });
});
