import { describe, expect, it } from 'vitest';
import { reminderText } from './reminder';

const at = (h: number, m: number) => reminderText(new Date(2026, 11, 2, h, m, 30));

describe('reminderText', () => {
  it('maps the time of day to the right reminder', () => {
    expect(at(0, 0)).toMatch(/^Vote for the Lunch/);
    expect(at(9, 0)).toMatch(/^Vote for the Lunch/);
    expect(at(9, 1)).toMatch(/^Mark your Check-In/);
    expect(at(19, 30)).toMatch(/^Mark your Check-In/);
    expect(at(19, 31)).toMatch(/^Mark your Check-out/);
    expect(at(23, 59)).toMatch(/^Mark your Check-out/);
  });
});
