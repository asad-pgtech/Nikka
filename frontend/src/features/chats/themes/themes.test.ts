import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/state/chat';
import { CHAT_THEMES, chatTheme, DEFAULT_CHAT_THEME } from './index';

describe('chatTheme', () => {
  it('defaults to Night Sky, also for missing or unknown ids', () => {
    expect(DEFAULT_CHAT_THEME).toBe('night');
    expect(DEFAULT_SETTINGS.chatTheme).toBe('night');
    expect(chatTheme(undefined).id).toBe('night');
    expect(chatTheme('gone').id).toBe('night');
  });

  it('offers Night Sky, Classic, Doodle and Aurora', () => {
    expect(CHAT_THEMES.map((t) => t.id)).toEqual(['night', 'classic', 'doodle', 'aurora']);
    expect(chatTheme('aurora').id).toBe('aurora');
  });
});
