"use client";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mat, natural } from "./look";
import { limb, type V3 } from "./Nature";
import { IRIS, irisMap, LID, oval, PUPIL } from "./plumage";

/** Rồng: da phủ vảy, vây lưng, đầu có hàm, răng và sừng, cánh là màng da căng giữa các xương ngón. Dựng bằng code, vảy và màng cánh vẽ bằng canvas. */
export interface DragonLook { body: string; back: string; belly: string; wing: string; wingEdge: string; horn: string; eye: [string, string] }
export const MOTHER: DragonLook = { body: "#3f8a74", back: "#1f4a45", belly: "#dcbf8c", wing: "#c26a42", wingEdge: "#6b2f22", horn: "#e4d6b6", eye: ["#e0a02a", "#ffe28a"] };
export const STORM: DragonLook = { body: "#57507a", back: "#2a2542", belly: "#a59bc0", wing: "#7a4a94", wingEdge: "#33204a", horn: "#d6cede", eye: ["#e03c50", "#ffb09a"] };
export const BABIES: DragonLook[] = [
  { body: "#6fa6c9", back: "#38678a", belly: "#e6e4d2", wing: "#a9cde0", wingEdge: "#3f7396", horn: "#efe4c8", eye: ["#8a5a2a", "#e2b46a"] },
  { body: "#a48bc4", back: "#64518c", belly: "#ece2e6", wing: "#cbb6e0", wingEdge: "#6f5a98", horn: "#efe4c8", eye: ["#5a7a4a", "#c2d68a"] },
  { body: "#d99a4a", back: "#96582a", belly: "#f3e4c0", wing: "#edc27c", wingEdge: "#a0622c", horn: "#efe4c8", eye: ["#4a7f8a", "#a9dbe0"] },
  { body: "#cf8296", back: "#8a4a5e", belly: "#f2e2da", wing: "#e6b0be", wingEdge: "#94526a", horn: "#efe4c8", eye: ["#8a5a2a", "#e2b46a"] },
];
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- da vảy ---------- */
const store = new Map<string, unknown>();
const once = <T,>(k: string, make: () => T): T => { if (!store.has(k)) store.set(k, make()); return store.get(k) as T; };
const css = (c: THREE.Color, k = 1) => `rgb(${[c.r, c.g, c.b].map((v) => Math.round(255 * Math.min(1, Math.max(0, v * k)))).join()})`;
/** Da: u đi quanh thân (0,25 = sống lưng, 0,75 = bụng), v từ đuôi (0) lên đầu (1). Vảy xếp như ngói, bụng là các tấm ngang. `relief` = bản xám làm độ gồ. */
function hide(L: DragonLook, relief: boolean): THREE.CanvasTexture {
  const W = 512, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!;
  const [body, back, belly] = [L.body, L.back, L.belly].map((x) => rgb(x)) as [THREE.Color, THREE.Color, THREE.Color], k = new THREE.Color();
  g.fillStyle = relief ? "#333" : css(body, 0.55); g.fillRect(0, 0, W, H);
  const scale = (x: number, y: number, w: number, h: number, color: THREE.Color, n: number) => {
    g.beginPath(); g.moveTo(x - w * 0.5, y - h); g.bezierCurveTo(x - w * 0.62, y - h * 0.3, x - w * 0.3, y - h * 0.05, x, y); g.bezierCurveTo(x + w * 0.3, y - h * 0.05, x + w * 0.62, y - h * 0.3, x + w * 0.5, y - h); g.closePath();
    const r = g.createLinearGradient(0, y - h, 0, y); if (relief) { r.addColorStop(0, "#222"); r.addColorStop(0.75, "#d8d8d8"); r.addColorStop(1, "#a8a8a8"); } else { r.addColorStop(0, css(color, 0.6)); r.addColorStop(0.7, css(color, 0.94 + n * 0.16)); r.addColorStop(1, css(color, 1.2 + n * 0.12)); }
    g.fillStyle = r; g.fill(); g.lineWidth = 1.6; g.strokeStyle = relief ? "#111" : css(color, 0.42); g.stroke();
  };
  const cols = 20, rows = 60, fw = W / cols, fh = H / rows;
  for (let r = rows + 1; r >= 0; r--) for (let i = -1; i <= cols; i++) {
    const seed = r * 71 + ((i + cols) % cols) * 13, x = (i + (r % 2) / 2) * fw, u = (((x / W) % 1) + 1) % 1, top = smooth(0.17, 0.03, Math.abs(u - 0.25)); if (Math.abs(u - 0.75) < 0.075) continue;
    k.copy(body).lerp(back, top * 0.85).lerp(belly, smooth(0.16, 0.08, Math.abs(u - 0.75)) * 0.55); scale(x, (r + 1) * fh, fw * 1.12, fh * 1.8, k, rnd(seed));
  }
  // tấm bụng: rộng, chồng mép nhau
  const plates = 40, ph = H / plates; for (let r = plates + 1; r >= 0; r--) { const y = (r + 1) * ph, x = 0.75 * W, w = 0.25 * W; g.beginPath(); g.moveTo(x - w / 2, y - ph * 1.6); g.quadraticCurveTo(x - w * 0.5, y - ph * 0.25, x, y); g.quadraticCurveTo(x + w * 0.5, y - ph * 0.25, x + w / 2, y - ph * 1.6); g.closePath(); const q = g.createLinearGradient(0, y - ph * 1.4, 0, y); if (relief) { q.addColorStop(0, "#333"); q.addColorStop(1, "#ccc"); } else { q.addColorStop(0, css(belly, 0.68)); q.addColorStop(0.8, css(belly, 1)); q.addColorStop(1, css(belly, 1.12)); } g.fillStyle = q; g.fill(); g.strokeStyle = relief ? "#111" : css(belly, 0.55); g.lineWidth = 1.5; g.stroke(); }
  const t = new THREE.CanvasTexture(c); if (!relief) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** Màu sRGB 0–1 của một mã màu đã dịu bớt, để vẽ lên canvas. */
function rgb(c: string): THREE.Color { const v = parseInt(natural(c).getHexString(), 16); const k = new THREE.Color(); k.r = (v >> 16) / 255; k.g = ((v >> 8) & 255) / 255; k.b = (v & 255) / 255; return k; }
const skinMat = (L: DragonLook, small: boolean) => once(`skin${L.body}${small}`, () => new THREE.MeshStandardMaterial({ map: once(`hide${L.body}`, () => hide(L, false)), bumpMap: once("relief", () => hide(L, true)), bumpScale: small ? 0.6 : 1.6, roughness: 0.5, metalness: 0.08 }));
/** Màng cánh: sẫm ở gốc và sát xương, có gân máu tỏa ra. */
const webMat = (L: DragonLook) => once(`web${L.wing}`, () => {
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d")!, a = rgb(L.wing), b = rgb(L.wingEdge);
  g.fillStyle = css(a); g.fillRect(0, 0, S, S);
  let r = g.createLinearGradient(0, 0, S, 0); for (const [p, o] of [[0, 0.75], [0.16, 0.22], [0.5, 0], [0.84, 0.22], [1, 0.75]] as const) r.addColorStop(p, css(b).replace("rgb", "rgba").replace(")", `,${o})`)); g.fillStyle = r; g.fillRect(0, 0, S, S);
  r = g.createLinearGradient(0, S, 0, 0); r.addColorStop(0, css(b).replace("rgb", "rgba").replace(")", ",.9)")); r.addColorStop(0.45, css(b).replace("rgb", "rgba").replace(")", ",.12)")); r.addColorStop(0.92, css(b).replace("rgb", "rgba").replace(")", ",.05)")); r.addColorStop(1, css(b).replace("rgb", "rgba").replace(")", ",.65)")); g.fillStyle = r; g.fillRect(0, 0, S, S);
  g.strokeStyle = css(b); for (let i = 0; i < 26; i++) { let x = rnd(i) * S, y = S - rnd(i + 50) * S * 0.75, d = -1.57 + (rnd(i + 90) - 0.5) * 0.9; g.globalAlpha = 0.16 + rnd(i + 7) * 0.16; g.lineWidth = 0.7 + rnd(i + 3) * 1.6; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 7; s++) { d += (rnd(i * 9 + s) - 0.5) * 0.7; x += Math.cos(d) * 13; y += Math.sin(d) * 13; g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.16 });
});

