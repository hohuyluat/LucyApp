/** Bố cục và di chuyển trong thị trấn: hàm thuần, không phụ thuộc Three.js (test ở test/world3d.test.ts). Trục: +x phải, +z về phía camera. */
export interface Vec2 { x: number; z: number }
export interface Plot extends Vec2 { /** góc quay để mặt tiền hướng vào quảng trường */ ry: number; /** điểm đứng trước cửa */ door: Vec2 }

export const RING = 21;
export const WALK_LIMIT = 16.4;
export const FOUNTAIN = 3.2;
const DOOR = 15.6;
const STEP = (30 * Math.PI) / 180;
const MAX_SPAN = (236 * Math.PI) / 180;

/** n lô đất trên một cung quanh quảng trường, hở phía camera. Lô 0 ở giữa, các lô sau xen kẽ trái/phải → vùng mở sớm nằm gần nhất. */
export function plots(n: number): Plot[] {
  const step = n > 1 ? Math.min(STEP, MAX_SPAN / (n - 1)) : 0;
  return Array.from({ length: n }, (_, i) => {
    const k = Math.ceil(i / 2) * (i % 2 ? -1 : 1) + (n % 2 ? 0 : 0.5);
    return plotAt(k * step);
  });
}
/** Lô đất ở góc `a` (0 = phía bắc, trước mặt lúc bắt đầu). */
function plotAt(a: number): Plot {
  const x = Math.sin(a), z = -Math.cos(a);
  return { x: x * RING, z: z * RING, ry: Math.atan2(-x, -z), door: { x: x * DOOR, z: z * DOOR } };
}
/** Ba lô cố định phía nam (chỗ `plots` chừa trống): cửa hàng, nhà Lucy, khu trò chơi. */
export const placePlots = (): Plot[] => [148, 180, 212].map((d) => plotAt((d * Math.PI) / 180));

/** Thứ tự cố định theo level mở khóa (không theo level người chơi) để tòa nhà không đổi chỗ khi lên cấp. */
export const byUnlock = <T extends { min_level: number }>(zones: readonly T[]): T[] => zones.map((z, i) => ({ z, i })).sort((a, b) => a.z.min_level - b.z.min_level || a.i - b.i).map((x) => x.z);

/** Kéo một điểm về vùng đi được: trong quảng trường, ngoài đài phun nước. */
export function clampToPlaza(p: Vec2): Vec2 {
  const r = Math.hypot(p.x, p.z);
  if (r > WALK_LIMIT) return { x: (p.x / r) * WALK_LIMIT, z: (p.z / r) * WALK_LIMIT };
  if (r < FOUNTAIN) return r < 1e-6 ? { x: 0, z: FOUNTAIN } : { x: (p.x / r) * FOUNTAIN, z: (p.z / r) * FOUNTAIN };
  return p;
}

/** Một bước đi tới `target` (đã clamp), dài tối đa `dist`; gặp đài phun nước thì vòng theo mép, phía ngắn hơn. */
export function stepToward(p: Vec2, target: Vec2, dist: number): Vec2 {
  const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
  if (d <= dist) return { ...target };
  const next = { x: p.x + (dx / d) * dist, z: p.z + (dz / d) * dist };
  if (Math.hypot(next.x, next.z) >= FOUNTAIN) return next;
  const a = Math.atan2(p.x, p.z), b = Math.atan2(target.x, target.z);
  const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const na = a + (turn < 0 ? -1 : 1) * Math.min(Math.abs(turn), dist / FOUNTAIN);
  const r = FOUNTAIN + 0.01;
  return { x: Math.sin(na) * r, z: Math.cos(na) * r };
}

/** Đi bằng phím/cần gạt theo hướng `dir` (dài 1): đâm thẳng vào đài phun nước thì trượt quanh mép chứ không kẹt lại. */
export function walkBy(p: Vec2, dir: Vec2, dist: number): Vec2 {
  const next = { x: p.x + dir.x * dist, z: p.z + dir.z * dist };
  if (Math.hypot(next.x, next.z) >= FOUNTAIN) return clampToPlaza(next);
  return stepToward(p, { x: p.x + dir.x * 3 * FOUNTAIN, z: p.z + dir.z * 3 * FOUNTAIN }, dist);
}

/** Quãng đi tự động không quá ~1,7 giây dù ở xa. */
export const autoSpeed = (dist: number): number => Math.max(7, dist / 1.6);

