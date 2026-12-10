/**
 * Emoji-only messages: detection, the full-screen effect each one plays, and which have a
 * self-hosted animated Lottie (Noto Emoji Animation, CC BY 4.0) under `public/emoji/`.
 */

export type EffectKind = 'rise' | 'rain' | 'stamp' | 'wiggle' | 'tongue' | 'splash' | 'avocado' | 'roar';

const MAX_EMOJI = 3;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const FLAG = /^\p{Regional_Indicator}{2}$/u;
const KEYCAP = /^[0-9#*]️?⃣$/u;

function isEmoji(g: string): boolean {
  return PICTOGRAPHIC.test(g) || FLAG.test(g) || KEYCAP.test(g);
}

/** The emoji of a message made only of 1–3 emoji (whitespace ignored), else `null`. */
export function emojiOnly(text: string | undefined): string[] | null {
  if (!text) return null;
  const out: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (!segment.trim()) continue;
    if (!isEmoji(segment) || out.length === MAX_EMOJI) return null;
    out.push(segment);
  }
  return out.length ? out : null;
}

/** Lowercase hex code points joined by `_`, without U+FE0F, e.g. `❤️` → `2764`. */
export function emojiKey(emoji: string): string {
  return [...emoji]
    .map((c) => c.codePointAt(0)!)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('_');
}

const keys = (list: string): string[] => list.split(' ').map(emojiKey);

const EFFECTS = new Map<string, EffectKind>([
  ...keys('😢 😭 💔 😞 🥺 😔 😟 😿 ☹️ 🙁 😥').map((k) => [k, 'rain'] as const),
  ...keys('😡 🤬 😤 💢 😠 👿').map((k) => [k, 'stamp'] as const),
  ...keys('😛 😜 😝 🤪').map((k) => [k, 'wiggle'] as const),
  [emojiKey('👅'), 'tongue'],
  [emojiKey('💦'), 'splash'],
  [emojiKey('🥑'), 'avocado'],
  [emojiKey('🦁'), 'roar'],
]);

/** The effect an emoji plays: its special effect, else its mood, else `rise`. */
export function effectFor(emoji: string): EffectKind {
  return EFFECTS.get(emojiKey(emoji)) ?? 'rise';
}

/** Keep in sync with `scripts/fetch-noto-emoji.mjs`. */
export const ANIMATED: ReadonlySet<string> = new Set(
  keys(
    '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤗 🤔 🤫 😐 😏 😴 😎 🥳 😮 😱 ' +
      '😢 😭 🥺 😞 😡 🤬 😤 👍 👏 🙏 💪 ❤️ 💔 🔥 💯 🎉 👀 🦁 🥑',
  ),
);

/** URL of the animated Lottie JSON for this emoji, or `null` if there is none. */
export function animatedSrc(emoji: string): string | null {
  const key = emojiKey(emoji);
  return ANIMATED.has(key) ? `/emoji/${key}.json` : null;
}