/* ---------- thân uốn lượn ---------- */
// Các vòng dọc trục z (đầu ở -z, đuôi ở +z), bán kính nội suy giữa các mốc. Mỗi khung hình dời vòng để đuôi uốn; vây lưng và chóp đuôi đi theo.
const RINGS = 46, SEG = 24, Z0 = -1.75, Z1 = 4.1, LEN = Z1 - Z0;
const KEYS: [u: number, r: number][] = [[0, 0.24], [0.1, 0.23], [0.2, 0.32], [0.33, 0.62], [0.45, 0.66], [0.58, 0.42], [0.72, 0.24], [0.88, 0.12], [1, 0.045]];
const radius = (u: number) => { let i = 0; while (i < KEYS.length - 2 && u > KEYS[i + 1]![0]) i++; const [a, ra] = KEYS[i]!, [b, rb] = KEYS[i + 1]!, k = (u - a) / (b - a); return ra + (rb - ra) * k * k * (3 - 2 * k); };
const RING = Array.from({ length: RINGS }, (_, i) => { const u = i / (RINGS - 1), slope = (radius(Math.min(1, u + 0.01)) - radius(Math.max(0, u - 0.01))) / (0.02 * LEN); return { u, r: radius(u), nz: -slope }; });
/** Gai lưng: chừa chỗ yên ngồi. */
const FINS = Array.from({ length: 25 }, (_, i) => 0.055 + i * 0.0365).filter((u) => u < 0.19 || u > 0.345).map((u) => ({ u, h: 0.1 + radius(u) * 0.46 }));
const mid = (u: number, t: number): [number, number] => { const w = Math.max(0, u - 0.4); return [Math.sin(t * 2.6 - u * 6) * 2.2 * w * w, (u < 0.3 ? 0.62 * ((0.3 - u) / 0.3) ** 1.6 : 0) + Math.cos(t * 2.2 - u * 5) * 0.55 * w]; };
const tube = (rows: number, seg: number) => { const idx: number[] = []; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } return idx; };
export interface Spine { body: THREE.BufferGeometry; fins: THREE.BufferGeometry }
function spineGeo(): Spine {
  const body = new THREE.BufferGeometry(), fins = new THREE.BufferGeometry(), n = RINGS * (SEG + 1), uv: number[] = [], m = (FINS.length + 1) * 9;
  for (const { u } of RING) for (let j = 0; j <= SEG; j++) uv.push(j / SEG, 1 - u);
  for (const [g, c] of [[body, n], [fins, m]] as const) { g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(c * 3), 3)); }
  body.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); body.setIndex(tube(RINGS, SEG));
  return { body, fins };
}
function bend(s: Spine, t: number) {
  const p = s.body.attributes.position as THREE.BufferAttribute, nn = s.body.attributes.normal as THREE.BufferAttribute, f = s.fins.attributes.position as THREE.BufferAttribute, fn = s.fins.attributes.normal as THREE.BufferAttribute;
  RING.forEach(({ u, r, nz }, i) => { const [cx, cy] = mid(u, t), z = Z0 + LEN * u; for (let j = 0; j <= SEG; j++) { const a = (j / SEG) * 6.28319, c = Math.cos(a), q = Math.sin(a), n = i * (SEG + 1) + j; p.setXYZ(n, cx + c * r, cy + q * r * 0.96, z); nn.setXYZ(n, c, q, nz); } });
  FINS.forEach(({ u, h }, i) => {
    const du = 0.034 * (0.6 + radius(u)), [ax, ay] = mid(u, t), [bx, by] = mid(u + du, t), ya = ay + radius(u) * 0.93, yb = by + radius(u + du) * 0.93, za = Z0 + LEN * u, zb = Z0 + LEN * (u + du), w = 0.03 + h * 0.13, tip = [bx, yb + h, zb + h * 0.75] as const, A = [ax, ya, za] as const, L = [bx - w, yb, zb] as const, R = [bx + w, yb, zb] as const;
    [A, L, tip, A, tip, R, L, R, tip].forEach((q, k) => { f.setXYZ(i * 9 + k, q[0], q[1], q[2]); if (k < 3) fn.setXYZ(i * 9 + k, -0.94, 0.3, -0.15); else if (k < 6) fn.setXYZ(i * 9 + k, 0.94, 0.3, -0.15); else fn.setXYZ(i * 9 + k, 0, 0.3, 0.95); });
  });
  // chóp đuôi hình mũi giáo
  const at = FINS.length * 9, [ex, ey] = mid(0.985, t), z = Z0 + LEN * 0.985; ([[0, 0.05, -0.08], [-0.2, 0.02, 0.1], [0, 0.04, 0.46], [0, 0.05, -0.08], [0, 0.04, 0.46], [0.2, 0.02, 0.1], [0, 0, 0], [0, 0, 0], [0, 0, 0]] as const).forEach((q, k) => { f.setXYZ(at + k, ex + q[0], ey + q[1], z + q[2]); fn.setXYZ(at + k, 0, 1, 0); });
  p.needsUpdate = nn.needsUpdate = f.needsUpdate = fn.needsUpdate = true;
}
/** Thân rồng uốn lượn; nhiều rồng con dùng chung một thân cho nhẹ. */
export function useSpine(speed = 1): Spine {
  const s = useMemo(spineGeo, []);
  useEffect(() => () => { s.body.dispose(); s.fins.dispose(); }, [s]);
  useFrame(({ clock }) => bend(s, clock.elapsedTime * speed));
  return s;
}

