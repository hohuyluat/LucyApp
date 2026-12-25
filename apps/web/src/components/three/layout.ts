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

/** Vật cản hình tròn trên quảng trường. */
export interface Round extends Vec2 { r: number }
const around = (a: number, r: number): Vec2 => ({ x: Math.sin(a) * r, z: -Math.cos(a) * r });
/** Nấm nhún: nhảy lên là bật cao hơn. */
export const SHROOMS: Round[] = [{ x: 8.2, z: 3.4, r: 1.35 }, { x: -7.6, z: -5, r: 1.35 }, { x: -4.7, z: 10, r: 1.35 }];
export const LAMPS: Vec2[] = [0.35, 1.4, 2.4, 3.9, 4.9, 5.9].map((a) => around(a, 11));
export const FIRE: Round = { x: 6.4, z: -6.6, r: 1.5 };
/** Ghế dài trên quảng trường. */
export const BENCHES: (Vec2 & { ry: number })[] = [1.15, 2.85, 4.1].map((a) => ({ ...around(a, 9.4), ry: Math.atan2(-Math.sin(a), Math.cos(a)) }));
const POOL: Round = { x: 0, z: 0, r: FOUNTAIN };
/** Mọi thứ phải đi vòng qua: đài phun nước, nấm, đèn, ghế, lửa trại, chong chóng, bảng đường, ô, nhà nhỏ. */
export const SOLIDS: readonly Round[] = [POOL, ...SHROOMS, FIRE, ...LAMPS.map((p) => ({ ...p, r: 0.6 })), ...BENCHES.map(({ x, z }) => ({ x, z, r: 1.2 })), { x: 9.6, z: 8.9, r: 0.6 }, { x: -2.4, z: 13, r: 0.6 }, { x: 12.6, z: 1.1, r: 0.7 }, { x: -12.2, z: 4.6, r: 1.2 }];
/** Đang nhảy cao thì vượt qua được mọi vật, trừ đài phun nước. */
export const TALL: readonly Round[] = [POOL];
const inside = (p: Vec2, c: Round) => Math.hypot(p.x - c.x, p.z - c.z) < c.r - 1e-6;
/** Đẩy một điểm ra khỏi vật cản, về phía giữa quảng trường (để đứng nhìn vật từ phía thoáng). */
export function clear(p: Vec2): Vec2 {
  const c = SOLIDS.find((s) => s !== POOL && inside(p, s)); if (!c) return p;
  const d = Math.hypot(c.x, c.z), k = c.r + 0.35; return { x: c.x - (c.x / d) * k, z: c.z - (c.z / d) * k };
}
/** Trượt theo mép vật cản về phía `target`, phía ngắn hơn. */
function skirt(p: Vec2, target: Vec2, dist: number, c: Round): Vec2 {
  const a = Math.atan2(p.x - c.x, p.z - c.z), b = Math.atan2(target.x - c.x, target.z - c.z), turn = Math.atan2(Math.sin(b - a), Math.cos(b - a)), na = a + (turn < 0 ? -1 : 1) * Math.min(Math.abs(turn), dist / c.r), r = c.r + 0.01;
  return { x: c.x + Math.sin(na) * r, z: c.z + Math.cos(na) * r };
}

/** Một bước đi tới `target` (đã clamp), dài tối đa `dist`; gặp vật cản thì vòng theo mép, phía ngắn hơn. Vật nào chứa chính `target` thì không cản (ra ghế ngồi). */
export function stepToward(p: Vec2, target: Vec2, dist: number, solids: readonly Round[] = SOLIDS): Vec2 {
  const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
  if (d <= dist) return { ...target };
  const next = { x: p.x + (dx / d) * dist, z: p.z + (dz / d) * dist }, hit = solids.find((c) => inside(next, c) && !inside(target, c));
  return hit ? skirt(p, target, dist, hit) : next;
}

