# Emoji Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emoji-only messages render big (animated Noto WebP for a curated set) and fire a one-shot, mood-matched full-screen effect, with special effects for 👅 and 💦.

**Architecture:** Pure domain module decides "is this emoji-only?" and "which effect?". `MessageBubble` renders the big emoji. A `EmojiEffects` overlay inside `Conversation` plays CSS-keyframe effects for messages appended after the conversation opened. WebP files are self-hosted in `public/emoji/` and cached by the service worker on first use.

**Tech Stack:** React 18, TypeScript, plain CSS keyframes, Workbox (existing), Vitest (node env, `*.test.ts` only).

**Spec:** `docs/superpowers/specs/2026-12-10-emoji-effects-design.md`

## Global Constraints

- No new runtime dependency. No runtime request to any third-party host.
- Emoji-only = 1–3 emoji graphemes, whitespace ignored, nothing else.
- Effects only for messages appended after the conversation mounted; never for history.
- `prefers-reduced-motion: reduce` → no screen effect, static (text) big emoji.
- Effect layer is `pointer-events: none`, removed when done (≤ 2.5 s).
- Noto Animated Emoji credit (CC BY 4.0) shown in Settings.
- `*.webp` stays out of the precache (`globPatterns` unchanged).
- Minimal tests only (project rule): detection + lookup.

## Review Focus

- Skin-tone / ZWJ / flag emoji (`👍🏽`, `👩‍❤️‍👨`, `🇧🇩`) count as ONE grapheme and are emoji-only.
- Digits and `#`, `*` (which are `\p{Emoji}`) are NOT emoji-only unless a keycap sequence (`1️⃣`).
- `❤️` vs `❤` (with/without U+FE0F) map to the same effect and the same asset file.
- Missing WebP (not in set, offline first time, 404) falls back to the text emoji, no broken image.
- Burst of several emoji messages (e.g. 5 sent fast) must not stack unboundedly: cap concurrent effects at 2.

---

### Task 1: Emoji detection and effect lookup

**Files:**
- Create: `frontend/src/domain/emojiEffects.ts`
- Test: `frontend/src/domain/emojiEffects.test.ts`

**Interfaces:**
- Produces:
  - `export type EffectKind = 'rise' | 'rain' | 'stamp' | 'wiggle' | 'tongue' | 'splash' | 'avocado' | 'roar'`
  - `export function emojiOnly(text: string | undefined): string[] | null` — graphemes (1–3) or `null`.
  - `export function effectFor(emoji: string): EffectKind` — specials first, then mood, default `'rise'`.
  - `export function emojiKey(emoji: string): string` — lowercase hex code points joined by `_`, U+FE0F removed (e.g. `❤️` → `2764`, `👍🏽` → `1f44d_1f3fd`).
  - `export const ANIMATED: ReadonlySet<string>` — `emojiKey`s that have a WebP in `public/emoji/`.
  - `export function animatedSrc(emoji: string): string | null` — `/emoji/<key>.webp` if in `ANIMATED`, else `null`.

- [ ] **Step 1: Write failing tests** in `emojiEffects.test.ts`:

```ts
expect(emojiOnly('❤️')).toEqual(['❤️']);
expect(emojiOnly(' 😂😂 ')).toEqual(['😂', '😂']);
expect(emojiOnly('👍🏽🇧🇩')).toEqual(['👍🏽', '🇧🇩']);
expect(emojiOnly('👩‍❤️‍👨')).toEqual(['👩‍❤️‍👨']);
expect(emojiOnly('1️⃣')).toEqual(['1️⃣']);
expect(emojiOnly('😀😀😀😀')).toBeNull();
expect(emojiOnly('haha 😂')).toBeNull();
expect(emojiOnly('1')).toBeNull();
expect(emojiOnly('#')).toBeNull();
expect(emojiOnly('')).toBeNull();
expect(emojiOnly(undefined)).toBeNull();
expect(effectFor('👅')).toBe('tongue');
expect(effectFor('💦')).toBe('splash');
expect(effectFor('🥑')).toBe('avocado');
expect(effectFor('🦁')).toBe('roar');
expect(effectFor('😭')).toBe('rain');
expect(effectFor('😡')).toBe('stamp');
expect(effectFor('😜')).toBe('wiggle');
expect(effectFor('❤️')).toBe('rise');
expect(effectFor('❤')).toBe('rise');
expect(effectFor('🍕')).toBe('rise');
expect(emojiKey('❤️')).toBe('2764');
expect(emojiKey('👍🏽')).toBe('1f44d_1f3fd');
expect(animatedSrc('❤️')).toBe('/emoji/2764.webp');
expect(animatedSrc('🍕')).toBeNull();
```

- [ ] **Step 2: Run** `cd frontend && npx vitest run src/domain/emojiEffects.test.ts` — expect FAIL (module not found).

