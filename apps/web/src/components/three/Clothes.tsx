"use client";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ARM_R, FORE, headAt, LEG_R, SHIN, THIGH, torsoAt, UPPER, type OutfitId, type Slot } from "./figure";
import { mat, type Kind } from "./look";

/** Quần áo dựng bằng code: mỗi mảnh là tấm vải uốn theo mặt thân (torsoAt), đầu (headAt) hoặc ống tay, ống chân; các khối cùng chất liệu của một chỗ gộp thành một. */
type V3 = [number, number, number];
type Geo = THREE.BufferGeometry;
type P = [geo: Geo, color: string, kind?: Kind];
const PI = Math.PI, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/* ---------- vải ôm thân ---------- */
const sheet = (nu: number, nv: number, f: (u: number, v: number) => V3): Geo => {
  const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
/** Dưới bụng, áo buông thẳng (`hang` = 1) chứ không thu tròn theo thân. */
const rad = (u: number, hang: number) => { const s = Math.sqrt(Math.max(0, 1 - u * u)); return u < -0.15 ? s + (0.9887 - s) * hang : s; };
const unit = (y: number, grow: number) => clamp((y - 0.625) / (0.31 + grow), -0.998, 0.998);
/** Điểm trên áo theo góc `a` (0 = trước mặt, tăng về x dương) và độ cao `y`. */
const around = (a: number, y: number, grow: number, hang = 0.8): V3 => { const u = unit(y, grow), r = rad(u, hang); return torsoAt(Math.sin(a) * r, u, Math.cos(a) * r, grow); };
/** Điểm trên áo theo hoành độ `x` và độ cao `y`, mặt trước hoặc sau lưng. */
const at = (x: number, y: number, grow: number, back = false): V3 => { const u = unit(y, grow), r = rad(u, 0.8), X = clamp(x / torsoAt(1, u, 0, grow)[0], -r * 0.985, r * 0.985), z = Math.sqrt(r * r - X * X), p = torsoAt(X, u, back ? -z : z, grow); return back ? [-p[0], p[1], p[2]] : p; };
/** Vòng vải quanh thân qua các mức [cao, phồng]; `gap` = nửa góc hở phía trước ở mỗi độ cao. */
const loft = (rows: [number, number][], gap?: (y: number) => number, hang = 0.8, nu = 44) => sheet(nu, rows.length - 1, (u, v) => { const [y, g] = rows[Math.round(v * (rows.length - 1))]!, e = gap ? gap(y) : 0; return around(gap ? e + u * (2 * PI - 2 * e) : (u * 2 - 1) * PI, y, g, hang); });
const steps = (y1: number, y0: number, grow: number, n = 12): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [y1 + ((y0 - y1) * i) / n, grow]);
/** Thân áo có gấu gập vào trong. */
const shell = (y1: number, y0: number, grow: number, gap?: (y: number) => number) => loft([...steps(y1, y0, grow), [y0 - 0.005, grow - 0.004], [y0, grow - 0.02]], gap);
/** Đai, bo gấu, sọc ngang cao `h` quanh thân. */
const hoop = (y: number, h: number, grow: number, gap?: (y: number) => number) => loft([[y + h / 2, grow - 0.014], [y + h / 2 - 0.002, grow], [y, grow + 0.002], [y - h / 2 + 0.002, grow], [y - h / 2, grow - 0.014]], gap);
/** Cạp và đũng quần khép kín phía dưới. */
const seat = (y1: number, grow = 0.004) => loft([[y1, grow - 0.012], ...steps(y1, 0.318, grow, 9)], undefined, 0.35);
/** Dải vải dọc theo các mốc [x, cao, nửa rộng] từ trên xuống: cà vạt, dây đeo, yếm, tạp dề. */
const strip = (rows: V3[], grow: number, back = false, nu = 4) => { const n = (rows.length - 1) * 5; return sheet(nu + 2, n, (u, v) => {
  const s = Math.min(rows.length - 1.0001, v * (rows.length - 1)), i = Math.floor(s), f = s - i, A = rows[i]!, B = rows[i + 1]!, k = Math.round(u * (nu + 2)), edge = k === 0 || k === nu + 2, t = clamp((k - 1) / nu, 0, 1) * 2 - 1, w = A[2] + (B[2] - A[2]) * f, end = v === 0 || v === 1;
  return at(A[0] + (B[0] - A[0]) * f + t * w, A[1] + (B[1] - A[1]) * f, grow - (edge || end ? 0.012 : 0), back); }); };
