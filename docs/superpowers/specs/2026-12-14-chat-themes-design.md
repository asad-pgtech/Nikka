# Chat themes — design

Date: 2026-12-14 · Status: approved

## Intent

The chat screen looks plain. Users should be able to pick an attractive background theme for it in
Settings. The first new theme is **Night Sky** (crescent moon). More themes will follow, so adding one
must be cheap.

## Goals

- Settings → "Chat theme": pick between **Classic** (today's look) and **Night Sky**.
- Night Sky matches the approved mockup (`.superpowers/brainstorm/.../night-sky-moon.html`, option A):
  - deep navy sky (`#070b26` → `#141a46`) with a soft violet glow at the bottom;
  - ~38 stars that twinkle slowly at random rates, a few drawn as four-point sparkles;
  - a warm glowing crescent moon top-right, fixed behind the messages (does not scroll);
  - outgoing bubbles: cyan → indigo gradient with a soft glow; incoming: `#1f2557` with a `#2e3577` border;
  - frosted (blurred, translucent navy) header and composer; light text.
- Adding a theme = one registry entry + one CSS block (+ optional decoration component).

## Non-goals

- No per-chat themes, no syncing a theme to the other person, no server change.
- No custom photo wallpapers, no user-editable colours.
- Chat list, Settings and other screens keep the app's normal look.

## Anti-goals

- Emoji effects, reply quotes, reactions, the "seen" info and day separators must stay readable on every
  theme.
- Classic must look exactly as it does today; nobody's chat changes after the update until they pick a theme.

## Update 2026-12-14 (after first deploy)

- Added **Doodle** and **Aurora** (mockups B and C). Picker order: Night Sky, Classic, Doodle, Aurora.
- **Night Sky is now the default**, also for stored ids that no longer exist. Users who explicitly chose
  Classic keep it; everyone else sees Night Sky after updating. This supersedes the "Classic default" lines below.

## Decisions

- **Approach 1 (chosen):** a theme registry. Each theme is an entry `{ id, name, preview, Decor? }` in
  `frontend/src/features/chats/themes/`, plus a CSS block scoped to `.screen[data-chat-theme="<id>"]` that
  overrides the existing colour variables (`--bubble-out`, `--bubble-in`, `--text`, …) and adds anything
  extra (gradients, glows, blur). `Decor` is an optional React component rendered behind the message list
  (Night Sky: stars + moon).
  - Rejected 2 (data-only colour tokens): moving parts (twinkle, moon) don't fit, so Night Sky would need
    special-casing anyway.
  - Rejected 3 (image wallpapers): heavier, blurry on some screens, nothing moves.
- **Storage:** device-local `LocalSettings.chatTheme` (default `'classic'`), like read receipts. Unknown ids
  (e.g. a theme later removed) fall back to Classic.
- **Scope:** only the conversation screen gets `data-chat-theme`.
- **Light/dark:** Night Sky is always dark, regardless of the phone's setting. Classic keeps following it.
- **Reduced motion:** stars are static when the user prefers reduced motion.
- **Picker:** a "Chat theme" row in Settings with a small preview tile per theme (mini sky / mini classic),
  tap to select, the selected one outlined.

## Left to the builder

- Exact star placement algorithm (random but stable per mount is fine) and tile artwork.
- Whether `Decor` stars use DOM nodes or a single generated background; keep it light on low-end phones.
- Minimal tests only (project preference): settings default/fallback for `chatTheme`.
