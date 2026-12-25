/** Đường đi trong phòng: Lucy đi vòng qua đồ đạc chứ không xuyên qua. Hàm thuần, tọa độ [x, z] trên mặt sàn. */
export type Spot2 = readonly [x: number, z: number];
/** Vật cản hình chữ nhật [x nhỏ, z nhỏ, x lớn, z lớn], đã tính cả bề ngang của Lucy. */
export type Block = readonly [x0: number, z0: number, x1: number, z1: number];
export interface Floor { x0: number; z0: number; x1: number; z1: number; blocks: readonly Block[] }

const CELL = 0.4;
const inside = (b: Block, x: number, z: number) => x > b[0] && x < b[2] && z > b[1] && z < b[3];
const free = (f: Floor, x: number, z: number) => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && !f.blocks.some((b) => inside(b, x, z));
/** Đi thẳng từ a tới b có chạm vật cản không. */
export function clear(f: Floor, a: Spot2, b: Spot2): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
  for (let i = 0; i <= n; i++) if (!free(f, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
  return true;
}

/**
 * Các điểm phải đi qua để từ `from` tới `to` (không gồm `from`, điểm cuối luôn là `to`). A* trên lưới 0,4 m rồi kéo thẳng.
 * Điểm đầu/cuối nằm trong vật cản (đang ngồi trên ghế, sắp trèo lên giường) thì ra/vào ở ô trống gần nhất.
 */
export function findPath(f: Floor, from: Spot2, to: Spot2): [number, number][] {
  const end: [number, number] = [to[0], to[1]];
  if (clear(f, from, to)) return [end];
  const W = Math.floor((f.x1 - f.x0) / CELL) + 1, H = Math.floor((f.z1 - f.z0) / CELL) + 1, at = (i: number): [number, number] => [f.x0 + (i % W) * CELL, f.z0 + Math.floor(i / W) * CELL];
  const open: boolean[] = Array.from({ length: W * H }, (_, i) => free(f, ...at(i))), dist = (a: Spot2, b: Spot2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const nearest = (p: Spot2) => { let best = -1, d = Infinity; for (let i = 0; i < open.length; i++) if (open[i]) { const k = dist(at(i), p); if (k < d) { d = k; best = i; } } return best; };
  const s = nearest(from), g = nearest(to);
  if (s < 0 || g < 0) return [end];
  const cost = new Map<number, number>([[s, 0]]), prev = new Map<number, number>(), done = new Set<number>(), todo = new Set([s]);
  while (todo.size) {
    let cur = -1, low = Infinity;
    for (const i of todo) { const k = cost.get(i)! + dist(at(i), at(g)); if (k < low) { low = k; cur = i; } }
    if (cur === g) break;
    todo.delete(cur); done.add(cur);
    const cx = cur % W, cz = Math.floor(cur / W);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const x = cx + dx, z = cz + dz, i = z * W + x;
      if ((!dx && !dz) || x < 0 || z < 0 || x >= W || z >= H || !open[i] || done.has(i)) continue;
      // đi chéo thì hai ô bên cạnh cũng phải trống, kẻo quẹt góc bàn
      if (dx && dz && (!open[cz * W + x] || !open[z * W + cx])) continue;
      const c = cost.get(cur)! + CELL * (dx && dz ? Math.SQRT2 : 1);
      if (c < (cost.get(i) ?? Infinity)) { cost.set(i, c); prev.set(i, cur); todo.add(i); }
    }
  }
  if (!cost.has(g)) return [end];
  const cells: [number, number][] = [];
  for (let i: number | undefined = g; i !== undefined; i = prev.get(i)) cells.unshift(at(i));
  // kéo thẳng: bỏ các điểm ở giữa khi nhìn thẳng tới điểm xa hơn
  const out: [number, number][] = [];
  let here: Spot2 = free(f, from[0], from[1]) ? from : cells[0]!;
  if (here !== from) out.push(cells[0]!);
  for (let i = 0; i < cells.length; ) {
    let j = cells.length - 1;
    while (j > i && !clear(f, here, cells[j]!)) j--;
    if (dist(here, cells[j]!) > 0.01) out.push(cells[j]!);
    here = cells[j]!; i = j + 1;
  }
  if (dist(here, to) > 0.01) out.push(end); else out[out.length - 1] = end;
  return out;
}