const warp = (g: Geo, f: (x: number, y: number, z: number) => V3) => { const p = g.attributes.position!; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; };
/** Dán hình `g` (vẽ trên mặt phẳng xy) lên áo tại (x, y). */
const stick = (g: Geo, x: number, y: number, grow: number, back = false) => warp(g, (a, b, c) => at(x + a, y + b, grow + c, back));
/** Miếng vải bo góc, phồng nhẹ: túi, bảng tên. */
const plate = (w: number, h: number, t = 0.012) => warp(new THREE.BoxGeometry(2, 2, 1, 6, 6, 1), (x, y, z) => { const m = Math.max(Math.abs(x), Math.abs(y)), k = m ? m / Math.pow(Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(y), 5), 0.2) : 1; return [(x * k * w) / 2, (y * k * h) / 2, z * t * (z > 0 ? 1 - 0.55 * Math.pow(m, 6) : 1)]; });
const bead = (r: number, flat = 0.5) => new THREE.SphereGeometry(r, 12, 8).scale(1, 1, flat);
const dot = (x: number, y: number, grow: number, r = 0.013) => stick(bead(r), x, y, grow);
const cut = (pts: [number, number][], d = 0.008) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false });
const HEART = (k: number) => cut(Array.from({ length: 28 }, (_, i): [number, number] => { const t = (-i / 28) * 2 * PI; return [k * Math.pow(Math.sin(t), 3) * 16, k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }));
const STAR = (r: number) => cut(Array.from({ length: 10 }, (_, i): [number, number] => { const a = PI / 2 + (i / 10) * 2 * PI, R = i % 2 ? r * 0.5 : r; return [Math.cos(a) * R, Math.sin(a) * R]; }));
const CROSS = (r: number) => { const w = r * 0.36; return cut([[-w, r], [-w, w], [-r, w], [-r, -w], [-w, -w], [-w, -r], [w, -r], [w, -w], [r, -w], [r, w], [w, w], [w, r]]); };
/** Cổ áo lá sen: hai vạt tròn ôm quanh cổ, dài `d`. */
const collar = (grow: number, d = 0.075, gap = 0.1, sharp = false) => sheet(48, 6, (u, v) => { const a = gap + u * (2 * PI - 2 * gap), k = clamp(Math.min(a - gap, 2 * PI - gap - a) / 0.55, 0, 1), drop = d * (sharp ? 1.25 - 0.45 * k : 0.25 + 0.75 * Math.sqrt(1 - (1 - k) * (1 - k))), j = Math.round(v * 6), y = 0.915 - drop * Math.min(1, j / 4); return around(a, y, j === 6 ? grow - 0.012 : grow + (j === 0 ? -0.004 : j < 5 ? 0.004 : 0)); });
/** Cổ xẻ chữ V tới độ cao `y0`; dưới đó hai vạt khép lại. */
const vee = (y0: number, wide = 0.75, min = 0) => (y: number) => min + (y > y0 ? ((y - y0) / (0.93 - y0)) * wide : 0);
const tie = (c: string, grow = 0.026): P[] => [[strip([[0, 0.845, 0.012], [0, 0.82, 0.016], [0, 0.63, 0.032], [0, 0.6, 0.006]], grow), c, "gloss"], [stick(plate(0.05, 0.036, 0.022), 0, 0.85, grow - 0.002), c, "gloss"]];
const bow = (c: string, x: number, y: number, grow: number, k = 1, back = false): P[] => [[stick(bead(0.035 * k, 0.5).scale(1, 0.72, 1), x - 0.036 * k, y, grow, back), c, "matte"], [stick(bead(0.035 * k, 0.5).scale(1, 0.72, 1), x + 0.036 * k, y, grow, back), c, "matte"], [stick(bead(0.016 * k, 0.9), x, y, grow + 0.008, back), c, "matte"]];
const flower = (x: number, y: number, grow: number, c: string): P[] => [...[0, 1, 2, 3, 4].map((i): P => [stick(new THREE.SphereGeometry(0.0105, 7, 5).scale(1, 1, 0.4), x + Math.cos(i * 1.2566 + 0.3) * 0.0125, y + Math.sin(i * 1.2566 + 0.3) * 0.0125, grow), c, "matte"]), [stick(new THREE.SphereGeometry(0.008, 7, 5).scale(1, 1, 0.6), x, y, grow + 0.003), "#ffd35c", "matte"]];

/* ---------- tay, chân, giày ---------- */
const lathe = (pts: [number, number][], seg = 22) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y)), seg);
/** Ống tay, ống quần: đầu trên là chỏm cầu; đầu dưới là chỏm cầu (khuỷu, gối) hoặc gấu hở (`open`). */
const limb = (len: number, r0: number, r1: number, open = false) => {
  const top = [0, 1, 2, 3, 4, 5].map((i): [number, number] => { const a = PI / 2 - (i / 5) * (PI / 2); return [Math.cos(a) * r0, Math.sin(a) * r0]; }), mid: [number, number][] = [[(r0 + r1) / 2 + 0.002, -len / 2]];
  const end: [number, number][] = open ? [[r1, -len + 0.012], [r1 - 0.001, -len + 0.003], [r1 - 0.008, -len], [r1 - 0.026, -len + 0.006]] : [0, 1, 2, 3, 4, 5].map((i): [number, number] => { const a = (i / 5) * (PI / 2); return [Math.cos(a) * r1, -len - Math.sin(a) * r1]; });
  return lathe([...top, ...mid, ...end].reverse());
};
/** Khoanh vải quanh tay, chân: bo gấu, sọc, vạch cấp bậc. */
const cuff = (y: number, h: number, r: number, t = 0.009) => lathe([[r - 0.02, y - h / 2 + 0.002], [r + t * 0.5, y - h / 2], [r + t, y - h / 2 + 0.006], [r + t, y + h / 2 - 0.006], [r + t * 0.5, y + h / 2], [r - 0.02, y + h / 2 - 0.002]]);
const A0 = ARM_R * 1.24, A1 = ARM_R * 1.14, L0 = LEG_R * 1.12, L1 = LEG_R * 1.02;
const topOf = (z: number) => { const s = clamp((z - 0.045) / 0.125, -1, 1); return (s > 0 ? 0.075 - 0.026 * s : 0.075) * Math.sqrt(Math.max(0, 1 - s * s)); };
const shoe = (c: string, sole: string, o: { m?: Kind; lace?: string; toe?: string; strap?: string; high?: string; puff?: string } = {}): P[] => {
  const plan = (x: number, z: number, k: number): [number, number] => [x * 0.083 * k * (z < 0 ? 0.9 : 1.03), 0.045 + z * 0.13 * k], out: P[] = [
    [warp(new THREE.SphereGeometry(1, 24, 16), (x, y, z) => { const [X, Z] = plan(x, z, 0.965); return [X, y > 0 ? y * (z > 0 ? 0.075 - 0.026 * z : 0.075) : y * 0.045, Z]; }), c, o.m ?? "gloss"],
    [warp(new THREE.CylinderGeometry(1, 0.97, 0.03, 30, 1), (x, y, z) => { const [X, Z] = plan(x, z, 1.02); return [X, y - 0.055, Z]; }), sole, "matte"]];
  if (o.lace) for (const z of [0.05, 0.078, 0.104]) out.push([new THREE.CapsuleGeometry(0.0065, 0.05, 3, 7).rotateZ(PI / 2).translate(0, topOf(z) + 0.001, z), o.lace, "matte"]);
  if (o.toe) out.push([warp(new THREE.SphereGeometry(1, 20, 10, 0, PI), (x, y, z) => { const [X, Z] = plan(x, 0.62 + z * 0.41, 1); return [X * 0.86, y > 0 ? y * 0.05 : y * 0.043, Z]; }), o.toe, "matte"]);
  if (o.strap) out.push([warp(new THREE.TorusGeometry(0.075, 0.011, 6, 20, PI), (x, y, z) => [x * 1.04, y * 0.92, z * 1.6 + 0.055]), o.strap, "gloss"]);
  if (o.high) out.push([cuff(0.04, 0.1, LEG_R * 0.98, 0.012), o.high, "matte"]);
  if (o.puff) out.push([new THREE.TorusGeometry(0.068, 0.022, 8, 18).rotateX(PI / 2).translate(0, 0.034, 0.012), o.puff, "fabric"]);
  return out;
};

