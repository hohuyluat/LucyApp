"use client";
import * as THREE from "three";

/** Lông thú cưng và bộ phận mắt (rồng, thú cưng): khối nắn bằng hàm, vân vẽ bằng canvas, lông tơ bằng nhiều lớp vỏ mỏng. Không tải model. */
type V3 = [number, number, number];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Mặt cầu đơn vị nắn lại theo `f`; u = 0.25 là phía trước (+z), v = 1 là đỉnh. */
function shape(f: (x: number, y: number, z: number) => V3, w = 56, h = 40): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals();
  // nối liền pháp tuyến ở đường may u = 0/1 để không lộ vệt
  const n = g.attributes.normal!, a = new THREE.Vector3();
  for (let r = 0; r <= h; r++) { const i = r * (w + 1), j = i + w; a.set(n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z); }
  return g;
}
const eggs = new Map<string, THREE.BufferGeometry>();
/** Khối bầu dục đúng kích thước (bán trục). */
export const oval = (rx: number, ry: number, rz: number) => { const k = `${rx}|${ry}|${rz}`; let g = eggs.get(k); if (!g) { g = shape((x, y, z) => [x * rx, y * ry, z * rz], 40, 28); eggs.set(k, g); } return g; };

/** Chỏm mắt: phần cầu hướng ra +z, UV phẳng để dán con ngươi. */
const cap = (arc: number) => { const g = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, arc).rotateX(Math.PI / 2), p = g.attributes.position!, uv = g.attributes.uv!, r = Math.sin(arc); for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / r / 2, 0.5 + p.getY(i) / r / 2); return g; };
export const IRIS = cap(1.02), PUPIL = cap(0.5);
/** Mí mắt: nửa vỏ cầu, đỉnh ở +y. */
export const LID = new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2);
/** Mí dưới: mép cong vồng ở giữa, đẩy lên thì mắt thành hình trăng khuyết lúc cười. */
export const LOWLID = (() => { const g = new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position!, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const th = Math.acos(Math.min(1, Math.max(-1, v.y))) * (1 + 0.36 * Math.max(0, 1 - (v.x / 0.92) ** 2)), ph = Math.atan2(v.z, v.x); p.setXYZ(i, Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); } g.computeVertexNormals(); return g; })();

/* ---------- Màu lông ---------- */
const hex = (c: string): readonly number[] => { if (c[0] !== "#") return c.match(/\d+/g)!.map(Number); const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const blend = (a: string, b: string, k: number, light = 1) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.max(0, Math.min(255, Math.round(mix(v, q[i]!, k) * light)))).join()})`; };

function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; }
const toTex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

const blendCss = (c: string, k: number) => `rgb(${hex(c).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join()})`;

const maps = new Map<string, THREE.Texture>();
const once = (k: string, make: () => HTMLCanvasElement) => { let t = maps.get(k); if (!t) { t = toTex(make()); maps.set(k, t); } return t; };
/** Tròng mắt hổ phách: vân tia, viền sẫm. */
export const irisMap = (a = "#ffb21f", b = "#ffe07a", ring = "#5b2f06") => once(`i${a}${b}`, () => {
  const [c, g] = canvas(256, 256); g.fillStyle = ring; g.fillRect(0, 0, 256, 256);
  const r = g.createRadialGradient(128, 128, 30, 128, 128, 126); r.addColorStop(0, b); r.addColorStop(0.45, a); r.addColorStop(0.82, blendCss(a, 0.72)); r.addColorStop(0.93, ring); r.addColorStop(1, "#1c0f04"); g.fillStyle = r; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
  for (let i = 0; i < 190; i++) { const q = (i / 190) * 6.283 + rnd(i) * 0.03, e = 88 + rnd(i + 9) * 26; g.strokeStyle = i % 2 ? "rgba(255,240,180,.22)" : "rgba(110,50,0,.2)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(128 + Math.cos(q) * 40, 128 + Math.sin(q) * 40); g.lineTo(128 + Math.cos(q) * e, 128 + Math.sin(q) * e); g.stroke(); }
  return c;
});

/* ---------- Lông tơ: nhiều lớp vỏ mỏng ---------- */
const HASH = "float fh(vec3 p){ p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }";
const furs = new Map<string, { base: THREE.MeshStandardMaterial; shell: THREE.MeshLambertMaterial }>();
/** `len` = độ dài lông (mét), `dens` = số sợi mỗi mét. Lớp nền + lớp vỏ dùng chung màu/ảnh. Các lớp rải theo tỉ lệ vàng nên vẽ bao nhiêu lớp đầu cũng đều. */
export function furMat(key: string, o: { map?: THREE.Texture; color?: string; len: number; dens: number; layers: number; droop?: number }) {
  const k = `${key}|${o.color ?? ""}|${o.len}|${o.dens}|${o.layers}`; let f = furs.get(k);
  if (f) return f;
  const base = new THREE.MeshStandardMaterial({ map: o.map ?? null, color: o.color ?? "#ffffff", roughness: 0.92, envMapIntensity: 0.5, bumpMap: o.map ?? null, bumpScale: 1.6 });
  if (o.layers) base.color.multiplyScalar(0.82);
  // lớp vỏ vẽ chồng nhiều lần nên dùng vật liệu rẻ nhất vẫn nhận bóng đổ
  const shell = new THREE.MeshLambertMaterial({ map: o.map ?? null, color: o.color ?? "#ffffff" });
  const u = { uLen: { value: o.len }, uDens: { value: o.dens }, uDroop: { value: o.droop ?? 0.9 } };
  shell.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uLen, uDroop; varying float vFs; varying vec3 vFp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFs = float(gl_InstanceID) < .5 ? 1. : .06 + .94 * fract(float(gl_InstanceID) * .6180339); vFp = position; transformed += normalize(normal + vec3(0., -uDroop * vFs, -.12 * vFs)) * uLen * vFs;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uDens; varying float vFs; varying vec3 vFp;\n${HASH}`).replace("#include <map_fragment>", `#include <map_fragment>
{ vec3 q = vFp * uDens, c = floor(q); float h = .25 + .75 * fh(c); if (h < vFs || length(fract(q) - .5) > mix(.82, .16, vFs / h)) discard; diffuseColor.rgb *= mix(.62, 1.2, vFs) * (.86 + .3 * fh(c + 7.)); }`);
  };
  shell.customProgramCacheKey = () => "fur";
  f = { base, shell }; furs.set(k, f); return f;
}

/** Bộ lông thú một màu: lưng sẫm hơn, má và mõm sáng, sợi lông li ti. */
export const peltMap = (c: string, light: string, mask = 0) => once(`p${c}${light}${mask}`, () => {
  const W = 512, H = 256, [cv, g] = canvas(W, H), r = g.createLinearGradient(0, 0, 0, H);
  r.addColorStop(0, blendCss(c, 0.86)); r.addColorStop(0.45, c); r.addColorStop(1, blend(c, light, 0.45)); g.fillStyle = r; g.fillRect(0, 0, W, H);
  if (mask) { const q = g.createRadialGradient(W * 0.25, H * 0.68, 6, W * 0.25, H * 0.68, 78 * mask); q.addColorStop(0, light); q.addColorStop(0.62, light); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  for (let i = 0; i < 2600; i++) { const x = rnd(i) * W, y = rnd(i + 5000) * H; g.globalAlpha = 0.1 + rnd(i + 9000) * 0.12; g.strokeStyle = i % 2 ? "#ffffff" : "#2a1a10"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd(i + 70) - 0.5) * 4, y + 9); g.stroke(); }
  g.globalAlpha = 1; return cv;
});
