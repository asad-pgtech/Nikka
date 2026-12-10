import { describe, expect, it } from 'vitest';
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
  it('picks special effects first', () => {
    expect(effectFor('👅')).toBe('tongue');
    expect(effectFor('💦')).toBe('splash');
    expect(effectFor('🥑')).toBe('avocado');
    expect(effectFor('🦁')).toBe('roar');
  });

  it('picks the mood, defaulting to rise', () => {
    expect(effectFor('😭')).toBe('rain');
    expect(effectFor('😡')).toBe('stamp');
    expect(effectFor('😜')).toBe('wiggle');
    expect(effectFor('❤️')).toBe('rise');
    expect(effectFor('❤')).toBe('rise');
    expect(effectFor('🍕')).toBe('rise');
  });
});

describe('assets', () => {
  it('keys code points without FE0F', () => {
    expect(emojiKey('❤️')).toBe('2764');
    expect(emojiKey('👍🏽')).toBe('1f44d_1f3fd');
  });

  it('serves animated Lottie only for the curated set', () => {
    expect(animatedSrc('❤️')).toBe('/emoji/2764.json');
    expect(animatedSrc('🍕')).toBeNull();
  });
});
