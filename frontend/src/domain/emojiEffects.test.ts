import { describe, expect, it, vi } from 'vitest';
import { animatedSrc, effectFor, emojiKey, emojiOnly } from './emojiEffects';

describe('emojiOnly', () => {
  it('returns graphemes for 1–3 emoji, ignoring whitespace', () => {
    expect(emojiOnly('❤️')).toEqual(['❤️']);
    expect(emojiOnly(' 😂😂 ')).toEqual(['😂', '😂']);
  });

  it('treats skin tones, flags, ZWJ sequences and keycaps as one emoji', () => {
    expect(emojiOnly('👍🏽🇧🇩')).toEqual(['👍🏽', '🇧🇩']);
    expect(emojiOnly('👩‍❤️‍👨')).toEqual(['👩‍❤️‍👨']);
    expect(emojiOnly('1️⃣')).toEqual(['1️⃣']);
  });

  it('rejects text, digits, symbols, too many emoji and empty input', () => {
    expect(emojiOnly('😀😀😀😀')).toBeNull();
    expect(emojiOnly('haha 😂')).toBeNull();
    expect(emojiOnly('1')).toBeNull();
    expect(emojiOnly('#')).toBeNull();
    expect(emojiOnly('')).toBeNull();
    expect(emojiOnly(undefined)).toBeNull();
  });
});

describe('effectFor', () => {
  it('gives specials and tongue-out faces their own effect', () => {
    expect(effectFor('👅')).toBe('tongue');
    expect(effectFor('😜')).toBe('tongue');
    expect(effectFor('💦')).toBe('splash');
    expect(effectFor('🥑')).toBe('avocado');
    expect(effectFor('🦁')).toBe('roar');
  });

  it('picks a mood effect, and sparkles for every other emoji', () => {
    expect(effectFor('❤️')).toBe('love');
    expect(effectFor('❤')).toBe('love');
    expect(effectFor('❤️‍🔥')).toBe('fire');
    expect(effectFor('😭')).toBe('sad');
    expect(effectFor('😡')).toBe('angry');
    expect(effectFor('😂')).toBe('laugh');
    expect(effectFor('🎉')).toBe('party');
    expect(effectFor('😱')).toBe('wow');
    expect(effectFor('🥶')).toBe('cold');
    expect(effectFor('😴')).toBe('sleepy');
    expect(effectFor('🐸')).toBe('sparkle');
  });
});

describe('assets', () => {
  it('keys code points without FE0F', () => {
    expect(emojiKey('❤️')).toBe('2764');
    expect(emojiKey('👍🏽')).toBe('1f44d_1f3fd');
  });

  it('serves animated Lottie for every Noto animated emoji, and nothing for the rest', () => {
    expect(animatedSrc('❤️')).toBe('/emoji/2764.json');
    expect(animatedSrc('🐸')).toBe('/emoji/1f438.json');
    expect(animatedSrc('🇧🇩')).toBeNull();
  });

  it('has a Lottie file on disk for every animated emoji', async () => {
    const { existsSync } = await import('node:fs');
    const { ANIMATED } = await import('./emojiEffects');
    expect(ANIMATED.size).toBeGreaterThan(800);
    const missing = [...ANIMATED].filter((k) => !existsSync(`public/emoji/${k}.json`));
    expect(missing).toEqual([]);
  });
});

describe('text-style symbols', () => {
  it('rejects symbols that render as text unless they carry U+FE0F', () => {
    for (const s of ['™', '©', '↔', '▶', '‼', '☺']) expect(emojiOnly(s)).toBeNull();
    expect(emojiOnly('☺️')).toEqual(['☺️']);
    expect(emojiOnly('‼️')).toEqual(['‼️']);
  });
});

describe('without Intl.Segmenter', () => {
  it('loads and treats every message as plain text', async () => {
    vi.resetModules();
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    try {
      const mod = await import('./emojiEffects');
      expect(mod.emojiOnly('❤️')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