/** Hướng phím/cần gạt (x phải, z lùi) → hướng trong thế giới theo góc camera. */
export const relMove = (x: number, z: number, yaw: number): Vec2 => ({ x: x * Math.cos(yaw) + z * Math.sin(yaw), z: -x * Math.sin(yaw) + z * Math.cos(yaw) });

const CAM_LIMIT = 17.4;
/** Camera sau lưng nhân vật. Không lùi ra ngoài vòng nhà (khỏi bị tường che): thiếu chỗ lùi thì nâng cao lên. */
export function followCam(p: Vec2, yaw: number, pitch: number, dist: number): Vec2 & { y: number } {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), want = Math.cos(pitch) * dist;
  const b = p.x * dx + p.z * dz, c = p.x * p.x + p.z * p.z - CAM_LIMIT * CAM_LIMIT;
  const back = Math.max(0.5, Math.min(want, -b + Math.sqrt(Math.max(0, b * b - c))));
  return { x: p.x + dx * back, z: p.z + dz * back, y: 1.4 + Math.sin(pitch) * dist + (want - back) * 0.55 };
}

export interface Sky { sky: string; light: string; ground: string; sun: string; power: number; night: boolean }
/** Bầu trời theo giờ trên máy người chơi. */
export function skyAt(hour: number): Sky {
  if (hour >= 7 && hour < 17) return { sky: "#8fd3ff", light: "#eaf7ff", ground: "#8fc487", sun: "#fff3d8", power: 1, night: false };
  if ((hour >= 5 && hour < 7) || (hour >= 17 && hour < 19)) return { sky: "#ffc39a", light: "#ffe6d2", ground: "#b99a86", sun: "#ffcf96", power: 0.95, night: false };
  return { sky: "#27306b", light: "#aebcff", ground: "#4b4f86", sun: "#c6d0ff", power: 0.72, night: true };
}

