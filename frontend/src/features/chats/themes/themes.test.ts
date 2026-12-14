import { describe, expect, it } from 'vitest';
import { CHAT_THEMES, chatTheme } from './index';

describe('chatTheme', () => {
  it('falls back to Classic for missing or unknown ids', () => {
    expect(chatTheme(undefined).id).toBe('classic');
    expect(chatTheme('gone').id).toBe('classic');
    expect(chatTheme('night').id).toBe('night');
    expect(CHAT_THEMES[0].id).toBe('classic');
  });
});
