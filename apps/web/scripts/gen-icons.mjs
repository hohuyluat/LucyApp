// Sinh icon PWA (PNG) bằng Node thuần: node scripts/gen-icons.mjs  → public/icons/*
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const p = pixel((x + dx) / size, (y + dy) / size); r += p[0]; g += p[1]; b += p[2]; a += p[3]; }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / 4; raw[o + 1] = g / 4; raw[o + 2] = b / 4; raw[o + 3] = a / 4;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
// `pad`: vùng an toàn cho icon maskable (thu nhỏ hình để không bị cắt)
const owl = (pad, rounded) => (u, v) => {
  const BG = [15, 23, 42, 255], T = [0, 0, 0, 0];
  if (rounded && !(Math.abs(u - 0.5) <= 0.5 && Math.abs(v - 0.5) <= 0.5 && (Math.hypot(Math.max(Math.abs(u - 0.5) - 0.3, 0), Math.max(Math.abs(v - 0.5) - 0.3, 0)) <= 0.2))) return T;
  const x = (u - 0.5) / pad + 0.5, y = (v - 0.5) / pad + 0.5;
  if (inEllipse(x, y, 0.5, 0.56, 0.34, 0.36)) {
    if (inCircle(x, y, 0.38, 0.47, 0.085) || inCircle(x, y, 0.62, 0.47, 0.085)) return inCircle(x, y, 0.385, 0.475, 0.04) || inCircle(x, y, 0.625, 0.475, 0.04) ? [30, 41, 59, 255] : [255, 255, 255, 255];
    if (Math.abs(x - 0.5) < 0.035 && y > 0.56 && y < 0.64 - Math.abs(x - 0.5) * 1.2) return [245, 158, 11, 255];
    if (inEllipse(x, y, 0.5, 0.67, 0.2, 0.2)) return [253, 230, 138, 255];
    return [180, 83, 9, 255];
  }
  if ((x > 0.2 && x < 0.34 && y > 0.14 && y < 0.3 && y > 0.3 - (x - 0.2) * 1.1 + 0.0) || (x > 0.66 && x < 0.8 && y > 0.14 && y < 0.3 && y > 0.3 - (0.8 - x) * 1.1)) return [146, 64, 14, 255];
  return BG;
};
mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, owl(1, true)));
writeFileSync("public/icons/icon-512.png", png(512, owl(1, true)));
writeFileSync("public/icons/maskable-512.png", png(512, owl(0.72, false)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, owl(0.9, false)));
writeFileSync("public/icons/icon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="24" fill="#0f172a"/><path d="M30 40 22 14l24 14zM90 40l8-26-24 14z" fill="#92400e"/><ellipse cx="60" cy="66" rx="40" ry="42" fill="#b45309"/><ellipse cx="60" cy="78" rx="26" ry="28" fill="#fde68a"/><circle cx="44" cy="52" r="9" fill="#fff"/><circle cx="76" cy="52" r="9" fill="#fff"/><circle cx="45" cy="53" r="4.5" fill="#1e293b"/><circle cx="77" cy="53" r="4.5" fill="#1e293b"/><path d="M56 70l4 6 4-6z" fill="#f59e0b"/></svg>`);
console.log("✓ icons → public/icons");
