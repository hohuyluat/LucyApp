/** Luật lái xe và bố cục thị trấn của game Giao hàng (thuần, không three.js, có test). */
export interface Vec { x: number; z: number }
export interface Car extends Vec { /** hướng mũi xe (0 = +z) */ h: number; v: number; /** đang đánh lái, để vẽ */ turn: number }
export interface Lot { house: Vec; stop: Vec; face: number }
export interface Plan { rx: number; rz: number; size: number; lots: Lot[] }

/** Bán kính vòng tròn giao hàng. */
export const STOP_R = 1.35;
const SPEED = 12, TURN = 5.4, LOTS = 8;

/** 8 ngôi nhà quanh đường vòng hình bầu dục; màn hình dọc thì kéo dài theo chiều sâu. */
export function townPlan(tall: boolean): Plan {
  const rx = tall ? 5.4 : 11, rz = tall ? 10.5 : 6.6;
  const lots = Array.from({ length: LOTS }, (_, k): Lot => {
    const a = ((k + 0.5) / LOTS) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), stop = { x: s * rx * 1.02, z: c * rz * 1.02 }, n = Math.hypot(s / rx, c / rz), out = tall ? 3.5 : 4.1;
    const nx = s / rx / n, nz = c / rz / n;
    return { stop, house: { x: stop.x + nx * out, z: stop.z + nz * out }, face: Math.atan2(-nx, -nz) };
  });
  return { rx, rz, size: tall ? 0.85 : 1, lots };
}

/** Câu chẵn dùng nhà chẵn, câu lẻ dùng nhà lẻ: nhà vừa giao không bao giờ là điểm giao kế tiếp. */
export function stopsFor(plan: Plan, index: number, n: number): (Lot & { k: number })[] {
  return Array.from({ length: n }, (_, i) => { const k = (((i + Math.floor(index / 2)) % 4) * 2 + (index % 2)) % LOTS; return { ...plan.lots[k]!, k }; });
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Hướng nên đi để tới `to` mà vòng qua công viên ở giữa (bầu dục rx·q, rz·q). */
export function heading(c: Vec, to: Vec, plan: Plan): number {
  const q = 0.78, ax = c.x / (plan.rx * q), az = c.z / (plan.rz * q), bx = to.x / (plan.rx * q), bz = to.z / (plan.rz * q), dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const k = L > 0 ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / L)) : 0;
  if (Math.hypot(ax + dx * k, az + dz * k) >= 1 || k === 0) return Math.atan2(to.x - c.x, to.z - c.z);
  // bị công viên chắn: chạy theo đường vòng, về phía gần hơn
  const a = Math.atan2(ax, az), dir = wrap(Math.atan2(bx, bz) - a) < 0 ? -1 : 1, next = a + dir * 0.42;
  return Math.atan2(Math.sin(next) * plan.rx * 0.98 - c.x, Math.cos(next) * plan.rz * 0.98 - c.z);
}

/** Một bước lái (đổi trực tiếp `c`). "push" = hướng phím đang giữ, "goto" = tới điểm và phanh khi gần. */
export function drive(c: Car, want: Vec | null, dt: number, plan: Plan, mode: "push" | "goto"): void {
  let goal = 0, turn = 0;
  if (want) {
    const d = Math.hypot(want.x - c.x, want.z - c.z), dir = mode === "push" ? Math.atan2(want.x - c.x, want.z - c.z) : heading(c, want, plan), off = wrap(dir - c.h);
    turn = Math.max(-1, Math.min(1, off * 2.2)); c.h = wrap(c.h + Math.max(-TURN * dt, Math.min(TURN * dt, off)));
    goal = SPEED * Math.max(0.22, Math.cos(off)) * (mode === "goto" ? Math.min(1, 0.25 + d / 3) : 1);
    if (mode === "goto" && d < 0.3) goal = 0;
  }
  c.v += (goal - c.v) * Math.min(1, dt * (goal > c.v ? 3.4 : 6)); c.turn += (turn - c.turn) * Math.min(1, dt * 8);
  if (!want && c.v < 0.05) c.v = 0;
  let x = c.x + Math.sin(c.h) * c.v * dt, z = c.z + Math.cos(c.h) * c.v * dt;
  // không vào công viên giữa, không ra khỏi mép đường
  const r = Math.hypot(x / plan.rx, z / plan.rz), lim = r < 0.76 ? 0.76 : r > 1.2 ? 1.2 : r;
  if (r > 0 && lim !== r) { x *= lim / r; z *= lim / r; }
  c.x = x; c.z = z;
}