/* ---------- đầu, chân ---------- */
type Row = readonly [z: number, w: number, up: number, down: number, y?: number];
/** Khối nối qua các vòng bầu dục dọc trục z (từ mõm ra gáy). */
function loft(rows: readonly Row[], seg = 28): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p: number[] = [], uv: number[] = [];
  for (const [z, w, up, down, y = 0] of rows) for (let j = 0; j <= seg; j++) { const a = (j / seg) * 6.28319, c = Math.cos(a), s = Math.sin(a); p.push(Math.sign(c) * Math.abs(c) ** 0.86 * w, y + (s > 0 ? s * up : s * down), z); uv.push(j / seg, 0.62 - z * 0.24); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(tube(rows.length, seg)); g.computeVertexNormals();
  const n = g.attributes.normal!, v = new THREE.Vector3(); rows.forEach((_, i) => { const a = i * (seg + 1), b = a + seg; v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); });
  return g;
}
/** Dán vảy lưng lên khối bất kỳ: `ax` = trục chạy dọc theo xương (0 = x, 2 = z). */
function scaly(g: THREE.BufferGeometry, ax: 0 | 2): THREE.BufferGeometry {
  const p = g.attributes.position!, n = g.attributes.normal!, uv: number[] = [];
  for (let i = 0; i < p.count; i++) uv.push(0.02 + (Math.abs(Math.atan2(n.getY(i), ax ? n.getX(i) : n.getZ(i))) / Math.PI) * 0.46, 0.5 - (ax ? p.getZ(i) : p.getX(i)) * 0.26);
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); return g;
}
type Pt = readonly [number, number, number, number];
const pair = (list: readonly (readonly Pt[])[], seg = 9) => mergeGeometries([1, -1].flatMap((d) => list.map((pts) => limb(pts.map(([x, y, z, r]) => [x * d, y, z, r] as Pt), seg))))!;
const SKULL = () => once("skull", () => loft([[-0.95, 0.01, 0.01, 0.01], [-0.94, 0.1, 0.06, 0.05], [-0.88, 0.17, 0.115, 0.075], [-0.76, 0.19, 0.12, 0.08], [-0.6, 0.195, 0.115, 0.085], [-0.46, 0.225, 0.15, 0.1], [-0.34, 0.285, 0.23, 0.11], [-0.2, 0.34, 0.3, 0.13], [0, 0.365, 0.325, 0.17], [0.2, 0.335, 0.3, 0.21], [0.36, 0.26, 0.25, 0.23], [0.52, 0.2, 0.2, 0.2]]));
const JAW = () => once("jaw", () => loft([[-0.95, 0.01, 0.01, 0.01], [-0.93, 0.08, 0.02, 0.03], [-0.86, 0.13, 0.025, 0.05], [-0.62, 0.155, 0.03, 0.065], [-0.4, 0.2, 0.035, 0.085], [-0.15, 0.26, 0.05, 0.11], [0.06, 0.27, 0.06, 0.12], [0.2, 0.2, 0.05, 0.08], [0.26, 0.01, 0.01, 0.01]].map(([z, w, u, d]) => [z! - 0.1, w!, u!, d!] as Row)));
/** Sừng, răng, vuốt ở đầu (chất sừng). */
const HORNS = () => once("horns", () => mergeGeometries([pair([[[0.18, 0.24, 0.16, 0.085], [0.24, 0.4, 0.36, 0.075], [0.3, 0.5, 0.62, 0.056], [0.34, 0.5, 0.88, 0.034], [0.35, 0.44, 1.08, 0.005]], [[0.31, 0.04, 0.22, 0.05], [0.43, 0.02, 0.42, 0.034], [0.5, 0.06, 0.62, 0.004]], [[0.3, -0.12, 0.16, 0.038], [0.39, -0.17, 0.32, 0.024], [0.44, -0.16, 0.46, 0.004]], [[0.02, 0.1, -0.86, 0.03], [0.02, 0.18, -0.84, 0.018], [0.02, 0.24, -0.79, 0.003]]], 10),
  pair([[-0.85, 0.075], [-0.74, 0.1], [-0.62, 0.07], [-0.52, 0.08], [-0.42, 0.06]].map(([z, l]) => [[0.15 + (z! + 0.85) * 0.12, -0.05, z!, 0.022], [0.155 + (z! + 0.85) * 0.12, -0.05 - l!, z! - 0.01, 0.003]]), 6)])!);
