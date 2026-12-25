// Sinh icon PWA: khuôn mặt Lucy (cùng nét với LucyFace ở src/components/ui/Mascot.tsx) → node scripts/gen-icons.mjs → public/icons/*
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// sharp đi kèm Next (không thêm phụ thuộc mới)
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");
const OUT = join(import.meta.dirname, "../public/icons");
const eye = (x, d) => `<ellipse cx="${x}" cy="53" rx="7.2" ry="9" fill="url(#i)"/><path d="M${x + 8 * -d} 49q${7 * d}-9 ${15 * d}-1l${2.5 * d}-2" stroke="#3a2350" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${x - 2.4}" cy="49.6" r="2.8" fill="#fff"/><circle cx="${x + 2.8}" cy="56.6" r="1.5" fill="#fff"/>`;
const DEFS = `<defs>
<radialGradient id="g" cx="40%" cy="25%" r="90%"><stop offset="0" stop-color="#fff4ea"/><stop offset="1" stop-color="#ffb3cc"/></radialGradient>
<radialGradient id="h" cx="38%" cy="18%" r="95%"><stop offset="0" stop-color="#a3674a"/><stop offset=".45" stop-color="#6b3f2a"/><stop offset="1" stop-color="#4c2a1c"/></radialGradient>
<radialGradient id="s" cx="45%" cy="38%" r="75%"><stop offset="0" stop-color="#ffe8d6"/><stop offset=".65" stop-color="#ffd9bf"/><stop offset="1" stop-color="#f6b996"/></radialGradient>
<linearGradient id="i" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="#3b2168"/><stop offset=".5" stop-color="#5a3a8c"/><stop offset="1" stop-color="#b99af2"/></linearGradient>
<radialGradient id="w" cx="38%" cy="15%" r="95%"><stop offset="0" stop-color="#e2d3ff"/><stop offset=".6" stop-color="#b99af2"/><stop offset="1" stop-color="#8f6fd6"/></radialGradient>
</defs>`;
const FACE = `<path d="M34 130V100q0-20 26-20t26 20v30z" fill="url(#w)"/>
<path d="M17 50C14 22 34 8 60 8s46 14 43 42c1 10 3 18-2 27-4 6-13 7-20 2H39c-7 5-16 4-20-2-5-9-3-17-2-27z" fill="url(#h)" stroke="#4c2a1c" stroke-width="1.5"/>
<path d="M28 46c0-18 13-28 32-28s32 10 32 28c0 20-13 32-32 32S28 66 28 46z" fill="url(#s)"/>
<ellipse cx="37" cy="63.5" rx="6" ry="3.8" fill="#ff8fa3" opacity=".75"/><ellipse cx="83" cy="63.5" rx="6" ry="3.8" fill="#ff8fa3" opacity=".75"/>
${eye(46, -1)}${eye(74, 1)}
<path d="M59 61.500q1 1 2 0" stroke="#e8997a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<path d="M53.500 65.500q6.500 2 13 0-1 6.500-6.500 6.500t-6.500-6.500z" fill="#d9536c" stroke="#8c2740" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M26 54C20 30 36 13 60 13s40 17 34 41c-1-8-4-13-8-17-3 4-9 6-15 5 2-2 3-4 3-7-8 7-22 10-34 7-6 2-11 6-14 12z" fill="url(#h)"/>
<path d="M26 48c-5 12-4 24 3 30 5-6 4-18 5-31zM94 48c5 12 4 24-3 30-5-6-4-18-5-31z" fill="#6b3f2a"/>
<path d="M36 26q9-9 24-9" stroke="#d49a78" stroke-width="4" fill="none" stroke-linecap="round" opacity=".75"/>
<path d="M40 41q5-4 10-2M80 41q-5-4-10-2" stroke="#4c2a1c" stroke-width="2.2" fill="none" stroke-linecap="round"/>
<g transform="rotate(18 86 27)"><path d="M86 27 75 20.500q-2 6.500 0 13zM86 27l11-6.500q2 6.500 0 13z" fill="#ff7fb0" stroke="#c9427c" stroke-width="1.5" stroke-linejoin="round"/><circle cx="86" cy="27" r="3.400" fill="#ffb3d2" stroke="#c9427c" stroke-width="1.5"/></g>`.replace(/(\d\.\d)00\b/g, "$1");
/** `scale`: cỡ khuôn mặt; `r`: bo góc nền (0 = kín khung). Bản maskable thu nhỏ để cả đầu nằm trong vùng an toàn (chừa 20%). */
const svg = (scale, r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${DEFS}<clipPath id="c"><rect width="120" height="120" rx="${r}"/></clipPath><g clip-path="url(#c)"><rect width="120" height="120" fill="url(#g)"/><g transform="translate(60 62) scale(${scale}) translate(-60 -46)">${FACE}</g></g></svg>`;
const png = (name, size, s) => sharp(Buffer.from(s), { density: (72 * size) / 120 }).resize(size, size).png({ compressionLevel: 9 }).toFile(join(OUT, name));

mkdirSync(OUT, { recursive: true });
await Promise.all([png("icon-192.png", 192, svg(1.1, 26)), png("icon-512.png", 512, svg(1.1, 26)), png("maskable-512.png", 512, svg(0.8, 0)), png("apple-touch-icon.png", 180, svg(1.05, 0))]);
writeFileSync(join(OUT, "icon.svg"), svg(1.1, 26).replace(/\n/g, ""));
console.log("✓ icons → public/icons");
