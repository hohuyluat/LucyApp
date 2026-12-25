/**
 * Ảnh chất liệu (gỗ, vải, tường, cỏ…) cho cảnh 3D: lấy từ Poly Haven (CC0), thu về 512×512 và chuẩn hóa để nhuộm màu nào cũng đúng màu đó.
 * Quả địa cầu và bản đồ: ảnh vệ tinh Blue Marble của NASA (phạm vi công cộng).
 * Chạy: pnpm --filter web tex:build      (nguồn tải một lần về content/.cache/tex)
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// sharp đi kèm Next (không thêm phụ thuộc mới)
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");
const HERE = import.meta.dirname, CACHE = join(HERE, "../../../content/.cache/tex"), OUT = join(HERE, "../public/tex"), UA = { headers: { "user-agent": "lucy-content-builder/1.0" } };
/** tên dùng trong game → mã ở Poly Haven; `gray` = bỏ sắc màu gốc, chỉ giữ vân. */
const SRC = { floor: ["laminate_floor_02"], wood: ["oak_veneer_01"], plaster: ["painted_plaster_wall", true], fabric: ["hessian_230", true], tiles: ["long_white_tiles"], grass: ["leafy_grass"], stone: ["cobblestone_floor_04"], roof: ["clay_roof_tiles_02", true], bark: ["bark_brown_02"],
  brick: ["red_brick", true], blocks: ["sandstone_blocks_05", true], paving: ["pavement_03", true], slab: ["large_square_pattern_01", true], asphalt: ["asphalt_01", true], dirt: ["rocky_trail_02"] };
const SIZE = 512, MEAN = 0.4; // độ sáng trung bình (tuyến tính) sau chuẩn hóa: shader chia lại cho đúng số này (look.ts)
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
await Promise.all(Object.entries(SRC).map(async ([name, [id, gray]]) => {
  const file = join(CACHE, `${id}.jpg`);
  if (!existsSync(file) || statSync(file).size < 1e5) {
    const info = await (await fetch(`https://api.polyhaven.com/files/${id}`, UA)).json(), img = await fetch(info.Diffuse["1k"].jpg.url, UA);
    if (!img.ok) throw new Error(`${id}: ${img.status}`);
    writeFileSync(file, Buffer.from(await img.arrayBuffer()));
  }
  const { data } = await sharp(file).resize(SIZE, SIZE).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = data.length / 3, f = new Float64Array(data.length), mean = [0, 0, 0];
  for (let i = 0; i < n; i++) { const c = [0, 1, 2].map((k) => lin(data[i * 3 + k])), y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; for (let k = 0; k < 3; k++) { f[i * 3 + k] = gray ? y : c[k]; mean[k] += f[i * 3 + k] / n; } }
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(srgb(Math.min(1, (f[i] / mean[i % 3]) * MEAN)))));
  await sharp(out, { raw: { width: SIZE, height: SIZE, channels: 3 } }).jpeg({ quality: 78, mozjpeg: true }).toFile(join(OUT, `${name}.jpg`));
  console.log(`✓ ${name}.jpg ${Math.round(statSync(join(OUT, `${name}.jpg`)).size / 1024)} KB (${id})`);
}));
const EARTH = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x5400x2700.jpg", world = join(CACHE, "earth.jpg");
if (!existsSync(world) || statSync(world).size < 1e6) { const img = await fetch(EARTH, UA); if (!img.ok) throw new Error(`earth: ${img.status}`); writeFileSync(world, Buffer.from(await img.arrayBuffer())); }
// biển trong ảnh vệ tinh gần như đen: nâng sáng đất liền và nhuộm biển thành xanh
const map = await sharp(world).resize(1024, 512).modulate({ brightness: 1.3, saturation: 1.05 }).removeAlpha().raw().toBuffer();
for (let i = 0; i < map.length; i += 3) { const [r, g, b] = map.subarray(i, i + 3), k = b >= r ? Math.max(0, Math.min(1, (62 - (r + g)) / 40)) : 0; [44, 98, 142].forEach((v, j) => { map[i + j] = Math.round(map[i + j] * (1 - k) + v * k); }); }
await sharp(map, { raw: { width: 1024, height: 512, channels: 3 } }).jpeg({ quality: 74, mozjpeg: true }).toFile(join(OUT, "earth.jpg"));
console.log(`✓ earth.jpg ${Math.round(statSync(join(OUT, "earth.jpg")).size / 1024)} KB (NASA Blue Marble)`);
