// Downloads the animated emoji (Lottie JSON) the app self-hosts into public/emoji/<key>.json.
// Source: Noto Emoji Animation by Google (https://googlefonts.github.io/noto-emoji-animation/),
// licensed CC BY 4.0. Run once from frontend/: `node scripts/fetch-noto-emoji.mjs`, then commit.
// Keep EMOJI in sync with ANIMATED in src/domain/emojiEffects.ts.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const EMOJI =
  '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤗 🤔 🤫 😐 😏 😴 😎 🥳 😮 😱 ' +
  '😢 😭 🥺 😞 😡 🤬 😤 👍 👏 🙏 💪 ❤️ 💔 🔥 💯 🎉 👀 🦁 🥑';

const out = fileURLToPath(new URL('../public/emoji/', import.meta.url));
await mkdir(out, { recursive: true });

const cps = (e) => [...e].map((c) => c.codePointAt(0)).filter((cp) => cp !== 0xfe0f);
const hex = (list) => list.map((cp) => cp.toString(16)).join('_');

const missing = [];
for (const emoji of EMOJI.split(' ')) {
  const list = cps(emoji);
  const key = hex(list);
  // Noto names some files with FE0F after the base code point (e.g. 2764_fe0f).
  const remotes = [key, [list[0].toString(16), 'fe0f', ...list.slice(1).map((c) => c.toString(16))].join('_')];
  let saved = false;
  for (const remote of remotes) {
    const res = await fetch(`https://fonts.gstatic.com/s/e/notoemoji/latest/${remote}/lottie.json`);
    if (!res.ok) continue;
    await writeFile(`${out}${key}.json`, JSON.stringify(await res.json()));
    saved = true;
    break;
  }
  if (!saved) missing.push(emoji);
}
console.log(missing.length ? `Missing: ${missing.join(' ')}` : 'All saved');
