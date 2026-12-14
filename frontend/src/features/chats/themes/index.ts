/**
 * Chat screen themes. To add one: give it an id here, an entry in CHAT_THEMES, and a CSS block scoped to
 * `.screen[data-chat-theme="<id>"]` that overrides the colour variables. `Decor` is optional: a component
 * drawn behind the messages (never interactive). Every theme except Classic is fixed light or dark; Classic
 * follows the phone.
 */
import type { ComponentType } from 'react';
import { NightSkyDecor } from './NightSkyDecor';
import './night.css';
import './doodle.css';
import './aurora.css';

export type ChatThemeId = 'night' | 'classic' | 'doodle' | 'aurora';

export interface ChatTheme {
  id: ChatThemeId;
  name: string;
  /** CSS `background` for the Settings picker tile. */
  preview: string;
  Decor?: ComponentType;
}

/** Used for new installs and for stored ids that no longer exist. */
export const DEFAULT_CHAT_THEME: ChatThemeId = 'night';

/** Picker order. */
export const CHAT_THEMES: readonly ChatTheme[] = [
  {
    id: 'night',
    name: 'Night Sky',
    preview: 'radial-gradient(120% 60% at 50% 110%, #3b2a7a, transparent 70%), linear-gradient(180deg, #070b26, #141a46)',
    Decor: NightSkyDecor,
  },
  { id: 'classic', name: 'Classic', preview: 'var(--bg)' },
  { id: 'doodle', name: 'Doodle', preview: '#dfe9d4' },
  {
    id: 'aurora',
    name: 'Aurora',
    preview:
      'radial-gradient(120% 70% at 0% 0%, #ff8fb1, transparent 55%), radial-gradient(90% 60% at 100% 30%, #8b7bff, transparent 60%), radial-gradient(100% 70% at 30% 100%, #4cc9f0, transparent 60%), #6d5bd0',
  },
];

/** The theme for a stored id; unknown or missing ids (e.g. a removed theme) fall back to the default. */
export function chatTheme(id: string | undefined): ChatTheme {
  return CHAT_THEMES.find((t) => t.id === id) ?? CHAT_THEMES.find((t) => t.id === DEFAULT_CHAT_THEME)!;
}