/* ---------- thế giới sống ---------- */
type Weather = "SUNNY" | "CLOUDY" | "RAINY" | "WINDY";
type V3 = [number, number, number];
export interface DayLook { top: string; mid: string; low: string; sun: string; sunAt: V3; stars: number; light: string; ground: string; key: string; power: number; night: boolean }
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mixHex = (a: string, b: string, k: number): string => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, "0")).join("")}`; };
/** Mốc trong ngày; giữa hai mốc thì pha màu nên bình minh, hoàng hôn chuyển từ từ. */
const DAY: [hour: number, look: Omit<DayLook, "sunAt" | "night">][] = [
  [0, { top: "#0f1540", mid: "#2b3674", low: "#1c2350", sun: "#9fb2ff", stars: 1, light: "#aebcff", ground: "#4b4f86", key: "#c6d0ff", power: 0.72 }],
  [4.5, { top: "#1a2258", mid: "#4a4a8c", low: "#2c2f66", sun: "#a9b4ff", stars: 0.8, light: "#b8c0ff", ground: "#5a5890", key: "#cfd2ff", power: 0.76 }],
  [6, { top: "#5b7fd6", mid: "#ffc39a", low: "#d9a58c", sun: "#ffb27a", stars: 0.1, light: "#ffe6d2", ground: "#b99a86", key: "#ffcf96", power: 0.92 }],
  [8, { top: "#4ba6f5", mid: "#a5dcff", low: "#8fc9ea", sun: "#ffe3a8", stars: 0, light: "#eaf7ff", ground: "#8fc487", key: "#fff3d8", power: 1 }],
  [16, { top: "#4ba6f5", mid: "#a5dcff", low: "#8fc9ea", sun: "#ffe3a8", stars: 0, light: "#eaf7ff", ground: "#8fc487", key: "#fff3d8", power: 1 }],
  [18, { top: "#6a5fc8", mid: "#ff9d7a", low: "#c97a76", sun: "#ff8a4a", stars: 0.1, light: "#ffd9c0", ground: "#b18a86", key: "#ffb27a", power: 0.92 }],
  [20, { top: "#141b4c", mid: "#34407f", low: "#212a5c", sun: "#9fb2ff", stars: 0.9, light: "#aebcff", ground: "#4b4f86", key: "#c6d0ff", power: 0.74 }],
  [24, { top: "#0f1540", mid: "#2b3674", low: "#1c2350", sun: "#9fb2ff", stars: 1, light: "#aebcff", ground: "#4b4f86", key: "#c6d0ff", power: 0.72 }],
];
/** Bầu trời theo giờ game và thời tiết. Mặt trời mọc hướng đông lúc 6h, lặn hướng tây lúc 18h; đêm là mặt trăng. */
export function dayLook(hour: number, weather: Weather): DayLook {
  const h = ((hour % 24) + 24) % 24, i = Math.max(1, DAY.findIndex(([x]) => x > h)), [h0, a] = DAY[i - 1]!, [h1, b] = DAY[i]!, k = (h - h0) / (h1 - h0);
  const night = h < 5 || h >= 19, m = (x: string, y: string) => mixHex(x, y, k), n = (x: number, y: number) => x + (y - x) * k;
  const grey = weather === "RAINY" ? 0.5 : weather === "CLOUDY" ? 0.3 : 0, g = night ? "#2f3757" : "#a9bbd6", dull = (c: string) => mixHex(c, g, grey), soft = (c: string) => mixHex(c, night ? "#93a2dd" : "#dfe9f7", grey);
  const day = h >= 6 && h < 18, t = day ? (h - 6) / 12 : (((h - 18) + 24) % 24) / 12, ang = Math.PI * t; // 0 = mọc, π = lặn
  return {
    top: dull(m(a.top, b.top)), mid: dull(m(a.mid, b.mid)), low: dull(m(a.low, b.low)), sun: mixHex(m(a.sun, b.sun), "#000000", grey * 1.1), stars: n(a.stars, b.stars) * (1 - grey * 1.6 > 0 ? 1 - grey * 1.6 : 0),
    light: soft(m(a.light, b.light)), ground: m(a.ground, b.ground), key: soft(m(a.key, b.key)), power: n(a.power, b.power) * (1 - grey * 0.12), night,
    sunAt: [Math.cos(ang) * 0.9, 0.16 + Math.sin(ang) * 0.62, -0.72],
  };
}

/** Ghế dài trên quảng trường và các vật chạm được: vừa để vẽ, vừa để Lucy biết đi tới đâu. */
export const BENCHES: (Vec2 & { ry: number })[] = [1.15, 2.85, 4.1].map((a) => ({ x: Math.sin(a) * 9.4, z: -Math.cos(a) * 9.4, ry: Math.atan2(-Math.sin(a), Math.cos(a)) }));
export const TOWN_AT: Record<string, Vec2> = {
  fountain: { x: 1.6, z: 3.9 }, water: { x: -1.6, z: 3.9 }, fire: { x: 5, z: -5.2 }, mushroom: { x: 7, z: 4.4 }, bench: { x: BENCHES[0]!.x * 0.86, z: BENCHES[0]!.z * 0.86 }, lamp: { x: Math.sin(0.35) * 9.6, z: -Math.cos(0.35) * 9.6 },
  wind: { x: 9.4, z: 8.6 }, road: { x: -3.4, z: 12.4 }, umbrella: { x: 11.4, z: -1.2 }, rain: { x: -3.2, z: 7 }, neighbor: { x: 2.4, z: 8 },
  flower: { x: -12.5, z: 9.5 }, tree: { x: 11, z: 11.5 }, grass: { x: -9.6, z: 9.6 }, bird: { x: -4.4, z: 5.2 }, house: { x: -12.2, z: 4.6 }, door: { x: -11.4, z: 5.6 },
};

/** Số giả ngẫu nhiên ổn định từ một chuỗi và một số. */
export const hash01 = (s: string, n: number): number => { let h = 2166136261 ^ Math.floor(n); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
/** Chỗ một cư dân dạo tới ở nhịp thứ `k` (mỗi nhịp ~10 giây): trong quảng trường, ngoài đài phun nước, tránh lửa trại. */
export function strollAt(id: string, k: number): Vec2 {
  const a = hash01(id, k) * Math.PI * 2, r = 5 + hash01(id, k + 7919) * 8, p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
  return Math.hypot(p.x - 6.4, p.z + 6.6) < 2.4 ? { x: -p.x, z: p.z } : p;
}
export const STROLL_MS = 10_000;
/** Điểm ngay sau cánh cửa của một tòa nhà (đi vào thì khuất ở đây). */
export const insideOf = (p: Plot): Vec2 => ({ x: p.x * 0.95, z: p.z * 0.95 });