const BROW = () => once("brow", () => scaly(pair([[[0.17, 0.2, -0.46, 0.03], [0.27, 0.285, -0.3, 0.062], [0.33, 0.3, -0.12, 0.066], [0.32, 0.27, 0.06, 0.03]]]), 2));
const LEGS = () => once("legs", () => scaly(pair([[[0.3, -0.12, 0.62, 0.17], [0.46, -0.34, 0.92, 0.23], [0.58, -0.5, 1.24, 0.15], [0.58, -0.46, 1.55, 0.085], [0.56, -0.52, 1.74, 0.09], [0.56, -0.56, 1.84, 0.05]], [[0.3, -0.2, -0.62, 0.12], [0.46, -0.42, -0.5, 0.13], [0.5, -0.58, -0.24, 0.08], [0.48, -0.56, 0.02, 0.055], [0.47, -0.58, 0.1, 0.05]], ...[-0.09, 0, 0.09].flatMap((d): Pt[][] => [[[0.56 + d * 0.4, -0.54, 1.72, 0.045], [0.56 + d, -0.6, 1.9, 0.038], [0.56 + d * 1.3, -0.65, 2, 0.026]], [[0.47 + d * 0.4, -0.58, 0.04, 0.035], [0.47 + d * 0.9, -0.63, 0.18, 0.028], [0.47 + d * 1.1, -0.67, 0.25, 0.02]]])]), 2));
const CLAWS = () => once("claws", () => pair([-0.09, 0, 0.09].flatMap((d): Pt[][] => [[[0.56 + d * 1.3, -0.64, 1.98, 0.026], [0.56 + d * 1.4, -0.69, 2.07, 0.018], [0.56 + d * 1.4, -0.76, 2.11, 0.002]], [[0.47 + d * 1.1, -0.66, 0.24, 0.02], [0.47 + d * 1.15, -0.71, 0.3, 0.013], [0.47 + d * 1.15, -0.76, 0.32, 0.002]]]), 6));

