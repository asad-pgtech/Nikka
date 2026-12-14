# Chat Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A device-local "Chat theme" setting with Classic (today) and Night Sky (crescent moon), built on a registry so new themes are cheap to add.

**Architecture:** A theme registry (`frontend/src/features/chats/themes/`) lists `{ id, name, preview, Decor? }`. The conversation screen sets `data-chat-theme` and renders the theme's optional `Decor` behind the messages; each theme's CSS overrides the existing colour variables under `.screen[data-chat-theme="<id>"]`. The choice lives in `LocalSettings.chatTheme`.

**Tech Stack:** React 18 + TypeScript, Zustand store, plain CSS, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-chat-themes-design.md`

## Global Constraints

- Default theme `'classic'`; Classic must render exactly as today (no new styles apply without `data-chat-theme="night"`).
- Only the conversation screen is themed; chat list and Settings unchanged.
- Night Sky is always dark regardless of `prefers-color-scheme`.
- `prefers-reduced-motion: reduce` → stars static.
- Night Sky values: sky `linear-gradient(180deg, #070b26, #141a46)` + `radial-gradient(120% 60% at 50% 110%, #3b2a7a, transparent 70%)`; out bubble `linear-gradient(135deg, #22d3ee, #6366f1)` with glow `0 0 16px rgb(99 102 241 / 45%)`; in bubble `#1f2557` border `#2e3577`; text `#e6e9ff`; header/composer `rgb(10 14 40 / 70%)` + `backdrop-filter: blur(10px)`; crescent `box-shadow: inset -14px 6px 0 0 #fdf1c7`, glow `drop-shadow(0 0 10px rgb(253 241 199 / 55%))`, 54px, top-right; ~38 twinkling stars, every 9th a four-point sparkle.
- Minimal tests only (project preference).
- Build with Node ≥ 20 (`PATH=~/.nvm/versions/node/v22.23.1/bin:$PATH`).

## Review Focus

- Stored `chatTheme` that no longer exists (theme removed later) → falls back to Classic, no crash. (Test in Task 1.)
- Settings saved before this feature (no `chatTheme` key) → Classic. (Test in Task 1.)
- Emoji effects layer (`.fx-layer`, z-index 40) must still draw above the Decor and messages. (Manual check, Task 2.)
- Reply quote, reactions pill, `.meta` on jumbo emoji, day separators and typing line readable on Night Sky. (Manual check, Task 2.)
- Message list must still scroll and receive taps; Decor must have `pointer-events: none`. (Manual check, Task 2.)

---

### Task 1: Theme registry and setting

**Files:**
- Create: `frontend/src/features/chats/themes/index.ts`
- Create: `frontend/src/features/chats/themes/themes.test.ts`
- Modify: `frontend/src/domain/types.ts:98-102` (`LocalSettings`)
- Modify: `frontend/src/state/chat.ts:15` (`DEFAULT_SETTINGS`)

**Interfaces:**
- Produces: `type ChatThemeId = 'classic' | 'night'`; `interface ChatTheme { id: ChatThemeId; name: string; preview: string /* CSS background for the picker tile */; Decor?: ComponentType }`; `CHAT_THEMES: readonly ChatTheme[]` (Classic first); `chatTheme(id: string | undefined): ChatTheme`; `LocalSettings.chatTheme: ChatThemeId`.

- [ ] **Step 1: Write the failing test** `themes.test.ts`

```ts
expect(chatTheme(undefined).id).toBe('classic');
expect(chatTheme('gone').id).toBe('classic');
expect(chatTheme('night').id).toBe('night');
expect(CHAT_THEMES[0].id).toBe('classic');
```

- [ ] **Step 2:** `npx vitest run src/features/chats/themes` → FAIL (module missing).
- [ ] **Step 3:** Implement registry (Night Sky entry without `Decor` for now; Task 2 adds it). Add `chatTheme: 'classic'` to `DEFAULT_SETTINGS`; `ChatThemeId` imported into `types.ts` as a type.
- [ ] **Step 4:** Test passes; `npx tsc --noEmit -p .` clean.
- [ ] **Step 5: Commit** `feat: chat theme registry and setting`

### Task 2: Night Sky theme on the conversation screen

**Files:**
- Create: `frontend/src/features/chats/themes/NightSkyDecor.tsx`
- Create: `frontend/src/features/chats/themes/night.css`
- Modify: `frontend/src/features/chats/themes/index.ts` (attach `Decor: NightSkyDecor`, import `./night.css`)
- Modify: `frontend/src/features/chats/Conversation.tsx` (root `<div className="screen">`)
- Modify: `frontend/src/styles/global.css` (only if a shared rule is needed for layering)

**Interfaces:**
- Consumes: `chatTheme()`, `useChat((s) => s.settings.chatTheme)`.
- Produces: `NightSkyDecor(): JSX.Element` — `<div className="chat-decor" aria-hidden>` with stars + `.moon.crescent`; positioned `absolute; inset: 0; z-index: 0; pointer-events: none`.

- [ ] **Step 1:** Conversation root gets `data-chat-theme={theme.id}` and renders `{theme.Decor && <theme.Decor />}` as its first child; `.screen` needs `position: relative`, and `.topbar`, `.messages`, `.typing`, `.composer` sit above the decor (`position: relative; z-index: 1`) — scope this to `.screen[data-chat-theme]:not([data-chat-theme="classic"])` so Classic is untouched.
- [ ] **Step 2:** `NightSkyDecor`: 38 stars with random `left/top` %, size 1–2.6px, twinkle duration 2.5–5.5s, negative delay; memoise positions per mount (`useMemo`). Every 9th star a four-point sparkle. Moon per Global Constraints.
- [ ] **Step 3:** `night.css`: all rules under `.screen[data-chat-theme="night"]` — override `--text`, `--text-2`, `--bubble-in`, `--bubble-in-text`, `--bubble-out`, `--bubble-out-text`, `--surface`, `--border`, `--bg`; sky background; out-bubble gradient + glow; in-bubble border; frosted `.topbar` and `.composer`; composer textarea dark; day separator pill `rgb(255 255 255 / 10%)`; `color-scheme: dark`. Twinkle keyframes inside `@media (prefers-reduced-motion: no-preference)`.
- [ ] **Step 4: Verify** `npx tsc --noEmit -p .` clean, `npx vitest run` green, `npm run build` succeeds. Temporarily set `chatTheme: 'night'` via Settings (after Task 3) or devtools and check the Review Focus items by eye.
- [ ] **Step 5: Commit** `feat: Night Sky chat theme`

### Task 3: Theme picker in Settings

**Files:**
- Modify: `frontend/src/features/settings/SettingsScreen.tsx` (new `ChatThemeRow`, placed in a new "Appearance" section above "Privacy")
- Modify: `frontend/src/styles/global.css` (`.theme-tiles`, `.theme-tile`, `.theme-tile.selected`)

**Interfaces:**
- Consumes: `CHAT_THEMES`, `useChat((s) => s.settings.chatTheme)`, `ctrl.updateSettings({ chatTheme })`.

- [ ] **Step 1:** `ChatThemeRow`: row titled "Chat theme"; a row of tiles (≈72×96px, radius 12px, `background: theme.preview`, name under it), `role="radio"` in a `role="radiogroup"`, `aria-checked`, selected tile outlined with `--accent` (2px). Tap → `updateSettings({ chatTheme: id })`.
- [ ] **Step 2:** Previews: Classic tile = today's `--bg` with one blue and one white mini bubble; Night tile = sky gradient with a few dots and a small crescent (CSS only, in the `preview` string plus a tile class if needed).
- [ ] **Step 3: Verify** tsc clean, build succeeds; manually switch themes and reopen a chat.
- [ ] **Step 4: Commit** `feat: chat theme picker in Settings`