- [ ] **Step 3: Implement.** Graphemes via `new Intl.Segmenter(undefined, { granularity: 'grapheme' })` on the trimmed text, dropping whitespace-only segments. A grapheme is emoji if it matches `/\p{Extended_Pictographic}/u`, or is two regional indicators, or matches keycap `/^[0-9#*]️?⃣$/u`. Lookups key on `emojiKey` so FE0F variants match. Moods:
  - rain: 😢 😭 💔 😞 🥺 😔 😟 😿 ☹️ 🙁 😥
  - stamp: 😡 🤬 😤 💢 😠 👿
  - wiggle: 😛 😜 😝 🤪
  - tongue: 👅 · splash: 💦 · avocado: 🥑 · roar: 🦁
  - `ANIMATED` (~50): 😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤗 🤔 🤫 😐 😏 😴 😎 🥳 😮 😱 😢 😭 🥺 😞 😡 🤬 😤 👍 👏 🙏 💪 ❤️ 💔 🔥 💯 🎉 👅 💦 👀 🦁 🥑

- [ ] **Step 4: Run** the same command — expect PASS.

- [ ] **Step 5: Commit** `feat: emoji-only detection and effect lookup`.

---

### Task 2: Self-hosted animated WebP assets, caching and credit

**Files:**
- Create: `frontend/scripts/fetch-noto-emoji.mjs`
- Create: `frontend/public/emoji/*.webp` (generated, committed)
- Modify: `frontend/src/sw.ts` (add route after `precacheAndRoute`)
- Modify: `frontend/src/features/settings/SettingsScreen.tsx` (credit line at bottom)

**Interfaces:**
- Consumes: the `ANIMATED` list from Task 1 (the script carries its own copy of the same emoji list; keep them identical).

- [ ] **Step 1: Write the script.** For each emoji: compute key as in `emojiKey`; download `https://fonts.gstatic.com/s/e/notoemoji/latest/<remote>/512.webp`, trying `<remote>` = key, then key with `_fe0f` re-inserted after the base code point; save to `public/emoji/<key>.webp`; print missing ones. Node 18+ `fetch`, no deps. Header comment: source + "CC BY 4.0".

- [ ] **Step 2: Run** `node scripts/fetch-noto-emoji.mjs` — expect every emoji saved; `du -sh public/emoji` reports the total (expect a few MB). Remove from `ANIMATED` (Task 1 list) any the script reports missing.

- [ ] **Step 3: Service worker cache-first** in `sw.ts`: `registerRoute(({ url }) => url.pathname.startsWith('/emoji/'), handler)` where `handler` opens cache `'emoji-v1'`, returns a match, else fetches, `put`s a clone when `ok`, returns the response. No new workbox package.

- [ ] **Step 4: Credit** in `SettingsScreen.tsx` after the status block: `<p className="tiny muted">Animated emoji: Noto Emoji Animation by Google, CC BY 4.0.</p>`

- [ ] **Step 5: Verify** `npm run build` succeeds and `grep -c webp dist/sw.js` shows no precache entries for `.webp` (route code only).

- [ ] **Step 6: Commit** `feat: self-hosted Noto animated emoji with cache-first SW route`.

---

### Task 3: Big emoji in the message bubble

**Files:**
- Create: `frontend/src/features/chats/BigEmoji.tsx`
- Modify: `frontend/src/features/chats/MessageBubble.tsx` (text body branch, bubble className)
- Modify: `frontend/src/styles/global.css`

**Interfaces:**
- Consumes: `emojiOnly`, `animatedSrc` (Task 1).
- Produces: `BigEmoji({ items }: { items: string[] })` and CSS class `.bubble.jumbo`; each glyph wrapper carries `data-emoji` so the overlay can locate the latest one (`.msg-row:last-child .jumbo`).

- [ ] **Step 1: Implement `BigEmoji`.** For each item: if `animatedSrc` is non-null and `matchMedia('(prefers-reduced-motion: reduce)')` is false, render `<img src alt={emoji} width/height 112 loading="lazy">` with `onError` swapping to the text glyph; else a `<span>` with the glyph at the same size. Size: 112 px for 1 emoji, 80 px for 2–3.

- [ ] **Step 2: Wire into `MessageBubble`.** `const big = msg.kind === 'text' && !msg.deleted && !replied ? emojiOnly(msg.body) : null`; when `big`, add `' jumbo'` to the bubble className and render `<BigEmoji items={big} />` instead of `msg.body`. Replies keep the normal bubble.

- [ ] **Step 3: CSS.** `.bubble.jumbo` — transparent background, no shadow, no padding except bottom for `.meta`; meta shown as a small pill (`background: rgba(0,0,0,.35); color:#fff; border-radius: 10px; padding: 0 6px`). Applies to both `.in` and `.out` (override the per-direction backgrounds).

- [ ] **Step 4: Verify manually** (`make dev-db`, `make dev-api`, `make dev-web`, two browser profiles): `❤️` shows a beating heart without a bubble; `🥑` shows a large static avocado; `hi ❤️` is a normal bubble; with DevTools "Emulate prefers-reduced-motion: reduce", `❤️` is static text.