/** Đi bằng phím/cần gạt theo hướng `dir` (dài 1): đâm thẳng vào vật cản thì trượt quanh mép chứ không kẹt lại. */
export function walkBy(p: Vec2, dir: Vec2, dist: number, solids: readonly Round[] = SOLIDS): Vec2 {
  const next = { x: p.x + dir.x * dist, z: p.z + dir.z * dist };
  // đang ở trong một vật (vừa ngồi ghế, vừa rơi xuống) thì được đi ra tự do
  const hit = solids.find((c) => inside(next, c) && !inside(p, c));
  return clampToPlaza(hit ? skirt(p, { x: p.x + dir.x * 3 * hit.r, z: p.z + dir.z * 3 * hit.r }, dist, hit) : next);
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

/* ---------- thế giới sống ---------- */
type Weather = "SUNNY" | "CLOUDY" | "RAINY" | "WINDY";
type V3 = [number, number, number];
export interface DayLook { top: string; mid: string; low: string; sun: string; sunAt: V3; stars: number; light: string; ground: string; key: string; power: number; night: boolean }
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mixHex = (a: string, b: string, k: number): string => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, "0")).join("")}`; };
/** Mốc trong ngày; giữa hai mốc thì pha màu nên bình minh, hoàng hôn chuyển từ từ. */
const DAY: [hour: number, look: Omit<DayLook, "sunAt" | "night">][] = [
  [0, { top: "#2a2a86", mid: "#6a62cf", low: "#4b4aa6", sun: "#c9b8ff", stars: 1, light: "#d3ccff", ground: "#8a78c8", key: "#e2dcff", power: 0.84 }],
  [4.5, { top: "#3b3a9e", mid: "#8a72d8", low: "#6059b4", sun: "#d8bcff", stars: 0.8, light: "#dccfff", ground: "#9a82c8", key: "#eadfff", power: 0.88 }],
  [6, { top: "#6fa0ff", mid: "#ffcfb8", low: "#f5b8b0", sun: "#ffb58a", stars: 0.1, light: "#fff0e2", ground: "#e8b9a0", key: "#ffdcae", power: 1 }],
  [8, { top: "#2f9dff", mid: "#b4e9ff", low: "#a6e2f2", sun: "#ffe9b0", stars: 0, light: "#f4fbff", ground: "#c2e89a", key: "#fff6df", power: 1.08 }],
  [16, { top: "#2f9dff", mid: "#b4e9ff", low: "#a6e2f2", sun: "#ffe9b0", stars: 0, light: "#f4fbff", ground: "#c2e89a", key: "#fff6df", power: 1.08 }],
  [18, { top: "#8a7bea", mid: "#ffb09a", low: "#f2a0a6", sun: "#ff9d6a", stars: 0.1, light: "#ffe6d8", ground: "#e0a8a8", key: "#ffcf9e", power: 1 }],
  [20, { top: "#33329a", mid: "#7a6cd6", low: "#5551b0", sun: "#cdbaff", stars: 0.9, light: "#d6ceff", ground: "#907ecb", key: "#e6dfff", power: 0.86 }],
  [24, { top: "#2a2a86", mid: "#6a62cf", low: "#4b4aa6", sun: "#c9b8ff", stars: 1, light: "#d3ccff", ground: "#8a78c8", key: "#e2dcff", power: 0.84 }],
];
/** Bầu trời theo giờ game và thời tiết. Mặt trời mọc hướng đông lúc 6h, lặn hướng tây lúc 18h; đêm là mặt trăng. */
export function dayLook(hour: number, weather: Weather): DayLook {
  const h = ((hour % 24) + 24) % 24, i = Math.max(1, DAY.findIndex(([x]) => x > h)), [h0, a] = DAY[i - 1]!, [h1, b] = DAY[i]!, k = (h - h0) / (h1 - h0);
  const night = h < 5 || h >= 19, m = (x: string, y: string) => mixHex(x, y, k), n = (x: number, y: number) => x + (y - x) * k;
  const grey = weather === "RAINY" ? 0.34 : weather === "CLOUDY" ? 0.16 : 0, g = night ? "#4a4a90" : "#b9d3f5", dull = (c: string) => mixHex(c, g, grey), soft = (c: string) => mixHex(c, night ? "#b9b4f0" : "#e6f0ff", grey);
  const day = h >= 6 && h < 18, t = day ? (h - 6) / 12 : (((h - 18) + 24) % 24) / 12, ang = Math.PI * t; // 0 = mọc, π = lặn
  return {
    top: dull(m(a.top, b.top)), mid: dull(m(a.mid, b.mid)), low: dull(m(a.low, b.low)), sun: mixHex(m(a.sun, b.sun), "#000000", grey * 1.1), stars: n(a.stars, b.stars) * (1 - grey * 1.6 > 0 ? 1 - grey * 1.6 : 0),
    light: soft(m(a.light, b.light)), ground: m(a.ground, b.ground), key: soft(m(a.key, b.key)), power: n(a.power, b.power) * (1 - grey * 0.12), night,
    sunAt: [Math.cos(ang) * 0.9, 0.16 + Math.sin(ang) * 0.62, -0.72],
  };
}

/** Các vật chạm được: vừa để vẽ, vừa để Lucy biết đi tới đâu. */
export const TOWN_AT: Record<string, Vec2> = {
  fountain: { x: 1.6, z: 3.9 }, water: { x: -1.6, z: 3.9 }, fire: { x: 5, z: -5.2 }, mushroom: { x: 7, z: 4.4 }, bench: { x: BENCHES[0]!.x * 0.86, z: BENCHES[0]!.z * 0.86 }, lamp: { x: Math.sin(0.35) * 9.6, z: -Math.cos(0.35) * 9.6 },
  wind: { x: 9.6, z: 8.9 }, road: { x: -2.4, z: 13 }, umbrella: { x: 12.4, z: 1 }, rain: { x: -3.2, z: 7 }, neighbor: { x: 2.4, z: 8 },
  flower: { x: -12.5, z: 9.5 }, tree: { x: 11, z: 11.5 }, grass: { x: -9.6, z: 9.6 }, bird: { x: -4.4, z: 5.2 }, house: { x: -12.2, z: 4.6 }, door: { x: -11.4, z: 5.6 },
};

/** Số giả ngẫu nhiên ổn định từ một chuỗi và một số. */
export const hash01 = (s: string, n: number): number => { let h = 2166136261 ^ Math.floor(n); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
/** Chỗ một cư dân dạo tới ở nhịp thứ `k` (mỗi nhịp ~10 giây): trong quảng trường, ngoài mọi vật cản. */
export function strollAt(id: string, k: number): Vec2 {
  const a = hash01(id, k) * Math.PI * 2, r = 5 + hash01(id, k + 7919) * 8, p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
  return clear(p);
}
export const STROLL_MS = 10_000;
/** Điểm ngay sau cánh cửa của một tòa nhà (đi vào thì khuất ở đây). */
export const insideOf = (p: Plot): Vec2 => ({ x: p.x * 0.95, z: p.z * 0.95 });