/* ---------- mũ nghề ---------- */
/** Vành quanh đầu theo mức [cao (−1…1), phồng], uốn theo headAt. */
const crown = (rows: [number, number][], nu = 40) => sheet(nu, rows.length - 1, (u, v) => { const [y, g] = rows[Math.round(v * (rows.length - 1))]!, r = Math.sqrt(Math.max(0, 1 - y * y)), a = (u * 2 - 1) * PI; return headAt(Math.sin(a) * r, y, Math.cos(a) * r, g); });
const tilt = (g: Geo, x: number, y = 0, z = 0) => g.rotateX(x).translate(0, y, z);
const oval = (pts: [number, number][], k = 0.94, wave = 0) => sheet(56, pts.length - 1, (u, v) => { const [r, y] = pts[Math.round(v * (pts.length - 1))]!, a = (u * 2 - 1) * PI, w = 1 + wave * Math.cos(a * 8) * clamp((y - 0.36) * 6, 0, 1); return [Math.sin(a) * r * w, y, Math.cos(a) * r * k * w]; });

/* ---------- từng bộ ---------- */
interface Suit { torso: () => P[]; head?: () => P[]; upper: () => P[]; fore?: () => P[]; thigh: () => P[]; shin: () => P[]; foot: () => P[] }
const sleeve = (c: string, m: Kind = "matte", trim?: string) => ({ upper: (): P[] => [[limb(UPPER, A0, A1), c, m]], fore: (): P[] => [[limb(FORE - 0.012, A1, A1 * 0.98, true), c, m], ...(trim ? [[cuff(-FORE + 0.036, 0.042, A1 * 0.98), trim, m] as P] : [])] });
const legs = (c: string, m: Kind = "matte", hem?: string) => ({ thigh: (): P[] => [[limb(THIGH, L0, L1), c, m]], shin: (): P[] => [[limb(SHIN - 0.004, L1, L1 * 0.97, true), c, m], ...(hem ? [[cuff(-SHIN + 0.024, 0.044, L1 * 0.97, 0.011), hem, m] as P] : [])] });
const two = (f: (d: 1 | -1) => P[]) => [...f(-1), ...f(1)];
const DENIM = "#5478b8", PALE = "#a9c3ec", GOLD = "#f0b93a", CREAM = "#fff3dc", WHITE = "#fdfaf4";
const SUITS: Record<OutfitId, Suit> = {
  lucy: {
    torso: () => [[shell(0.93, 0.5, 0.012), "#b79cf0", "fabric"], [seat(0.6, 0.019), DENIM, "fabric"], [hoop(0.592, 0.03, 0.023), "#47689f", "fabric"],
      [strip([[0, 0.785, 0.098], [0, 0.7, 0.108], [0, 0.585, 0.135]], 0.023, false, 10), DENIM, "fabric"], [strip([[0, 0.777, 0.092], [0, 0.77, 0.0925]], 0.0245, false, 10), "#ffe0a0", "matte"],
      ...two((d) => [[strip([[d * 0.062, 0.905, 0.017], [d * 0.08, 0.85, 0.018], [d * 0.08, 0.765, 0.018]], 0.027), DENIM, "fabric"], [strip([[d * 0.062, 0.905, 0.017], [d * 0.078, 0.82, 0.018], [d * 0.05, 0.59, 0.018]], 0.023, true), DENIM, "fabric"], [dot(d * 0.08, 0.778, 0.029, 0.0145), GOLD, "metal"], [dot(d * 0.185, 0.592, 0.025, 0.011), GOLD, "metal"]]),
      [stick(plate(0.112, 0.082, 0.008), 0, 0.676, 0.023), "#6a8dca", "fabric"], [stick(HEART(0.00165), 0, 0.68, 0.03), "#ff8fb0", "gloss"], [collar(0.021), WHITE, "matte"], [stick(STAR(0.017), 0, 0.832, 0.03), "#ffd257", "gloss"]],
    ...sleeve("#b79cf0", "fabric", "#e4d8ff"), ...legs(DENIM, "fabric", PALE), foot: () => [[cuff(0.028, 0.05, LEG_R * 0.82), "#fff0f5", "fabric"], ...shoe(WHITE, "#ff9dba", { lace: "#ff9dba", toe: "#ffe3ec", m: "matte" })],
  },
  // áo thun sọc vàng, quần yếm xanh đậm, giày thể thao xanh
  luca: {
    torso: () => [[shell(0.93, 0.5, 0.012), "#ffc845", "fabric"], [hoop(0.865, 0.022, 0.0145), WHITE, "fabric"], [seat(0.6, 0.019), "#3f63a8", "fabric"], [hoop(0.592, 0.03, 0.023), "#345390", "fabric"],
      [strip([[0, 0.785, 0.098], [0, 0.7, 0.108], [0, 0.585, 0.135]], 0.023, false, 10), "#3f63a8", "fabric"],
      ...two((d) => [[strip([[d * 0.062, 0.905, 0.017], [d * 0.08, 0.85, 0.018], [d * 0.08, 0.765, 0.018]], 0.027), "#3f63a8", "fabric"], [strip([[d * 0.062, 0.905, 0.017], [d * 0.078, 0.82, 0.018], [d * 0.05, 0.59, 0.018]], 0.023, true), "#3f63a8", "fabric"], [dot(d * 0.08, 0.778, 0.029, 0.0145), GOLD, "metal"], [dot(d * 0.185, 0.592, 0.025, 0.011), GOLD, "metal"]]),
      [stick(plate(0.112, 0.082, 0.008), 0, 0.676, 0.023), "#5a80c8", "fabric"], [stick(STAR(0.03), 0, 0.68, 0.03), "#ffd257", "gloss"]],
    ...sleeve("#ffc845", "fabric", WHITE), ...legs("#3f63a8", "fabric", "#7fa3e0"), foot: () => [[cuff(0.028, 0.05, LEG_R * 0.82), WHITE, "fabric"], ...shoe("#3fa3f0", WHITE, { lace: WHITE, toe: WHITE, m: "matte" })],
  },
  mom: {
    torso: () => [[shell(0.93, 0.42, 0.014), "#e58f7b", "fabric"], [seat(0.48), "#6f7fa6", "matte"], [hoop(0.437, 0.036, 0.019), "#cf7763", "fabric"], [hoop(0.895, 0.034, 0.014), "#cf7763", "fabric"],
      [strip([[0, 0.79, 0.082], [0, 0.69, 0.098], [0, 0.6, 0.155], [0, 0.45, 0.172], [0, 0.375, 0.165]], 0.027, false, 12), CREAM, "matte"], [hoop(0.605, 0.026, 0.028), "#f7c7b4", "matte"], ...two((d) => [[strip([[d * 0.06, 0.905, 0.012], [d * 0.07, 0.78, 0.012]], 0.027), "#f7c7b4", "matte"]]),
      [stick(plate(0.13, 0.07, 0.007), 0, 0.51, 0.028), "#ffe6cf", "matte"], ...flower(0, 0.71, 0.03, "#f58fa8"), ...flower(-0.05, 0.755, 0.03, "#f7a35c"), ...flower(0.052, 0.75, 0.03, "#8fb8ee"), ...flower(-0.11, 0.55, 0.03, "#8fb8ee"), ...flower(0.115, 0.545, 0.03, "#f58fa8"), ...flower(-0.115, 0.42, 0.03, "#f58fa8"), ...flower(0.11, 0.42, 0.03, "#f7a35c"), ...flower(0, 0.51, 0.037, "#f58fa8"), ...bow("#f7c7b4", 0, 0.6, 0.034, 1.5, true)],
    ...sleeve("#e58f7b", "fabric", "#cf7763"), ...legs("#6f7fa6"), foot: () => shoe("#f6b3c4", CREAM, { m: "fabric", puff: "#fff3ee" }),
  },
  hotel: {
    torso: () => [[shell(0.93, 0.41, 0.016), "#b9472f", "matte"], [seat(0.47), "#3b2c3a", "matte"], [hoop(0.892, 0.044, 0.018), "#8f3020", "matte"], [hoop(0.872, 0.009, 0.021), GOLD, "metal"], [hoop(0.422, 0.012, 0.02), GOLD, "metal"], [strip([[0, 0.865, 0.05], [0, 0.6, 0.075], [0, 0.42, 0.075]], 0.02, false, 6), "#a33b26", "matte"],
      ...two((d) => [0.82, 0.74, 0.66, 0.58].map((y, i): P => [dot(d * (0.043 + i * 0.006), y, 0.024, 0.0145), GOLD, "metal"])), [stick(plate(0.07, 0.024, 0.006), 0.135, 0.755, 0.019), "#ffe28a", "metal"]],
    ...sleeve("#b9472f", "matte", GOLD), ...legs("#3b2c3a"), foot: () => shoe("#2f2630", "#1f1a22"),
    head: () => [[tilt(lathe([[0.19, 0], [0.2, 0.012], [0.196, 0.13], [0.18, 0.148], [0, 0.152]]), -0.14, 0.435, 0.02), "#b9472f", "matte"], [tilt(lathe([[0.198, 0.012], [0.206, 0.018], [0.206, 0.04], [0.198, 0.046]]), -0.14, 0.435, 0.02), GOLD, "metal"], [tilt(new THREE.SphereGeometry(0.02, 12, 8).translate(0, 0.158, 0), -0.14, 0.435, 0.02), GOLD, "metal"]],
  },
  pilot: {
    torso: () => [[shell(0.93, 0.55, 0.004), WHITE, "matte"], ...tie("#232c44", 0.012), [collar(0.012, 0.06, 0.08, true), WHITE, "matte"], [shell(0.9, 0.41, 0.018, vee(0.66, 0.85)), "#31538f", "matte"], [seat(0.47), "#2a4678", "matte"], [hoop(0.545, 0.028, 0.023), "#223a66", "matte"], [dot(0, 0.545, 0.028, 0.017), GOLD, "metal"],
      ...two((d) => [[strip([[d * 0.088, 0.875, 0.012], [d * 0.092, 0.8, 0.028], [d * 0.03, 0.665, 0.012]], 0.025), "#3f66a8", "matte"], [dot(d * 0.035, 0.62, 0.023, 0.0135), GOLD, "metal"], [dot(d * 0.035, 0.47, 0.023, 0.0135), GOLD, "metal"], [stick(plate(0.075, 0.02, 0.008), d * 0.125, 0.49, 0.02), "#274779", "matte"], [stick(bead(0.03, 0.3).scale(1, 0.32, 1), 0.13 + d * 0.026, 0.74, 0.022), GOLD, "metal"]]), [dot(0.13, 0.74, 0.024, 0.011), "#fff0b0", "metal"]],
    upper: () => [[limb(UPPER, A0, A1), "#31538f", "matte"], [plateBox(0.062, 0.014, 0.1).translate(0, A0 + 0.002, 0), "#223a66", "matte"], [plateBox(0.066, 0.018, 0.012).translate(0, A0 + 0.003, 0.022), GOLD, "metal"], [plateBox(0.066, 0.018, 0.012).translate(0, A0 + 0.003, -0.006), GOLD, "metal"]],
    fore: () => [[limb(FORE - 0.012, A1, A1, true), "#31538f", "matte"], [cuff(-FORE + 0.04, 0.014, A1, 0.004), GOLD, "metal"], [cuff(-FORE + 0.064, 0.014, A1, 0.004), GOLD, "metal"]], ...legs("#2a4678"), foot: () => shoe("#262a36", "#15171f"),
    head: () => [[tilt(oval([[0, 0.5], [0.3, 0.495], [0.47, 0.455], [0.53, 0.4], [0.5, 0.345], [0.455, 0.31]]), -0.1), "#31538f", "matte"], [tilt(oval([[0.452, 0.33], [0.466, 0.322], [0.472, 0.24], [0.46, 0.232]]), -0.1), "#1f2f52", "matte"], [tilt(oval([[0.47, 0.262], [0.478, 0.258], [0.478, 0.244], [0.47, 0.24]]), -0.1), GOLD, "metal"], [tilt(visor(0.468, 0.236), -0.1), "#1b2238", "gloss"], [tilt(STAR(0.05).translate(0, 0.36, 0.475), -0.1), GOLD, "metal"]],
  },
  chef: {
    torso: () => [[shell(0.93, 0.41, 0.018), WHITE, "matte"], [seat(0.47), "#5d6678", "matte"], [strip([[0.07, 0.86, 0.004], [0.1, 0.72, 0.004], [0.098, 0.6, 0.004]], 0.021), "#d9d2c6", "matte"], ...two((d) => [0.79, 0.725, 0.66].map((y): P => [dot(d * 0.05, y, 0.023, 0.0145), "#3d4356", "gloss"])),
      [hoop(0.872, 0.05, 0.022), "#e0483f", "matte"], [stick(bead(0.03, 0.8), 0, 0.845, 0.028), "#e0483f", "matte"], [strip([[0, 0.835, 0.012], [-0.035, 0.76, 0.028]], 0.029), "#e0483f", "matte"], [strip([[0, 0.835, 0.012], [0.035, 0.77, 0.028]], 0.027), "#cc3c34", "matte"],
      [strip([[0, 0.59, 0.165], [0, 0.45, 0.178], [0, 0.37, 0.17]], 0.027, false, 12), "#e8edf2", "matte"], [hoop(0.592, 0.026, 0.028), "#c9d2dc", "matte"], ...bow("#c9d2dc", 0, 0.59, 0.034, 1.2, true)],
    ...sleeve(WHITE, "matte", "#ece6da"), ...legs("#5d6678"), foot: () => shoe("#33323c", "#1f1e26"),
    head: () => [[tilt(oval([[0, 0.72], [0.22, 0.715], [0.4, 0.67], [0.47, 0.59], [0.46, 0.5], [0.4, 0.43], [0.375, 0.4]], 0.95, 0.045), -0.1), WHITE, "matte"], [tilt(oval([[0.37, 0.43], [0.39, 0.425], [0.41, 0.285], [0.395, 0.275]]), -0.1), "#f3ede2", "matte"]],
  },
  shop: {
    torso: () => [[shell(0.93, 0.43, 0.012), "#fff6e6", "matte"], [seat(0.48), "#5f80b8", "fabric"], [hoop(0.895, 0.03, 0.013), "#ffd9e5", "matte"], [strip([[0, 0.79, 0.086], [0, 0.7, 0.1], [0, 0.6, 0.16], [0, 0.45, 0.18], [0, 0.375, 0.172]], 0.026, false, 12), "#f287ad", "matte"], [strip([[0, 0.782, 0.082], [0, 0.77, 0.083]], 0.0285, false, 8), "#ffd0df", "matte"], [hoop(0.605, 0.026, 0.028), "#dd6b95", "matte"], ...two((d) => [[strip([[d * 0.06, 0.905, 0.013], [d * 0.072, 0.78, 0.013]], 0.027), "#dd6b95", "matte"]]),
      [stick(plate(0.15, 0.08, 0.008), 0, 0.505, 0.027), "#f7a0bf", "matte"], [strip([[0, 0.545, 0.07], [0, 0.537, 0.07]], 0.037, false, 6), "#ffd0df", "matte"], [stick(plate(0.076, 0.04, 0.008), 0.038, 0.715, 0.03), WHITE, "gloss"], [stick(plate(0.05, 0.008, 0.004), 0.038, 0.712, 0.038), "#7a5aa8", "matte"], [stick(HEART(0.0009), -0.05, 0.72, 0.03), "#ffe08a", "gloss"], ...bow("#dd6b95", 0, 0.6, 0.034, 1.4, true)],
    upper: () => [[limb(UPPER * 0.62, A0, A0, true), "#fff6e6", "matte"], [cuff(-UPPER * 0.62 + 0.016, 0.024, A0, 0.005), "#ffd9e5", "matte"]], ...legs("#5f80b8", "fabric", PALE), foot: () => shoe("#ffd76a", WHITE, { lace: WHITE, toe: WHITE, m: "matte" }),
  },
  nurse: {
    torso: () => [[shell(0.93, 0.39, 0.016), "#dff2f8", "matte"], [seat(0.46), "#7fc0d2", "matte"], [strip([[0, 0.86, 0.016], [0, 0.4, 0.016]], 0.019), "#c3e4ee", "matte"], ...[0.8, 0.7, 0.6, 0.5].map((y): P => [dot(0, y, 0.022, 0.0115), "#ffffff", "gloss"]), [collar(0.022, 0.07, 0.1, true), "#ffffff", "matte"], [hoop(0.402, 0.014, 0.019), "#a5d6e4", "matte"],
      ...two((d) => [[stick(plate(0.092, 0.075, 0.009), d * 0.12, 0.49, 0.017), "#ffffff", "matte"], [strip([[d * 0.058, 0.905, 0.0085], [d * 0.075, 0.82, 0.0085], [d * 0.06, 0.73, 0.0085], [d * 0.012, 0.67, 0.0085]], 0.031), "#3f5f8c", "gloss"]]), [strip([[0, 0.675, 0.0085], [0.006, 0.62, 0.0085]], 0.031), "#3f5f8c", "gloss"], [stick(bead(0.026, 0.45), 0.006, 0.605, 0.03), "#dfe6ee", "metal"], [stick(CROSS(0.022), 0.14, 0.76, 0.018), "#3fbf9a", "gloss"], [strip([[-0.105, 0.55, 0.005], [-0.105, 0.5, 0.005]], 0.03), "#f58fa8", "gloss"]],
    ...sleeve("#dff2f8", "matte", "#a5d6e4"), ...legs("#7fc0d2"), foot: () => shoe(WHITE, "#bfe0ea", { strap: "#e4f2f6", m: "matte" }),
    head: () => [[tilt(oval([[0, 0.16], [0.13, 0.158], [0.2, 0.14], [0.215, 0.07], [0.2, 0], [0.18, -0.02]], 0.7), -0.2, 0.41, 0.08), "#ffffff", "matte"], [tilt(oval([[0.21, 0.035], [0.222, 0.03], [0.216, 0.004], [0.2, 0]], 0.7), -0.2, 0.41, 0.08), "#a5d6e4", "matte"], [tilt(CROSS(0.042).translate(0, 0.088, 0.146), -0.2, 0.41, 0.08), "#3fbf9a", "gloss"]],
  },
  suit: {
    torso: () => [[shell(0.93, 0.5, 0.005), WHITE, "matte"], ...tie("#f3bf3f", 0.013), [collar(0.013, 0.062, 0.08, true), WHITE, "matte"], [shell(0.89, 0.41, 0.019, vee(0.66, 0.8)), "#4d3f86", "matte"], [seat(0.47), "#3a3163", "matte"], ...[0.62, 0.55, 0.48].map((y): P => [dot(0, y, 0.022, 0.0135), GOLD, "metal"]),
      ...two((d) => [[strip([[d * 0.085, 0.865, 0.01], [d * 0.088, 0.79, 0.026], [d * 0.028, 0.665, 0.01]], 0.025), "#6352a6", "gloss"], [stick(plate(0.075, 0.018, 0.007), d * 0.125, 0.51, 0.02), "#3f3471", "matte"]]), [stick(plate(0.066, 0.016, 0.007), 0.135, 0.735, 0.02), "#3f3471", "matte"], [stick(cut([[-0.024, 0], [-0.014, 0.028], [0, 0.014], [0.013, 0.03], [0.024, 0]]), 0.135, 0.742, 0.02), "#f3bf3f", "matte"]],
    ...sleeve(WHITE, "matte", "#e9e2f7"), ...legs("#3a3163"), foot: () => shoe("#7a4a32", "#3c241a", { lace: "#5a3322" }),
  },
  office: {
    torso: () => [[shell(0.93, 0.47, 0.012), "#9cc6f0", "matte"], [seat(0.5, 0.012), "#414d6b", "matte"], [hoop(0.492, 0.03, 0.02), "#6b4530", "gloss"], [stick(plate(0.042, 0.034, 0.009), 0, 0.492, 0.022), "#e6e9ee", "metal"], ...tie("#2f4d86", 0.02), [collar(0.02, 0.066, 0.08, true), "#b9d8f7", "matte"], [stick(plate(0.07, 0.07, 0.007), -0.13, 0.735, 0.013), "#8ab8e6", "matte"],
      ...two((d) => [[strip([[d * 0.056, 0.9, 0.007], [d * 0.078, 0.8, 0.007], [d * 0.05 + 0.02, 0.665, 0.007]], 0.029), "#ff7a5c", "matte"]]), [stick(plate(0.085, 0.1, 0.008), 0.03, 0.61, 0.03), WHITE, "gloss"], [stick(plate(0.036, 0.04, 0.004), 0.03, 0.622, 0.039), "#ffb27a", "matte"], [stick(plate(0.055, 0.008, 0.004), 0.03, 0.583, 0.039), "#5a6a8c", "matte"]],
    ...sleeve("#9cc6f0", "matte", "#b9d8f7"), ...legs("#414d6b"), foot: () => shoe("#2e2f3b", "#191a22", { lace: "#50526a" }),
  },
  warehouse: {
    torso: () => [[shell(0.93, 0.46, 0.008), "#54637c", "matte"], [seat(0.5), "#4b566c", "fabric"], [shell(0.885, 0.42, 0.021, vee(0.7, 0.62)), "#ff8428", "matte"], [strip([[0, 0.7, 0.006], [0, 0.425, 0.006]], 0.024), "#cf5f12", "matte"], [hoop(0.6, 0.036, 0.0245), "#e9eef2", "metal"], [hoop(0.5, 0.036, 0.0245), "#e9eef2", "metal"], [hoop(0.6, 0.05, 0.0225), "#ffd23c", "matte"], [hoop(0.5, 0.05, 0.0225), "#ffd23c", "matte"],
      ...two((d) => [[strip([[d * 0.1, 0.87, 0.017], [d * 0.13, 0.78, 0.017], [d * 0.13, 0.615, 0.017]], 0.0255), "#e9eef2", "metal"], [strip([[d * 0.1, 0.87, 0.017], [d * 0.13, 0.78, 0.017], [d * 0.13, 0.615, 0.017]], 0.0235, true), "#e9eef2", "metal"]])],
    ...sleeve("#54637c", "matte", "#414e64"), ...legs("#4b566c", "fabric"), foot: () => shoe("#b0713a", "#4a3426", { high: "#b0713a", lace: "#f0d9a8", m: "matte" }),
    head: () => [[tilt(crown([[0.999, 0.17], [0.96, 0.17], [0.88, 0.165], [0.75, 0.16], [0.6, 0.15], [0.42, 0.14], [0.3, 0.135], [0.27, 0.12]]), -0.08), "#ffc928", "gloss"], [tilt(oval([[0.485, 0.16], [0.52, 0.155], [0.525, 0.143], [0.485, 0.135]], 0.95), -0.08), "#f2b51c", "gloss"], [tilt(visor(0.5, 0.15), -0.08), "#f2b51c", "gloss"], ...[-0.11, 0, 0.11].map((x): P => [tilt(sheet(3, 14, (u, v) => { const a = -0.95 + v * 1.95, X = x / 0.5 + (u - 0.5) * 0.09, k = Math.sqrt(1 - X * X); return headAt(X, Math.cos(a) * k, -Math.sin(a) * k, 0.19 - (u === 0 || u === 1 ? 0.03 : 0)); }), -0.08), "#ffd95a", "gloss"])],
  },
  // váy vàng dài ngang gối, tay ngắn, giày bệt
  dress: {
    torso: () => [[shell(0.93, 0.55, 0.014), "#ffd23c", "fabric"], [lathe([[0.232, 0.6], [0.25, 0.55], [0.3, 0.42], [0.345, 0.27], [0.35, 0.255], [0.33, 0.258], [0.24, 0.5]].reverse() as [number, number][]), "#ffd23c", "fabric"], [hoop(0.598, 0.04, 0.026), "#ff9d2e", "fabric"], [collar(0.021), WHITE, "matte"]],
    upper: () => [[limb(UPPER * 0.6, A0, A0, true), "#ffd23c", "fabric"]], thigh: () => [], shin: () => [], foot: () => shoe("#ff9d2e", "#a85a1c", { strap: "#ff9d2e" }),
  },
  teacher: {
    torso: () => [[shell(0.93, 0.46, 0.008), "#fff1d6", "matte"], ...[0.78, 0.71, 0.64, 0.57].map((y): P => [dot(0, y, 0.012, 0.01), "#e0b878", "gloss"]), [collar(0.016, 0.08), WHITE, "matte"], [seat(0.48), "#8c6b52", "matte"], [shell(0.9, 0.4, 0.022, vee(0.5, 0.55, 0.22)), "#4f9d6d", "fabric"], [hoop(0.415, 0.034, 0.026, () => 0.22), "#3f8459", "fabric"],
      ...two((d) => [[strip([[d * 0.098, 0.87, 0.013], [d * 0.1, 0.72, 0.014], [d * 0.055, 0.5, 0.014], [d * 0.052, 0.405, 0.014]], 0.027), "#3f8459", "fabric"], [stick(plate(0.08, 0.07, 0.008), d * 0.14, 0.505, 0.023), "#458e61", "fabric"]]), ...[0.62, 0.54, 0.46].map((y): P => [dot(0.058 + (y - 0.46) * 0.1, y, 0.031, 0.0125), "#f3d9a0", "gloss"]), ...bow("#f3a23c", 0, 0.835, 0.028, 0.95), [stick(bead(0.018, 0.6), 0.135, 0.755, 0.026), "#e8544e", "gloss"], [stick(bead(0.008, 0.6).scale(1.5, 0.7, 1), 0.143, 0.777, 0.028), "#7cc46a", "gloss"]],
    ...sleeve("#4f9d6d", "fabric", "#3f8459"), ...legs("#8c6b52"), foot: () => shoe("#a8583a", "#5a2f22", { strap: "#8f4429" }),
  },
};
function plateBox(w: number, h: number, d: number) { return new THREE.BoxGeometry(w, h, d, 1, 1, 1); }
/** Lưỡi trai: tấm cong chìa ra trước trán. */
function visor(r: number, y: number) { return sheet(20, 5, (u, v) => { const a = (u * 2 - 1) * 1.05, j = Math.round(v * 5), out = [0, 0.05, 0.1, 0.135, 0.13, 0.05][j]! * Math.pow(Math.max(0, Math.cos(a * 1.35)), 0.6), R = r - 0.01 + out; return [Math.sin(a) * R, y + 0.008 - out * 0.42 - (j > 3 ? 0.014 : 0), Math.cos(a) * R * 0.95]; }); }

