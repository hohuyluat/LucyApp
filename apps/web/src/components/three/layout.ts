/** Bố cục và di chuyển trong thị trấn: hàm thuần, không phụ thuộc Three.js (test ở test/world3d.test.ts). Trục: +x phải, +z về phía camera. */
export interface Vec2 { x: number; z: number }
export interface Plot extends Vec2 { /** góc quay để mặt tiền hướng vào quảng trường */ ry: number; /** điểm đứng trước cửa */ door: Vec2 }

export const RING = 16;
export const WALK_LIMIT = 12.4;
export const FOUNTAIN = 2.6;
const DOOR = 11.6;
const STEP = (30 * Math.PI) / 180;
const MAX_SPAN = (250 * Math.PI) / 180;

/** n lô đất trên một cung quanh quảng trường, hở phía camera. Lô 0 ở giữa, các lô sau xen kẽ trái/phải → vùng mở sớm nằm gần nhất. */
export function plots(n: number): Plot[] {
  const step = n > 1 ? Math.min(STEP, MAX_SPAN / (n - 1)) : 0;
  return Array.from({ length: n }, (_, i) => {
    const k = Math.ceil(i / 2) * (i % 2 ? -1 : 1) + (n % 2 ? 0 : 0.5);
    const a = k * step;
    const x = Math.sin(a), z = -Math.cos(a);
    return { x: x * RING, z: z * RING, ry: Math.atan2(-x, -z), door: { x: x * DOOR, z: z * DOOR } };
  });
}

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

/** Quãng đi tự động không quá ~1,7 giây dù ở xa. */
export const autoSpeed = (dist: number): number => Math.max(7, dist / 1.6);