/* ---------- cánh ---------- */
type P2 = readonly [x: number, z: number];
/** Màng căng giữa các tia xòe từ `o`; `dip` = mép sau lõm vào bao nhiêu. Lòng màng võng theo y nên nhân tỉ lệ y là phồng lên hay xẹp xuống. */
function web(o: P2, tips: readonly P2[], dip: readonly number[]): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], idx: number[] = [], n = 12, m = 9;
  for (let k = 0; k < tips.length - 1; k++) { const A = tips[k]!, B = tips[k + 1]!, at = p.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const s = i / n, t = j / m, e = t * (1 - dip[k]! * Math.sin(Math.PI * s)); p.push(o[0] + (A[0] + (B[0] - A[0]) * s - o[0]) * e, 0.24 * Math.sin(Math.PI * s) * Math.sin(Math.PI * 0.55 * t), o[1] + (A[1] + (B[1] - A[1]) * s - o[1]) * e); uv.push(s, t); if (i < n && j < m) { const a = at + i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const W1: P2 = [1.7, -0.75], W2: P2 = [0, -0.75], TIPS1: P2[] = [[0, -0.4], [0, 1.15], [0.86, 1.42], [1.7, 1.55]], TIPS2: P2[] = [[0, 1.55], [1.2, 1.72], [2.2, 1.18], [2.85, 0.12]];
const INNER = () => once("inner", () => web(W1, TIPS1, [0, 0.2, 0.18])), OUTER = () => once("outer", () => web(W2, TIPS2, [0.17, 0.17, 0.19]));
const spar = (o: P2, tip: P2, r: number): Pt[] => [0, 0.35, 0.7, 1].map((t, i) => [o[0] + (tip[0] - o[0]) * t, 0.015 * Math.sin(Math.PI * t), o[1] + (tip[1] - o[1]) * t, [r, r * 0.72, r * 0.5, r * 0.12][i]!]);
const BONES1 = () => once("bones1", () => scaly(mergeGeometries([limb([[-0.1, 0, -0.3, 0.19], [0.35, 0.02, -0.46, 0.15], [0.9, 0.03, -0.6, 0.105], [1.4, 0.02, -0.7, 0.09], [1.72, 0, -0.75, 0.095]], 10), limb(spar(W1, TIPS1[2]!, 0.055), 7), limb(spar(W1, TIPS1[3]!, 0.06), 7)])!, 0));
const BONES2 = () => once("bones2", () => scaly(mergeGeometries([limb(spar(W2, TIPS2[3]!, 0.085), 9), limb(spar(W2, TIPS2[2]!, 0.055), 7), limb(spar(W2, TIPS2[1]!, 0.055), 7)])!, 0));
const THUMB = () => once("thumb", () => limb([[0, 0.03, -0.78, 0.055], [0.06, 0.12, -0.94, 0.036], [0.13, 0.1, -1.1, 0.004]], 8));
function Wing({ side, look, flap, skin }: { side: 1 | -1; look: DragonLook; flap: RefObject<number>; skin: THREE.Material }) {
  const inner = useRef<THREE.Group>(null), outer = useRef<THREE.Group>(null), a = useRef<THREE.Mesh>(null), b = useRef<THREE.Mesh>(null), m = webMat(look);
  useFrame(() => {
    const p = flap.current; if (inner.current) inner.current.rotation.z = 0.2 + Math.sin(p) * 0.55; if (outer.current) outer.current.rotation.z = -0.16 + Math.sin(p - 0.9) * 0.62;
    // cánh đập xuống thì gió đẩy màng phồng lên, nhấc lên thì xẹp xuống
    for (const [g, q] of [[a.current, Math.cos(p)], [b.current, Math.cos(p - 0.7)]] as const) if (g) { const k = 0.25 - q * 0.75; g.scale.y = Math.abs(k) < 0.08 ? 0.08 : k; }
  });
  return (
    <group position={[side * 0.42, 0.34, -0.1]} scale={[side, 1, 1]}><group ref={inner}>
      <mesh ref={a} geometry={INNER()} material={m} castShadow /><mesh geometry={BONES1()} material={skin} castShadow />
      <group ref={outer} position={[1.7, 0, 0]}><mesh ref={b} geometry={OUTER()} material={m} castShadow /><mesh geometry={BONES2()} material={skin} castShadow /><mesh geometry={THUMB()} material={mat(look.horn, 0, 1, "gloss")} /></group>
    </group></group>
  );
}

/* ---------- mắt ---------- */
const white = new THREE.MeshStandardMaterial({ color: "#efe6cf", roughness: 0.2 }), black = new THREE.MeshStandardMaterial({ color: "#0a0709", roughness: 0.08 }), shine = new THREE.MeshBasicMaterial({ color: "#ffffff" });
function Eyeball({ d, look, baby }: { d: 1 | -1; look: DragonLook; baby: boolean }) {
  const r = baby ? 0.155 : 0.1, iris = once(`iris${look.eye}`, () => new THREE.MeshStandardMaterial({ map: irisMap(...look.eye), roughness: 0.2 }));
  return <group position={[d * (baby ? 0.24 : 0.275), baby ? 0.12 : 0.14, baby ? -0.27 : -0.25]} rotation={[0, d * (Math.PI - (baby ? 0.62 : 0.85)), 0]} scale={r}><mesh geometry={oval(1, 1, 1)} material={white} /><mesh geometry={IRIS} material={iris} scale={1.015} /><mesh geometry={PUPIL} material={black} scale={baby ? 1.04 : [0.34, 1.02, 1.045]} /><mesh geometry={oval(1, 1, 1)} material={shine} scale={[0.16, 0.18, 0.07]} position={[-0.28, 0.36, 0.94]} /><mesh geometry={LID} material={mat(look.back, 0, 1, "matte")} scale={1.13} rotation={[baby ? -0.95 : -0.62, 0, 0]} /></group>;
}

/** Rồng bay, mặt hướng -z. `flap` = pha vỗ cánh (đổi trực tiếp mỗi khung hình). `baby` = đầu to, mắt tròn. */
export function Dragon({ look, spine, flap, baby = false, open = 0, children }: { look: DragonLook; spine: Spine; flap: RefObject<number>; baby?: boolean; open?: number; children?: ReactNode }) {
  const head = useRef<THREE.Group>(null), jaw = useRef<THREE.Mesh>(null), skin = skinMat(look, baby), horn = mat(look.horn, 0, 1, "gloss");
  useFrame(({ clock }) => { const e = clock.elapsedTime; if (head.current) { head.current.rotation.y = Math.sin(e * 1.3) * 0.12; head.current.rotation.x = Math.sin(e * 1.9) * 0.06; } if (jaw.current) jaw.current.rotation.x = -open * (0.4 + Math.sin(e * 2.3) * 0.08); });
  return (
    <group dispose={null}>
      <mesh geometry={spine.body} material={skin} frustumCulled={false} castShadow receiveShadow /><mesh geometry={spine.fins} material={once(`fin${look.horn}`, () => new THREE.MeshStandardMaterial({ color: natural(look.horn), roughness: 0.8, side: THREE.DoubleSide }))} frustumCulled={false} castShadow />
      <mesh geometry={LEGS()} material={skin} castShadow receiveShadow /><mesh geometry={CLAWS()} material={horn} />
      <group ref={head} position={[0, 0.74, -1.9]} scale={baby ? [1.6, 1.6, 1.3] : [1.12, 1.12, 1.12] as V3}>
        <mesh geometry={SKULL()} material={skin} castShadow receiveShadow /><mesh geometry={BROW()} material={skin} castShadow /><mesh geometry={HORNS()} material={horn} castShadow />
        <mesh ref={jaw} geometry={JAW()} material={skin} position={[0, -0.12, 0.1]} castShadow><mesh geometry={oval(0.085, 0.03, 0.36)} material={mat("#b0505f", 0, 1, "gloss")} position={[0, 0.03, -0.52]} /><mesh geometry={oval(0.17, 0.02, 0.4)} material={mat("#6e2636", 0, 1, "gloss")} position={[0, 0.022, -0.44]} /></mesh><mesh geometry={oval(0.16, 0.02, 0.4)} material={mat("#7a2f3f", 0, 1, "gloss")} position={[0, -0.075, -0.46]} />
        {([1, -1] as const).map((d) => <group key={d}><Eyeball d={d} look={look} baby={baby} /><mesh geometry={oval(1, 1, 1)} material={black} scale={[0.022, 0.012, 0.032]} position={[d * 0.082, 0.1, -0.87]} rotation={[0.35, d * 0.5, d * -0.5]} /></group>)}
      </group>
      <Wing side={1} look={look} flap={flap} skin={skin} /><Wing side={-1} look={look} flap={flap} skin={skin} />
      {children}
    </group>
  );
}