/* ---------- gộp và vẽ ---------- */
interface Piece { geo: Geo; m: THREE.Material }
const sewn = new Map<string, Piece[]>();
function sew(id: OutfitId, slot: Slot): Piece[] {
  const key = `${id}|${slot}`, had = sewn.get(key); if (had) return had;
  const by = new Map<THREE.Material, Geo[]>();
  for (const [g, c, kind = "matte"] of SUITS[id][slot]?.() ?? []) { const one = g.index ? g.toNonIndexed() : g, m = mat(c, 0, 1, kind); for (const k of Object.keys(one.attributes)) if (k !== "position" && k !== "normal") one.deleteAttribute(k); by.set(m, [...(by.get(m) ?? []), one]); }
  const out = [...by].map(([m, list]) => ({ m, geo: mergeGeometries(list)! })); sewn.set(key, out); return out;
}
/** Một mảnh quần áo của bộ `id`, gắn vào chỗ `slot` của khung người (hệ tọa độ ghi ở figure.ts). Hai bên tay chân dùng chung một hình. */
export function Cloth({ id, slot }: { id: OutfitId; slot: Slot; side?: 1 | -1 }) {
  const list = sew(id, slot);
  return list.length ? <group dispose={null}>{list.map((x, i) => <mesh key={i} geometry={x.geo} material={x.m} castShadow receiveShadow />)}</group> : null;
}
