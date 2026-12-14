/**
 * Chat screen themes. To add one: give it an id here, an entry in CHAT_THEMES, and a CSS block scoped to
 * `.screen[data-chat-theme="<id>"]` that overrides the colour variables. `Decor` is optional: a component
 * drawn behind the messages (never interactive).
 */
import type { ComponentType } from 'react';
import { NightSkyDecor } from './NightSkyDecor';
import './night.css';

export type ChatThemeId = 'classic' | 'night';

export interface ChatTheme {
  id: ChatThemeId;
  name: string;
  /** CSS `background` for the Settings picker tile. */
  preview: string;
  Decor?: ComponentType;
}

const CLASSIC: ChatTheme = { id: 'classic', name: 'Classic', preview: 'var(--bg)' };

export const CHAT_THEMES: readonly ChatTheme[] = [
  CLASSIC,
  {
    id: 'night',
    name: 'Night Sky',
    preview: 'radial-gradient(120% 60% at 50% 110%, #3b2a7a, transparent 70%), linear-gradient(180deg, #070b26, #141a46)',
    Decor: NightSkyDecor,
  },
];

/** The theme for a stored id; unknown or missing ids (e.g. a removed theme) fall back to Classic. */
export function chatTheme(id: string | undefined): ChatTheme {
  return CHAT_THEMES.find((t) => t.id === id) ?? CLASSIC;
}
