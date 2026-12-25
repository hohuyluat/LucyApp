"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Glow } from "./kit";
import { mat, natural, useTier } from "./look";

/**
 * Thiên nhiên dùng chung cho mọi cảnh ngoài trời: cây có thân, cành và từng cụm lá, bụi, cỏ, hoa, mây mềm, nước gợn sóng, đồi và núi xa, lửa.
 * Tất cả dựng bằng code: lá, cỏ, mây là ảnh vẽ bằng canvas dán lên các tấm nhỏ; cả rừng chỉ tốn vài lệnh vẽ.
 */
export type V3 = [number, number, number];
/** Số giả ngẫu nhiên cố định theo hạt giống: mỗi lần mở cảnh cây cối vẫn y như cũ. */
export const seeded = (s: number) => { let x = (s * 48271) % 2147483647 || 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
const once = <T,>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

/* ---------- lá, cỏ ---------- */
/** Một cụm lá nhìn gần: vài chục chiếc lá có gân, sáng tối khác nhau (màu do vật liệu nhuộm). */
const leafTex = once(() => canvas(256, 256, (g) => {
  const R = seeded(11);
  g.fillStyle = "#86887a"; g.beginPath(); g.ellipse(128, 128, 46, 46, 0, 0, 7); g.fill();
  for (let i = 0; i < 120; i++) {
    const a = R() * 6.283, d = Math.pow(R(), 0.62) * 98, l = 15 + R() * 15, w = l * (0.42 + R() * 0.16), v = 118 + (i / 120) * 104 + R() * 32, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    g.save(); g.translate(x, y); g.rotate(a + (R() - 0.5) * 1.9);
    g.fillStyle = `rgb(${v * (0.93 + R() * 0.12) | 0},${v * 0.99 | 0},${v * (0.84 + R() * 0.16) | 0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -w, l, 0); g.quadraticCurveTo(-l * 0.1, w, -l, 0); g.fill();
    g.strokeStyle = `rgba(${v * 0.76 | 0},${v * 0.78 | 0},${v * 0.66 | 0},.8)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-l * 0.9, 0); g.lineTo(l * 0.8, 0); g.stroke(); g.restore();
  }
}));
/** Bụi cỏ: các ngọn cong, gốc tối ngọn sáng. */
const bladeTex = once(() => canvas(256, 128, (g) => {
  const R = seeded(5);
  for (let i = 0; i < 46; i++) {
    const x = 14 + R() * 228, h = 52 + R() * 72, lean = (R() - 0.5) * 56, w = 2.6 + R() * 2.8, r = g.createLinearGradient(0, 128, 0, 128 - h), v = 175 + R() * 70;
    r.addColorStop(0, `rgb(${v * 0.62 | 0},${v * 0.68 | 0},${v * 0.5 | 0})`); r.addColorStop(1, `rgb(${v * 0.98 | 0},${v | 0},${v * 0.74 | 0})`);
    g.fillStyle = r; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x - w * 0.6 + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); g.quadraticCurveTo(x + w * 0.8 + lean * 0.3, 128 - h * 0.55, x + w, 128); g.fill();
  }
}));
const time = { value: 0 };
const cardMats = new Map<string, THREE.MeshLambertMaterial>();
/** Vật liệu cho tấm lá/cỏ (loại rẻ: hàng nghìn tấm chồng nhau, lá không cần bóng): khoét theo ảnh, sáng đều hai mặt, đung đưa theo gió. `sway` = biên độ (mét). */
export function cardMat(kind: "leaf" | "blade", color: string, sway: number): THREE.MeshLambertMaterial {
  const k = `${kind}|${color}|${sway}`; let m = cardMats.get(k);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({ map: kind === "leaf" ? leafTex() : bladeTex(), alphaTest: kind === "leaf" ? 0.45 : 0.35, side: THREE.DoubleSide, color: natural(color).multiplyScalar(1.22), vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSway: { value: sway } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime, uSway;").replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec4 o = modelMatrix *
      #ifdef USE_INSTANCING
        instanceMatrix *
      #endif
        vec4(0., 0., 0., 1.); float ph = o.x * .35 + o.z * .27, k = uSway * smoothstep(.2, 3., position.y ${kind === "blade" ? "* 6." : ""});
        transformed.x += (sin(uTime * 1.1 + ph) + .4 * sin(uTime * 2.7 + ph * 2. + position.y * 2.)) * k; transformed.z += cos(uTime * .9 + ph * 1.3) * k * .7;
        transformed.y += sin(uTime * 3.1 + position.x * 5. + position.z * 4.) * k * .18; }`);
    // mặt sau của tấm lá vẫn nhận sáng như mặt trước, nếu không tán cây sẽ lốm đốm đen
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  m.customProgramCacheKey = () => `card-${kind}`;
  cardMats.set(k, m); return m;
}
interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }
const buf = (): Buf => ({ p: [], n: [], u: [], c: [], i: [] });
const build = (b: Buf) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); g.computeBoundingSphere(); return g; };
const X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
/** Dán một tấm: tâm `o`, hai trục `X`, `Y` (nửa cạnh); pháp tuyến tỏa từ `from` để tán cây tròn khối, `lit` = độ sáng. */
function card(b: Buf, o: THREE.Vector3, from: THREE.Vector3, lit: number) {
  const at = b.p.length / 3;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    Q.copy(o).addScaledVector(X, sx).addScaledVector(Y, sy); b.p.push(Q.x, Q.y, Q.z);
    N.copy(Q).sub(from).normalize(); N.y += 0.25; N.normalize(); b.n.push(N.x, N.y, N.z); b.u.push((sx + 1) / 2, (sy + 1) / 2); b.c.push(lit, lit, lit);
  }
  b.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
}
/** Lõi tối trong tán: nhìn xuyên kẽ lá không thấy trời ở phía bên kia. */
function core(b: Buf, o: THREE.Vector3, r: number, lit: number) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position!, at = b.p.length / 3;
  for (let i = 0; i < p.count; i++) { Q.fromBufferAttribute(p, i); N.copy(Q).normalize(); b.p.push(o.x + Q.x, o.y + Q.y * 0.86, o.z + Q.z); b.n.push(N.x, N.y, N.z); b.u.push(0.5, 0.5); b.c.push(lit, lit, lit); b.i.push(at + i); }
}
type Clump = readonly [x: number, y: number, z: number, r: number];
/** Tán lá: mỗi cụm [x, y, z, bán kính] phủ các tấm lá cỡ `size`, `per` tấm trên một đơn vị diện tích. */
export function crown(clumps: readonly Clump[], per: number, size: number, seed: number) {
  const b = buf(), R = seeded(seed), o = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), lo = Math.min(...clumps.map((k) => k[1] - k[3])), hi = Math.max(...clumps.map((k) => k[1] + k[3]));
  for (const [cx, cy, cz, r] of clumps) {
    const n = Math.max(6, Math.round(per * r * r)); c.set(cx, cy, cz); core(b, c, r * 0.66, 0.34 + 0.2 * ((cy - lo) / (hi - lo)));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * 2 - 1, a = i * 2.39996 + R() * 0.7, q = Math.sqrt(1 - u * u), out = 0.7 + R() * 0.3; d.set(q * Math.cos(a), u, q * Math.sin(a));
      o.set(cx + d.x * r * out, cy + d.y * r * out * 0.86, cz + d.z * r * out);
      N.set(d.x + (R() - 0.5) * 1.3, d.y + (R() - 0.5) * 1.3, d.z + (R() - 0.5) * 1.3).normalize(); X.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(N).normalize(); Y.crossVectors(N, X);
      const s = size * (0.8 + R() * 0.45) * 0.5; X.multiplyScalar(s); Y.multiplyScalar(s);
      card(b, o, c, (0.5 + 0.5 * smooth(lo - 0.2, hi, o.y)) * (0.72 + 0.28 * smooth(0.68, 1, out)) * (0.92 + R() * 0.16));
    }
  }
  return build(b);
}
/** Thông: từng tầng cành xòe, chúc xuống. */
function pine(seed: number) {
  const b = buf(), R = seeded(seed), o = new THREE.Vector3(), c = new THREE.Vector3();
  for (let j = 0; j < 8; j++) {
    const y = 0.75 + j * 0.5, r = 1.28 * (1 - j / 8.4) + 0.08, n = 15 - j; core(b, c.set(0, y - r * 0.06, 0), r * 0.3, 0.3);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + j * 0.7 + R() * 0.3; X.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(r * 0.52); Y.set(Math.cos(a), -0.5, Math.sin(a)).normalize().multiplyScalar(r * 0.56); o.set(Math.cos(a) * r * 0.55, y - r * 0.12, Math.sin(a) * r * 0.55); c.set(0, y - 0.6, 0); card(b, o, c, (0.62 + j * 0.05) * (0.88 + R() * 0.2)); }
  }
  return build(b);
}
/** Thân và cành: ống thuôn dần theo các điểm [x, y, z, bán kính]. */
export function limb(pts: readonly (readonly [number, number, number, number])[], seg = 8) {
  const p: number[] = [], idx: number[] = [], a = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  pts.forEach(([x, y, z, r], i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)]!, w = pts[Math.max(i - 1, 0)]!; t.set(q[0] - w[0], q[1] - w[1], q[2] - w[2]).normalize(); u.set(1, 0, 0.13).cross(t).normalize(); v.crossVectors(t, u);
    for (let k = 0; k < seg; k++) { const e = (k / seg) * 6.283, f = r * (1 + 0.1 * Math.sin(k * 2.1 + i)); a.set(x, y, z).addScaledVector(u, Math.cos(e) * f).addScaledVector(v, Math.sin(e) * f); p.push(a.x, a.y, a.z); if (i) { const m = (i - 1) * seg, h = i * seg, k2 = (k + 1) % seg; idx.push(m + k, h + k, m + k2, h + k, h + k2, m + k2); } }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const TRUNK: readonly (readonly [number, number, number, number])[] = [[0, -0.1, 0, 0.36], [0, 0.16, 0, 0.22], [0.04, 0.8, 0.02, 0.165], [-0.02, 1.6, 0.05, 0.13], [0.05, 2.6, 0, 0.06]];
interface Kind3 { crown: THREE.BufferGeometry; trunk: THREE.BufferGeometry; color: string }
/** 0 tán tròn · 1 tán cao · 2 tán xòe · 3 thông. Cao khoảng 4 khi `s` = 1. */
const KINDS = once((): Kind3[] => [
  { crown: crown([[0, 2.75, 0, 1.08], [0.82, 2.3, 0.3, 0.72], [-0.8, 2.35, 0.22, 0.74], [0.1, 2.25, -0.78, 0.74], [0.12, 3.35, 0.1, 0.72], [-0.1, 2.2, 0.8, 0.66]], 62, 0.82, 3), trunk: mergeGeometries([limb(TRUNK), limb([[0.02, 1.2, 0.02, 0.09], [0.4, 1.75, 0.15, 0.06], [0.8, 2.2, 0.3, 0.025]], 6), limb([[0, 1.35, 0.03, 0.085], [-0.38, 1.85, 0.1, 0.055], [-0.75, 2.3, 0.2, 0.025]], 6)])!, color: "#7fd350" },
  { crown: crown([[0, 2.2, 0, 0.88], [0.24, 3, 0.1, 0.84], [-0.2, 3.7, 0, 0.66], [0.5, 2.3, 0.3, 0.6], [-0.55, 2.45, -0.1, 0.62], [0, 2.4, -0.55, 0.6]], 64, 0.78, 8), trunk: mergeGeometries([limb([[0, -0.1, 0, 0.3], [0, 0.16, 0, 0.19], [0.02, 1, 0, 0.14], [0, 2.2, 0.03, 0.1], [0, 3.3, 0, 0.04]]), limb([[0, 1.3, 0, 0.07], [0.3, 1.9, 0.18, 0.045], [0.5, 2.3, 0.3, 0.02]], 6)])!, color: "#8fdc5a" },
  { crown: crown([[0, 2.7, 0, 0.86], [1.02, 2.4, 0.1, 0.72], [-1, 2.5, 0.05, 0.74], [0.35, 2.45, 0.92, 0.7], [-0.4, 2.45, -0.92, 0.7], [0.5, 2.95, -0.45, 0.66], [-0.45, 3, 0.5, 0.66]], 60, 0.84, 14), trunk: mergeGeometries([limb([[0, -0.1, 0, 0.42], [0, 0.16, 0, 0.26], [0.03, 0.8, 0, 0.2], [0, 1.4, 0, 0.15], [0, 2.4, 0, 0.06]]), limb([[0.02, 1, 0, 0.12], [0.5, 1.7, 0.05, 0.08], [1, 2.3, 0.1, 0.03]], 6), limb([[0, 1.15, 0, 0.11], [-0.5, 1.8, 0.02, 0.07], [-0.98, 2.4, 0.05, 0.03]], 6), limb([[0, 1.2, 0, 0.1], [0.2, 1.8, 0.45, 0.06], [0.35, 2.35, 0.9, 0.025]], 6)])!, color: "#74cc52" },
  { crown: pine(21), trunk: limb([[0, -0.1, 0, 0.26], [0, 0.16, 0, 0.17], [0, 2, 0, 0.1], [0, 4.6, 0, 0.02]]), color: "#4dbb7c" },
]);
const BUSH = once(() => crown([[0, 0.42, 0, 0.56], [0.42, 0.32, 0.1, 0.4], [-0.4, 0.34, -0.06, 0.42]], 120, 0.5, 31));

/** Đồng hồ gió dùng chung: cảnh nào có cây cỏ thì gọi. */
const useWind = () => useFrame(({ clock }) => { time.value = clock.elapsedTime; });
const O = new THREE.Object3D(), C = new THREE.Color();
export interface TreeAt { x: number; z: number; y?: number; s: number; /** 0 tròn · 1 cao · 2 xòe · 3 thông */ k?: number; /** nhuộm màu tán: hoa anh đào, cây lá vàng */ c?: string }
/** Một lệnh vẽ cho mọi vật giống nhau. */
export function Many({ geo, m, at, cast = true }: { geo: THREE.BufferGeometry; m: THREE.Material; at: { p: V3; s: number | V3; r?: number; c?: string }[]; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current; if (!im) return;
    at.forEach((a, i) => { O.position.set(...a.p); O.rotation.set(0, a.r ?? 0, 0); if (typeof a.s === "number") O.scale.setScalar(a.s); else O.scale.set(...a.s); O.updateMatrix(); im.setMatrixAt(i, O.matrix); im.setColorAt(i, C.set(a.c ?? "#ffffff")); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere();
  }, [at]);
  return at.length ? <instancedMesh key={at.length} ref={ref} args={[geo, m, at.length]} castShadow={cast} receiveShadow /> : null;
}
const tint = (i: number) => { const v = 0.86 + ((i * 37) % 23) / 82, w = ((i * 53) % 17) / 100; return `#${C.setRGB(Math.min(1, v + w * 0.9), Math.min(1, v + 0.06), Math.max(0, v - w * 0.7), THREE.SRGBColorSpace).getHexString()}`; };
/** Rừng cây: mỗi loại một lệnh vẽ thân, một lệnh vẽ tán. */
export function Trees({ at, cast = true, sway = 0.035 }: { at: TreeAt[]; cast?: boolean; sway?: number }) {
  useWind();
  const sets = useMemo(() => {
    const m = new Map<string, { k: number; c: string; at: { p: V3; s: number; r: number; c: string }[] }>();
    at.forEach((t, i) => { const k = t.k ?? i % 3, c = t.c ?? KINDS()[k]!.color, key = `${k}${c}`; if (!m.has(key)) m.set(key, { k, c, at: [] }); m.get(key)!.at.push({ p: [t.x, t.y ?? 0, t.z], s: t.s, r: i * 2.4, c: tint(i) }); });
    return [...m.values()];
  }, [at]);
  return <group dispose={null}>{sets.map((s) => <group key={`${s.k}${s.c}`}><Many geo={KINDS()[s.k]!.trunk} m={mat("#a8704a", 0, 1, "bark")} at={s.at} cast={cast} /><Many geo={KINDS()[s.k]!.crown} m={cardMat("leaf", s.c, sway)} at={s.at} cast={cast} /></group>)}</group>;
}
/** Xương rồng cột có hai nhánh, cao khoảng 3 khi `s` = 1. */
const CACTUS = once(() => mergeGeometries([limb([[0, -0.1, 0, 0.3], [0, 0.6, 0, 0.32], [0, 2.1, 0, 0.31], [0, 2.75, 0, 0.24], [0, 3, 0, 0.12], [0, 3.06, 0, 0.01]], 12), limb([[0.2, 1.1, 0, 0.17], [0.62, 1.15, 0, 0.18], [0.82, 1.4, 0, 0.18], [0.84, 2, 0, 0.17], [0.84, 2.22, 0, 0.09], [0.84, 2.26, 0, 0.01]], 10), limb([[-0.2, 1.5, 0, 0.15], [-0.56, 1.52, 0, 0.16], [-0.74, 1.75, 0, 0.16], [-0.76, 2.4, 0, 0.14], [-0.76, 2.6, 0, 0.07], [-0.76, 2.63, 0, 0.01]], 10)])!);
export function Cacti({ at }: { at: TreeAt[] }) { const items = useMemo(() => at.map((a, i) => ({ p: [a.x, a.y ?? 0, a.z] as V3, s: a.s, r: i * 1.7, c: tint(i) })), [at]); return <group dispose={null}><Many geo={CACTUS()} m={mat("#72c862", 0, 1, "petal")} at={items} /></group>; }
/** Bụi cây thấp, hàng rào cây. */
export function Bushes({ at, c = "#6cc85a" }: { at: { p: V3; s: number | V3 }[]; c?: string }) {
  useWind(); const items = useMemo(() => at.map((a, i) => ({ ...a, r: i * 1.9, c: tint(i) })), [at]);
  return <group dispose={null}><Many geo={BUSH()} m={cardMat("leaf", c, 0.02)} at={items} /></group>;
}
const TUFT = once(() => { const b = buf(), o = new THREE.Vector3(0, 0.25, 0), f = new THREE.Vector3(0, -3, 0); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + 0.2; X.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); Y.set(0, 0.25, 0); card(b, o, f, 1); } return build(b); });
/** Bụi cỏ mọc rải rác. Máy yếu thì bỏ. */
export function Tufts({ at, c = "#a6e060" }: { at: { p: V3; s: number | V3 }[]; c?: string }) {
  const q = useTier(); useWind(); const items = useMemo(() => (q ? at.filter((_, i) => q === 2 || i % 2 === 0).map((a, i) => ({ ...a, r: i * 1.3, c: tint(i) })) : []), [at, q]);
  return <group dispose={null}><Many geo={TUFT()} m={cardMat("blade", c, 0.06)} at={items} cast={false} /></group>;
}
/** Cánh hoa (nhuộm màu) và nhụy + cuống (màu sẵn). */
const PETALS = once(() => mergeGeometries(Array.from({ length: 6 }, (_, i) => new THREE.SphereGeometry(0.5, 7, 5).scale(0.17, 0.035, 0.1).translate(0.13, 0, 0).rotateZ(0.3).rotateY((i / 6) * 6.283).translate(0, 0.36, 0)))!);
const paint = (g: THREE.BufferGeometry, c: string) => { const k = new THREE.Color(c), n = g.attributes.position!.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
const STEM = once(() => mergeGeometries([paint(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 0.6, 1).translate(0, 0.385, 0), "#e2a520"), paint(new THREE.CylinderGeometry(0.012, 0.016, 0.37, 5).translate(0, 0.18, 0), "#5cbc4a"), paint(new THREE.SphereGeometry(0.5, 6, 4).scale(0.24, 0.02, 0.08).rotateZ(0.5).translate(0.1, 0.12, 0), "#6cc64e")])!);
const stemMat = once(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
const FLOWERS = ["#ffffff", "#ffd93b", "#ff7fb0", "#b07cff", "#ff8f52"];
export function Flowers({ at }: { at: V3[] }) {
  const items = useMemo(() => at.map((p, i) => ({ p, s: 0.56 + ((i * 7) % 5) * 0.09, r: i * 2.1, c: FLOWERS[(i * 3 + (i >> 2)) % 5]! })), [at]), stems = useMemo(() => items.map((a) => ({ ...a, c: "#ffffff" })), [items]);
  return <group dispose={null}><Many geo={PETALS()} m={mat("#ffffff", 0, 1, "matte")} at={items} cast={false} /><Many geo={STEM()} m={stemMat()} at={stems} cast={false} /></group>;
}
/** Tảng đá tròn cạnh, lồi lõm; đường kính khoảng 2, tâm ở giữa. */
const boulder = (seed: number) => { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position!; for (let i = 0; i < p.count; i++) { Q.fromBufferAttribute(p, i).normalize(); const n = 0.86 + 0.16 * Math.sin(Q.x * 2.3 + seed) * Math.cos(Q.z * 2.9 - seed) + 0.1 * Math.abs(Math.sin(Q.y * 3.7 + Q.x * 2.2 + seed * 2)) + 0.045 * Math.sin(Q.x * 8 + Q.y * 7 + seed) * Math.sin(Q.z * 9 - seed); p.setXYZ(i, Q.x * n, Q.y * n * 0.82, Q.z * n); } g.computeVertexNormals(); return g; };
export const BOULDER = once(() => boulder(3));
export function Boulders({ at, c = "#cbbfd0" }: { at: { p: V3; s: number | V3 }[]; c?: string }) { const items = useMemo(() => at.map((a, i) => ({ ...a, r: i * 1.7 })), [at]); return <group dispose={null}><Many geo={BOULDER()} m={mat(c, 0, 1, "asphalt")} at={items} /></group>; }

/* ---------- mây ---------- */
/** Mây bông vẽ bằng nhiều chùm sáng mờ chồng nhau: đáy xám xanh, đỉnh trắng. */
const cloudTex = once(() => [2, 9, 17].map((seed) => canvas(512, 256, (g) => {
  const R = seeded(seed), puffs = Array.from({ length: 46 }, () => { const u = R() * 2 - 1, x = 256 + u * 178, lift = (1 - u * u) * 74, r = 20 + R() * 34 * (1.15 - Math.abs(u)); return { x, y: 168 - R() * lift, r }; }).sort((a, b) => b.y - a.y);
  const puff = (x: number, y: number, r: number, c: string, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.55, `rgba(${c},${a * 0.55})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const p of puffs) puff(p.x, p.y + 10, p.r * 1.25, "196,206,222", 0.5);
  for (const p of puffs) puff(p.x, p.y, p.r, "232,237,244", 0.6);
  for (const p of puffs) puff(p.x - 5, p.y - p.r * 0.34, p.r * 0.72, "255,255,255", 0.75);
})));
/** Đám mây mềm trôi chậm quanh cảnh. */
export function Clouds({ n = 10, r = 58, y = 17, night = false, c, size = 1, spread = 9 }: { n?: number; r?: number; y?: number; night?: boolean; c?: string; size?: number; spread?: number }) {
  const ref = useRef<THREE.Group>(null), color = c ?? (night ? "#5a659c" : "#ffffff");
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += Math.min(dt, 0.1) * 0.006; });
  return <group ref={ref} dispose={null}>{Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + (i % 3) * 0.2, d = r + ((i * 7) % 12), s = (1 + ((i * 5) % 4) * 0.28) * size * (r / 46); return <sprite key={i} position={[Math.sin(a) * d, y + ((i * 11) % spread) - spread / 3, Math.cos(a) * d]} scale={[17 * s, 8.5 * s, 1]} renderOrder={-5}><spriteMaterial map={cloudTex()[i % 3]} color={color} transparent opacity={night ? 0.7 : 0.94} depthWrite={false} fog={false} toneMapped={false} /></sprite>; })}</group>;
}
const SHEET = new THREE.PlaneGeometry(1, 0.5);
/** Biển mây trôi về phía máy quay (máy quay nhìn về -z). Vẽ từ xa tới gần để các lớp mây chồng đúng. `speed` = mét mỗi giây. */
export function CloudSea({ n = 110, y = -11, c, speed, w = 130, from = -135, len = 150 }: { n?: number; y?: number; c: string; speed: number; w?: number; from?: number; len?: number }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]), mats = useMemo(() => cloudTex().map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.92, toneMapped: false })), []), want = useMemo(() => new THREE.Color(c), [c]);
  useLayoutEffect(() => { mats.forEach((m) => m.color.set(c)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(({ clock }, dt) => {
    const d = (clock.elapsedTime * speed) % len, per = Math.ceil(n / 3);
    refs.current.forEach((im, k) => {
      if (!im) return; mats[k]!.color.lerp(want, Math.min(1, dt)); const first = Math.ceil(((len - d) / len) * per);
      for (let j = 0; j < per; j++) { const i = (first + j) % per, q = i * 3 + k, s = 15 + ((q * 7) % 6) * 4; O.position.set(((q * 37.7) % w) - w / 2, y - ((q * 3) % 5) * 0.8, from + (((i + k / 3) / per) * len + d) % len); O.rotation.set(-0.35, 0, 0); O.scale.set(s, s, 1); O.updateMatrix(); im.setMatrixAt(j, O.matrix); }
      im.instanceMatrix.needsUpdate = true;
    });
  });
  return <>{mats.map((m, k) => <instancedMesh key={k} ref={(x) => { refs.current[k] = x; }} args={[SHEET, m, Math.ceil(n / 3)]} frustumCulled={false} renderOrder={-4 + k} raycast={() => null} />)}</>;
}
/** Phiến lá to, dài 1 theo z từ cuống ở gốc: nhọn đầu, gập nhẹ theo gân giữa, ngọn rủ xuống. Có cả hai mặt. */
export const BLADE = once(() => {
  const p: number[] = [], idx: number[] = [], rows = 12, C5 = [-1, -0.5, 0, 0.5, 1];
  for (let i = 0; i <= rows; i++) { const t = i / rows, w = Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.31, y = 0.17 * Math.sin(t * 2.3) - 0.3 * t * t; for (const s of C5) p.push(s * w, y + Math.abs(s) * w * 0.36 + Math.sin(t * 19) * 0.006 * Math.abs(s), t); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 5; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const up = new THREE.BufferGeometry(); up.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); up.setIndex(idx); up.computeVertexNormals();
  const down = up.clone(); down.setIndex([...idx].reverse()); down.computeVertexNormals(); return mergeGeometries([up, down])!;
});
/** Gân giữa của phiến lá trên. */
export const RIB = once(() => limb(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0, 0.17 * Math.sin(t * 2.3) - 0.3 * t * t + 0.004, t, 0.014 * (1.15 - t)] as const; }), 6));
/** Một đám mây ở chỗ cố định (biển mây dưới chân, mây quanh cây đậu). */
export const Cloud = ({ s, k = 0, c = "#ffffff", opacity = 0.9, position }: { s: number; k?: number; c?: string; opacity?: number; position?: V3 }) => <sprite position={position} scale={[s, s * 0.5, 1]} dispose={null}><spriteMaterial map={cloudTex()[k % 3]} color={c} transparent opacity={opacity} depthWrite={false} toneMapped={false} /></sprite>;

/* ---------- nước ---------- */
const waters = new Map<string, THREE.MeshStandardMaterial>();
/** Mặt nước gợn sóng, soi màu trời ở góc xiên. `f` = độ dày sóng, `k` = độ cao sóng. */
export function water(color = "#35bcd9", sky = "#bfe3f5", f = 1.4, k = 0.2): THREE.MeshStandardMaterial {
  const key = `${color}${sky}${f}${k}`; let m = waters.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.02, transparent: true, opacity: 0.94 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uSky: { value: new THREE.Color(sky) }, uF: { value: f }, uK: { value: k } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vW; uniform float uTime, uF, uK; uniform vec3 uSky;
      float wh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ return wn(p + uTime * vec2(.35,.22)) * .6 + wn(p * 2.3 - uTime * vec2(.4,-.3)) * .3 + wn(p * 5.1 + uTime * vec2(-.5,.6)) * .12; }`)
      .replace("#include <normal_fragment_maps>", "{ vec2 p = vW.xz * uF; float e = .08, h = wave(p), far = 1. - smoothstep(20., 80., vViewPosition.z) * .7; vec3 w = normalize(vec3((h - wave(p + vec2(e,0.))) / e * uK * far, 1., (h - wave(p + vec2(0.,e))) / e * uK * far)); normal = normalize((viewMatrix * vec4(w, 0.)).xyz); }")
      .replace("#include <opaque_fragment>", "{ float fr = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.); outgoingLight = mix(outgoingLight, uSky, clamp(.06 + .8 * fr, 0., .8)); }\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "water";
  waters.set(key, m); return m;
}
const DISC = new THREE.CircleGeometry(0.5, 64).rotateX(-Math.PI / 2);
export const Pool = ({ s, c, sky, f, k, position }: { s: number | V3; c?: string; sky?: string; f?: number; k?: number; position?: V3 }) => { useWind(); return <mesh geometry={DISC} material={water(c, sky, f, k)} scale={s} position={position} receiveShadow dispose={null} />; };
/** Tia nước đài phun: giọt bay theo đường cong rồi rơi xuống. */
export function Jets({ n = 240, up = 5.4, out = 1.15, y = 2.3 }: { n?: number; up?: number; out?: number; y?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), geo = useMemo(() => new THREE.SphereGeometry(0.5, 6, 5), []), m = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e9f7ff", roughness: 0.1, transparent: true, opacity: 0.72, emissive: "#cfeaf7", emissiveIntensity: 0.25, depthWrite: false }), []);
  useEffect(() => () => { geo.dispose(); m.dispose(); }, [geo, m]);
  useFrame(({ clock }) => {
    const im = ref.current, R = seeded(9); if (!im) return; const G = 9.8, life = (up + Math.sqrt(up * up + 2 * G * (y - 0.6))) / G;
    for (let i = 0; i < n; i++) { const t = (clock.elapsedTime * 0.9 + R() * life) % life, a = ((i % 9) / 9) * 6.283 + R() * 0.16, o = out * (0.82 + R() * 0.2), vy = up - G * t; O.position.set(Math.cos(a) * o * t, y + up * t - 0.5 * G * t * t, Math.sin(a) * o * t); O.rotation.set(Math.sin(a) * o / 6, 0, -Math.cos(a) * o / 6); O.scale.set(0.034, 0.045 + Math.abs(vy) * 0.022, 0.034); O.updateMatrix(); im.setMatrixAt(i, O.matrix); }
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, m, n]} frustumCulled={false} raycast={() => null} />;
}

/* ---------- lửa ---------- */
/** Lửa: các lưỡi lửa mềm bốc lên, nhỏ dần, từ vàng sang đỏ. */
export function Flame({ s = 1, n = 16 }: { s?: number; n?: number }) {
  const refs = useRef<(THREE.Sprite | null)[]>([]), hot = useMemo(() => new THREE.Color("#ffc65a"), []), cool = useMemo(() => new THREE.Color("#e8380c"), []);
  const map = useMemo(() => canvas(64, 128, (g) => { const r = g.createRadialGradient(32, 88, 2, 32, 74, 50); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.7)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(44, 44, 62, 66, 58, 96); g.bezierCurveTo(54, 128, 10, 128, 6, 96); g.bezierCurveTo(2, 66, 20, 44, 32, 4); g.fill(); }), []);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(({ clock }) => refs.current.forEach((o, i) => { if (!o) return; const k = (clock.elapsedTime * (0.9 + (i % 5) * 0.13) + i * 0.618) % 1, a = i * 2.4, q = (1 - k) * 0.34; o.position.set(Math.cos(a) * q + Math.sin(clock.elapsedTime * 5 + i) * 0.06 * k, 0.25 + k * 1.25, Math.sin(a) * q); const w = 0.62 * (1 - k * 0.72); o.scale.set(w, w * (1.5 + k * 0.7), 1); o.material.opacity = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.4; o.material.color.copy(hot).lerp(cool, Math.min(1, k * 1.35)); }));
  return <group scale={s}>{Array.from({ length: n }, (_, i) => <sprite key={i} ref={(o) => { refs.current[i] = o; }}><spriteMaterial map={map} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} /></sprite>)}<Glow c="#ff9a3c" s={4.2} opacity={0.42} position={[0, 0.7, 0]} /></group>;
}

/* ---------- đất, đồi, núi ---------- */
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const fbm = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, z * 4.3 + 9) * 0.15;
export interface Lake { x: number; z: number; r: number }
/** Độ cao mặt đất ở một điểm: phẳng trong bán kính `flat`, ra ngoài thành đồi thoai thoải, lõm xuống ở hồ. */
export function landY(x: number, z: number, flat: number, amp: number, lake?: Lake): number {
  const r = Math.hypot(x, z), y = smooth(flat, flat + 46, r) * amp * (0.15 + fbm(x * 0.024 + 40, z * 0.024 + 17) * 1.15) - 0.02;
  if (!lake) return y;
  const d = Math.hypot(x - lake.x, z - lake.z); return y + (-2.1 - y) * (1 - smooth(lake.r * 0.82, lake.r * 1.55, d)) * smooth(flat - 3, flat + 2, r);
}
/** Mặt đất trải tới chân trời. */
export function Land({ flat = 30, amp = 9, r = 132, c = "#7ccb70", lake, y = 0 }: { flat?: number; amp?: number; r?: number; c?: string; lake?: Lake; y?: number }) {
  const geo = useMemo(() => {
    const A = 112, rows = 40, p: number[] = [0, -0.02, 0], idx: number[] = [];
    for (let i = 1; i <= rows; i++) { const d = i === 1 ? flat * 0.96 : flat * 0.96 + (r - flat * 0.96) * Math.pow((i - 1) / (rows - 1), 1.5); for (let k = 0; k < A; k++) { const a = (k / A) * 6.28318, x = Math.sin(a) * d, z = Math.cos(a) * d; p.push(x, landY(x, z, flat, amp, lake), z); } }
    for (let k = 0; k < A; k++) idx.push(0, 1 + k, 1 + ((k + 1) % A));
    for (let i = 1; i < rows; i++) for (let k = 0; k < A; k++) { const a = 1 + (i - 1) * A + k, b = 1 + (i - 1) * A + ((k + 1) % A); idx.push(a, a + A, b, b, a + A, b + A); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }, [flat, amp, r, lake]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mat(c, 0, 1, "grass")} position={[0, y, 0]} receiveShadow dispose={null} />;
}
/** Hai dãy núi xa mờ trong hơi nước; màu theo chân trời `c`. */
export function Mountains({ c, r = 150, h = 26, y = -2 }: { c: string; r?: number; h?: number; y?: number }) {
  const geo = useMemo(() => [0, 1].map((k) => {
    const A = 180, p: number[] = [], col: number[] = [], idx: number[] = [], d = r * (1 - k * 0.12);
    for (let i = 0; i <= A; i++) { const a = (i / A) * 6.28318, w = i === A ? 0 : a, top = h * (k ? 0.52 : 1) * (0.25 + 0.95 * fbm(Math.cos(w) * 3.1 + k * 9 + 20, Math.sin(w) * 3.1 + 20) + 0.16 * noise(Math.cos(w) * 17 + 40, Math.sin(w) * 17 + 40)); p.push(Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, top, Math.cos(a) * d); const m = k ? [0.66, 0.76, 0.79] : [0.8, 0.86, 0.91]; col.push(0.96, 0.98, 0.99, ...m); if (i < A) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }), [r, h]);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, toneMapped: false }), []), want = useMemo(() => new THREE.Color(c), [c]);
  useLayoutEffect(() => { m.color.set(c); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => { m.color.lerp(want, Math.min(1, dt * 0.8)); });
  useEffect(() => () => { geo.forEach((g) => g.dispose()); m.dispose(); }, [geo, m]);
  return <group position={[0, y, 0]}>{geo.map((g, i) => <mesh key={i} geometry={g} material={m} renderOrder={-8 + i} raycast={() => null} />)}</group>;
}
/** Rải `n` điểm đều trong vành khăn (góc vàng), bỏ chỗ `skip`. */
export const ring = (n: number, r0: number, r1: number, seed = 1, skip?: (x: number, z: number) => boolean): { x: number; z: number; i: number }[] => { const R = seeded(seed), out: { x: number; z: number; i: number }[] = []; for (let i = 0; i < n; i++) { const a = i * 2.399963 + seed, r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * ((i + R() * 0.8) / n)), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!skip?.(x, z)) out.push({ x, z, i }); } return out; };