- [ ] **Step 5: Commit** `feat: big animated emoji for emoji-only messages`.

---

### Task 4: Full-screen effects overlay

**Files:**
- Create: `frontend/src/features/chats/EmojiEffects.tsx`
- Create: `frontend/src/styles/effects.css` (imported from `EmojiEffects.tsx`)
- Modify: `frontend/src/features/chats/Conversation.tsx` (trigger + render overlay)

**Interfaces:**
- Consumes: `emojiOnly`, `effectFor`, `EffectKind` (Task 1); `.jumbo` / `data-emoji` (Task 3).
- Produces: `EmojiEffects({ queue, onDone }: { queue: { id: string; emoji: string; kind: EffectKind }[]; onDone: (id: string) => void })`.

- [ ] **Step 1: Trigger in `Conversation`.** `const seen = useRef<Set<string> | null>(null)`; on first non-undefined `messages`, fill it with all ids (no effects). On later changes, for each message whose id is not in `seen`: add it; if `kind === 'text'`, not deleted, and `emojiOnly(body)` is non-null, push `{ id, emoji: first grapheme, kind: effectFor(first) }` to state `effects`. Skip entirely when reduced motion is on. Keep at most 2 entries (drop the oldest). Reset `seen` when `peer` changes.

- [ ] **Step 2: Overlay.** `EmojiEffects` renders a fixed, full-viewport `div.fx-layer` (`pointer-events:none; overflow:hidden; z-index` above messages, below sheets). Each effect renders its particles with per-particle CSS variables (`--x`, `--dx`, `--delay`, `--dur`, `--rot`) chosen once with `Math.random()` in `useMemo`, and calls `onDone(id)` on a `setTimeout` equal to its longest particle (≤ 2500 ms).

- [ ] **Step 3: Effects in `effects.css`** (one keyframe set per kind, values per spec):
  - `rise`: 12 copies, start below bottom at random x, translateY to −110vh with sine sway (`--dx`), slight scale-up, fade last 20 %, 1.6–2.4 s, ease-out with small overshoot.
  - `rain`: 12 copies from above top, fall to 110vh slowly (2–2.5 s, linear), opacity .7, small sway.
  - `stamp`: one 40vmin copy in centre, scale 2.2→1 with overshoot in 250 ms, hold, fade by 1.2 s; add class `fx-shake` to `.messages` for 400 ms (±6 px translateX).
  - `wiggle`: add `fx-wiggle` to `.messages` (rotate ±2°, 3 cycles, 0.6 s); 5 copies bounce up 30–50vh and pop (scale 1.4, opacity 0) at ~0.9 s.
  - `tongue`: add `fx-lick` to the latest `.jumbo [data-emoji]` (translateX ±6 px + scaleY 1.08, ~8 cycles, 1 s); 10 drops (CSS: 8×11 px, `border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%`, light-blue radial gradient) spawned at that element's `getBoundingClientRect()` centre, flung outward (`--dx` ±60 px, up 40–80 px) then down 200 px with ease-in, fade.
  - `splash`: no glass/beads/ripple. Add `fx-gush` to the latest `.jumbo [data-emoji]`: 3 squeeze pulses (scale 1→0.9→1.08→1) at 0, 400, 800 ms. Each pulse spawns 7 drops (same drop shape as `tongue`, a bit larger) at the element's centre, launched in an upward fan (angle −150°…−30°, distance 70–130 px) then falling 220 px with ease-in, fading; total ≤ 2 s.
  - `avocado`: on the latest `.jumbo [data-emoji]` hide the glyph and draw two clipped copies (left/right halves via `clip-path: inset(0 50% 0 0)` / `inset(0 0 0 50%)`): wobble ±8° 300 ms, halves rotate apart ∓18° and translateX ∓10 px; a pit (CSS circle 30 % of glyph size, brown radial gradient) pops up 60 px, bounces twice on a baseline 40 px below, rolls off 120 px sideways while fading; halves snap back at 1.4 s, glyph restored at 1.6 s.
  - `roar`: on the latest jumbo: pull back (scale .9, 200 ms) then lunge (scale 1.3, 150 ms) and settle; 3 sound-wave arcs (CSS `border-right` 3 px curved via `border-radius: 50%`, 40→160 px, staggered 120 ms) spread from the glyph's facing side and fade; `fx-shake` on `.messages` once, ±10 px, 300 ms. Total ≤ 1.4 s.
  - All wrapped in `@media (prefers-reduced-motion: no-preference)`.

- [ ] **Step 4: Verify manually** with two browser profiles: send `😂`, `😭`, `😡`, `😜`, `👅`, `💦` — each plays its effect on both sender and receiver; reopening the chat replays nothing; 5 quick `❤️` show at most 2 effects at once; typing and scrolling work during an effect; reduced-motion emulation shows nothing. Run `npm test` and `npx tsc --noEmit` — both clean.

- [ ] **Step 5: Commit** `feat: mood-based full-screen emoji effects`.
