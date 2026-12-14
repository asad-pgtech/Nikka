# Emoji effects — design

Date: 2026-12-10 · Status: approved

## Intent

> **Update 2026-12-10:** the full-screen CSS effects below were built, then removed at the user's
> request. Only the big animated Lottie emoji remains.

Make emoji-only messages feel alive: the emoji shows big and animated in the chat, and a short
full-screen effect plays that matches its mood. Inspired by Telegram's animated emoji, but every
animation is original or freely licensed — no Telegram assets.

## Goals

- Emoji-only text message (1–3 emoji, nothing else) renders large, without a bubble background.
- For every Noto animated emoji (879, decided 2026-12-10; was a curated ~50), the large emoji is an animated Noto Lottie (plays 3×, only while on screen).
- When an emoji-only message appears in the open conversation (sent by me, or received live), a
  screen effect plays once, chosen by mood:
  - **happy / love** (default, also for unlisted emoji): copies rise from the bottom, bouncy.
  - **sad** (😢 😭 💔 😞 🥺 😔 …): copies fall slowly from the top like rain, slightly faded.
  - **angry** (😡 🤬 😤 💢 …): emoji stamps big in the centre, screen shakes briefly.
  - **playful** (😛 😜 😝 🤪): chat view wiggles side to side ~0.6 s, a few copies bounce up and pop.
- Special effects override the mood:
  - **👅**: the big tongue shakes ~1 s with a slight stretch; 8–12 water drops spray out, arc down
    with gravity, fade.
  - **💦**: water gushes out of the big emoji itself — no glass, beads or ripple. The emoji
    squeezes (scale pulse) 3 times over ~1.2 s; each squeeze spurts 6–8 drops out of it in an
    upward/outward fan, arcing with gravity and fading as they fall.
  - **🥑**: the big avocado wobbles, splits into two halves that tilt apart; the pit pops out,
    bounces twice and rolls off; halves snap back together. ~1.6 s.
  - **🦁**: roar — the big lion pulls back, then lunges (scale up ~1.3) with 3 curved sound-wave
    arcs spreading out of its mouth side and fading; the chat view does one short heavy shake. ~1.4 s.
- Effects are data-driven so more specials can be added later in one place.

## Non-goals

- Emoji inside sentences, reactions, and media captions trigger nothing.
- No replay when scrolling history or reopening a chat; messages already present when the
  conversation opened never animate.
- No backend or protocol change: messages stay ordinary text.

## Anti-goals

- No copied Telegram files or look-alike frame-by-frame recreations.
- No requests to third-party hosts at runtime (app runs on LAN/VPN; privacy).
- No heavy dependency (framer-motion, canvas engine). Exception, decided 2026-12-10: `lottie-web` light build
  (~48 KB gz, no `eval`) — Noto WebP was ~200 KB per emoji, Lottie ~3 KB.
- Must not block input or scrolling; effects are `pointer-events: none` and short.

## Constraints

- PWA disguised as "Presencia"; nothing in the manifest or notifications changes.
- `prefers-reduced-motion: reduce` → no screen effects and static big emoji.
- Noto Animated Emoji is CC BY 4.0 → credit line in Settings (inside the unlocked app only).
- Emoji assets must not bloat the precache: excluded from `globPatterns`, cached on first use.

## Approaches

1. **Pure CSS keyframes + small React overlay** — chosen. No dependency, cheap on old phones,
   easy to tune per mood.
2. Canvas particle engine — smoother for hundreds of particles; overkill for ~15 elements.
3. Lottie / framer-motion — richer, but 150–250 KB extra and a heavier offline cache.

Animated in-chat emoji: Noto **Lottie JSON** played by `lottie-web` light (SVG renderer), self-hosted
under `public/emoji/`. WebP was tried first and dropped for size. Never loaded from Google's CDN.

## Decided how

- Detection: `Intl.Segmenter` graphemes; emoji-only if 1–3 graphemes, each matching
  `\p{Extended_Pictographic}` / regional-indicator / keycap, whitespace ignored.
- Trigger: `Conversation` remembers message ids present at mount; a newly appended, non-deleted
  emoji-only text message (either direction) fires its effect once.
- Mood/special lookup table in `src/domain/emojiEffects.ts`; unknown emoji → default rise.
- Lottie files fetched once by a script into `frontend/public/emoji/<key>.json` and committed;
  service worker serves `/emoji/*` cache-first.

## Left to the builder

- Exact curated emoji list (~50) and their mood assignment.
- Keyframe timings, counts and easing within the ranges above.
- Large-emoji size (around 96–128 px) and layout of multi-emoji messages.
- Minimal tests only: emoji-only detection and mood lookup.
