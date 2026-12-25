"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { V3 } from "./acting";
import { headAt, type HairStyle } from "./figure";
import { natural } from "./look";

/** Tóc nặn bằng hàm: một vỏ ôm đầu chia lọn + các lọn rời (mái, tóc mai, đuôi), gộp thành một hình có màu theo đỉnh nên cả mái tóc chỉ vài lệnh vẽ. */
const D = Math.PI / 180, smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Điểm quanh đầu: góc `a` (độ, 0 = trước mặt, + = phía +x), cao `v` (1 đỉnh, 0 ngang tai; âm thì buông thẳng), phồng `g`. */
const at = (a: number, v: number, g = 0): V3 => { const u = Math.max(0, Math.min(1, v)), r = Math.sqrt(1 - u * u), p = headAt(Math.sin(a * D) * r, u, Math.cos(a * D) * r, g); return v < 0 ? [p[0], v * 0.42, p[2]] : p; };
type P3 = [a: number, v: number, g: number];
/** Tóc nằm trong mũ chỉ phồng tới đây; mũ ở Wear, Clothes phải phồng hơn (từ 0,13). */
const UNDER = 0.05;
class Clay {
  p: number[] = []; c: number[] = []; i: number[] = []; base: THREE.Color; lite: THREE.Color;
  constructor(color: string, public hat = false) { this.base = natural(color); this.lite = this.base.clone().lerp(new THREE.Color("#ffe9d2"), 0.42); }
  /** k < 1 sẫm, k > 1 sáng dần về màu ánh tóc */
  tone(k: number) { return k <= 1 ? this.base.clone().multiplyScalar(k) : this.base.clone().lerp(this.lite, Math.min(1, k - 1)); }
  sheet(nu: number, nv: number, f: (i: number, j: number) => V3, col: (i: number, j: number) => THREE.Color) {
    const o = this.p.length / 3;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { this.p.push(...f(i, j)); const k = col(i, j); this.c.push(k.r, k.g, k.b); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv - 1; j++) { const a = o + i * nv + j, b = o + ((i + 1) % nu) * nv + j; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  /** Vỏ tóc: `hem` = mép tóc theo góc, `n` lọn, `tip` = đầu lọn thò xuống, `crown`/`side` = độ phồng. */
  shell({ hem, n = 18, tip = 0.1, crown = 0.12, side = 0.15, tuck = 0.12, groove = 0.05 }: { hem: (a: number) => number; n?: number; tip?: number; crown?: number; side?: number; tuck?: number; groove?: number }) {
    // đội mũ: tóc trong mũ ép sát đầu (UNDER), ra khỏi mũ mới phồng dần (`puff`)
    const K = 6, M = 18, C: V3 = [0.04, 0.95, -0.3], hat = this.hat, puff = hat ? 0.03 : 0; if (hat) { crown = UNDER; side = 0.11; groove *= 0.5; }
    this.sheet(n * K, M + 5, (i, j) => {
      const u = -Math.cos((Math.PI * (i % K)) / K), a = ((Math.floor(i / K) + 0.5 + u / 2) / n) * 360 - 180, ridge = Math.sqrt(1 - u * u), s = Math.min(1, j / M), e = hem(a) - tip * (1 - Math.abs(u) ** 1.5), v0 = Math.max(0, e), r0 = Math.sqrt(1 - v0 * v0), arc = Math.acos(v0) + 0.2, L = arc + Math.max(0, -e), l = s * L, q = Math.min(1, l / arc);
      const E: V3 = [Math.sin(a * D) * r0, v0, Math.cos(a * D) * r0], d: V3 = [0, 1, 2].map((x) => mix(C[x]!, E[x]!, q)) as V3, len = Math.hypot(...d), y = d[1] / len, g0 = mix(crown, side, smooth(hat ? 0.32 : 0.75, hat ? 0 : 0.1, y)) + groove * smooth(0.1, 0.7, s) * (ridge - 0.55), inn = j > M ? (j - M) / 4 : 0;
      const g = mix(g0, 0.01, smooth(0, 0.7, inn)), p = headAt(d[0] / len, y, d[2] / len, g);
      if (l <= arc) return [p[0], p[1] + inn * 0.02, p[2]];
      const v = -(l - arc) * (1 - inn * 0.9), k = (1 + puff * smooth(0, -0.35, v) * (1 - inn)) * (1 - tuck * smooth(-0.25, -0.85, v) * (1 - inn * 0.4)); return [p[0] * k, v * 0.42, p[2] * k];
    }, (i, j) => { const u = -Math.cos((Math.PI * (i % K)) / K), s = Math.min(1, j / M), w = Math.sin(Math.floor(i / K) * 7.3) * 0.05; return this.tone(j > M ? 0.5 : mix(0.74, 1, Math.sqrt(1 - u * u)) * mix(0.9, 1.06, s) + 0.62 * Math.exp(-(((s - 0.42 - w) / 0.075) ** 2)) + w); });
  }
  /** Một lọn dày, hai đầu thon, chạy theo các điểm; `out` = hướng mặt ngoài (mặc định: ra xa tâm đầu). */
  strand(pts: V3[], w: number, h: number, k = 1, out?: V3) {
    const S = 13, R = 9, cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), F = Array.from({ length: S + 1 }, (_, j) => { const t = j / S, P = cv.getPoint(t), T = cv.getTangent(t), N = out ? new THREE.Vector3(...out) : new THREE.Vector3(P.x, P.y * 0.6, P.z); N.addScaledVector(T, -N.dot(T)).normalize(); return { P, N, B: new THREE.Vector3().crossVectors(T, N), f: Math.max(0.02, t < 0.42 ? 0.5 + 0.5 * smooth(0, 0.42, t) : Math.pow(Math.max(0, 1 - ((t - 0.42) / 0.58) ** 2.1), 0.8)) }; });
    this.sheet(R, S + 1, (i, j) => { const q = (i / R) * Math.PI * 2, { P, N, B, f } = F[j]!, x = Math.cos(q) * w * f, y = Math.sin(q) * h * f * (Math.sin(q) > 0 ? 1 : 0.5); return [P.x + B.x * x + N.x * y, P.y + B.y * x + N.y * y, P.z + B.z * x + N.z * y]; }, (i, j) => { const q = Math.sin((i / R) * Math.PI * 2), t = j / S; return this.tone((q < 0 ? 0.68 : mix(0.84, 1, q)) * k * mix(0.92, 1.1, t) + (q > 0 ? 0.55 * Math.exp(-(((t - 0.36) / 0.1) ** 2)) : 0)); });
  }
  lock(pts: P3[], w: number, h: number, k = 1) { const H = this.hat; this.strand(pts.map(([a, v, g]) => at(a, v, H ? Math.min(g, v > 0.1 ? UNDER : 0.1) : g)), w, H ? h * 0.7 : h, k); }
  /** Mái: `n` lọn từ góc a0 tới a1, hất sang bên `sweep` độ, đầu lọn dừng ở `tip` (trên mắt). */
  fringe(n: number, a0: number, a1: number, sweep: number, tip = 0.3, g = 0.13, w = 0.085) { for (let i = 0; i < n; i++) { const a = mix(a0, a1, n < 2 ? 0.5 : i / (n - 1)), e = tip + Math.sin(i * 2.4) * 0.03 - 0.06 * Math.abs(a / 50); this.lock([[a * 0.55 - sweep * 0.7, 0.86, g - 0.03], [a * 0.85 - sweep * 0.4, 0.66, g + 0.02], [a, 0.45, g + 0.01], [a + sweep, e, 0.05]], w, 0.036, 1 + Math.sin(i * 3.1) * 0.05); } }
  /** Tóc mai hai bên má. */
  cheeks(a: number, tip: number, w = 0.05, g = 0.12) { for (const d of [-1, 1]) this.lock([[d * (a - 6), 0.62, g], [d * a, 0.28, g + 0.02], [d * (a + 3), -0.18, g], [d * (a - 5), tip, 0.02]], w, 0.032); }
  /** Bó tóc (đuôi, bím) quanh một đường cong. */
  tail(pts: V3[], r: number, n = 6) { const m = pts.length - 1; for (let i = 0; i < n; i++) { const q = (i / n) * 6.283, o: V3 = [Math.cos(q), 0, Math.sin(q)]; this.strand(pts.map((p, k) => { const b = r * 0.55 * (0.35 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + (k / m) * 0.8))); return [p[0] + o[0] * b, p[1] + (k === m ? Math.sin(i * 2.7) * 0.03 : 0), p[2] + o[2] * b]; }), r * 0.72, r * 0.5, 1, o); } }
  ball(c: string, s: V3, p: V3, rz = 0) { const col = natural(c), W = 12, H = 9; this.sheet(W, H, (i, j) => { const a = (i / W) * 6.283, b = (j / (H - 1)) * Math.PI, x = Math.sin(a) * Math.sin(b) * s[0], y = Math.cos(b) * s[1]; return [p[0] + x * Math.cos(rz) - y * Math.sin(rz), p[1] + x * Math.sin(rz) + y * Math.cos(rz), p[2] + Math.cos(a) * Math.sin(b) * s[2]]; }, () => col); }
  bow(c: string, p: V3, s = 1) { for (const d of [-1, 1]) { this.ball(c, [0.07 * s, 0.045 * s, 0.028 * s], [p[0] + d * 0.065 * s, p[1] + 0.012 * s, p[2]], d * 0.35); this.ball(c, [0.022 * s, 0.055 * s, 0.014 * s], [p[0] + d * 0.032 * s, p[1] - 0.06 * s, p[2]], d * 0.4); } this.ball(c, [0.026 * s, 0.028 * s, 0.03 * s], [p[0], p[1], p[2] + 0.01]); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
interface Tail { at: V3; geo: THREE.BufferGeometry; sway: number }
interface Made { main: THREE.BufferGeometry; tails: Tail[] }
/** Mép tóc: trước mặt cao (dưới lớp mái), hai bên và gáy theo số cho sẵn. */
const line = (front: number, side: number, back: number, edge = 54) => (a: number) => { const q = Math.abs(a); return mix(front, mix(side, back, smooth(80, 150, q)), smooth(edge - 9, edge + 9, q)); };
function make(style: HairStyle, color: string, hat: boolean): Made {
  const c = new Clay(color, hat), tails: Tail[] = [], hang = (p: V3, sway: number, f: (t: Clay) => void) => { const t = new Clay(color); f(t); tails.push({ at: p, geo: t.done(), sway }); };
  if (style === "bob") {
    c.shell({ hem: line(0.4, -0.62, -0.68), n: 17, crown: 0.13, side: 0.2, tuck: 0.2, tip: 0.14 }); c.fringe(5, -40, 34, -9, 0.29, 0.15, 0.092); c.cheeks(60, -0.72, 0.062, 0.17);
    if (!hat) { c.strand([[0.02, 0.48, -0.06], [0.03, 0.58, -0.05], [-0.04, 0.64, 0], [-0.1, 0.61, 0.05]], 0.026, 0.02);
      const p = at(44, 0.36, 0.24); for (let i = 0; i < 5; i++) { const q = i * 1.2566; c.ball("#ffd45e", [0.026, 0.036, 0.018], [p[0] + Math.sin(q) * 0.03, p[1] + Math.cos(q) * 0.03, p[2]], -q); } c.ball("#fff3c4", [0.018, 0.018, 0.02], [p[0], p[1], p[2] + 0.012]); }
  } else if (style === "mama") {
    c.shell({ hem: line(0.52, -0.42, -0.62, 58), n: 16, crown: 0.11, side: 0.14, tuck: 0.3 }); for (const d of [-1, 1]) for (let i = 0; i < 3; i++) c.lock([[8 + d * 6, 0.88, 0.1], [d * (20 + i * 9), 0.7, 0.15], [d * (38 + i * 9), 0.42, 0.15], [d * (56 + i * 6), 0.12 - i * 0.2, 0.08]], 0.08, 0.036, 1 - i * 0.05); c.cheeks(64, -0.6, 0.045);
    hang([0.3, -0.33, -0.12], 0.5, (t) => { t.tail([[0, 0, 0], [0.08, -0.1, 0.1], [0.07, -0.26, 0.22], [0, -0.42, 0.24]], 0.12); t.ball("#f3a9a0", [0.075, 0.05, 0.075], [0.01, -0.02, 0.02]); t.bow("#f3a9a0", [0.05, -0.02, 0.1]); });
  } else if (style === "twinTails") {
    c.shell({ hem: line(0.4, 0.05, -0.55, 60), n: 18, crown: 0.07, side: 0.1, tuck: 0.35 }); c.fringe(5, -38, 38, 0, 0.3, 0.1, 0.088); c.cheeks(60, -0.6, 0.045, 0.09);
    for (const d of [-1, 1]) hang([d * 0.42, 0.22, -0.12], 1, (t) => { t.tail([[0, 0, 0], [d * 0.16, 0.05, -0.02], [d * 0.27, -0.16, 0], [d * 0.24, -0.42, 0.03], [d * 0.34, -0.6, 0.06]], 0.17, 7); t.ball("#fff3e0", [0.06, 0.07, 0.07], [d * 0.03, 0.01, 0]); t.bow("#d9486e", [d * 0.03, 0.05, 0.09], 1.15); });
  } else if (style === "ponytail") {
    c.shell({ hem: line(0.44, -0.05, -0.5, 60), n: 18, crown: 0.06, side: 0.09, tuck: 0.4 }); c.fringe(4, -34, 40, 14, 0.3, 0.09, 0.092); c.cheeks(60, -0.55, 0.042, 0.08);
    hang([0, 0.1, -0.46], 1, (t) => { t.tail([[0, 0, 0], [0, 0.08, -0.16], [0.02, -0.12, -0.27], [0.03, -0.38, -0.25], [0.1, -0.56, -0.3]], 0.17, 7); t.ball("#3a4f94", [0.07, 0.07, 0.06], [0, 0.02, -0.05]); });
  } else if (style === "bun") {
    c.shell({ hem: line(0.42, 0.0, -0.5, 60), n: 20, crown: 0.08, side: 0.09, tuck: 0.4, groove: 0.035 }); c.fringe(4, -36, 34, -12, 0.31, 0.1, 0.088); c.cheeks(60, -0.5, 0.036, 0.08);
    const b: V3 = [0, 0.5, -0.24]; if (!hat) { for (let i = 0; i < 7; i++) { const q = (i / 7) * 6.283; c.strand([[b[0] + Math.cos(q) * 0.13, b[1] - 0.07, b[2] + Math.sin(q) * 0.13], [b[0] + Math.cos(q + 0.5) * 0.17, b[1] + 0.05, b[2] + Math.sin(q + 0.5) * 0.17], [b[0] + Math.cos(q + 1.1) * 0.1, b[1] + 0.17, b[2] + Math.sin(q + 1.1) * 0.1], [b[0], b[1] + 0.19, b[2]]], 0.085, 0.06, 1, [Math.cos(q + 0.5), 0.4, Math.sin(q + 0.5)]); } c.ball("#9fdbe6", [0.15, 0.035, 0.15], [b[0], b[1] - 0.07, b[2]]); }
  } else if (style === "longWavy") {
    c.shell({ hem: line(0.46, -1.15, -1.5, 58), n: 18, crown: 0.12, side: 0.16, tuck: 0.02, tip: 0.2 }); for (const d of [-1, 1]) { for (let i = 0; i < 3; i++) c.lock([[-10 + d * 5, 0.88, 0.1], [d * (18 + i * 10), 0.7, 0.15], [d * (34 + i * 10), 0.44, 0.15], [d * (50 + i * 7), 0.2 - i * 0.16, 0.08]], 0.08, 0.036); c.strand([at(d * 58, 0.5, 0.15), at(d * 62, 0, 0.18), [d * 0.45, -0.3, 0.2], [d * 0.36, -0.52, 0.26], [d * 0.41, -0.72, 0.24]], 0.085, 0.055); }
    const p = at(-46, 0.42, 0.24); for (let i = 0; i < 5; i++) c.ball("#ffb08a", [0.03, 0.034, 0.018], [p[0] + Math.sin(i * 1.2566) * 0.036, p[1] + Math.cos(i * 1.2566) * 0.036, p[2]], -i * 1.2566); c.ball("#ffe07a", [0.02, 0.02, 0.022], [p[0], p[1], p[2] + 0.012]);
  } else if (style === "braids") {
    c.shell({ hem: line(0.42, -0.1, -0.5, 60), n: 18, crown: 0.1, side: 0.12, tuck: 0.35 }); c.fringe(5, -38, 38, 0, 0.31, 0.13, 0.088); c.cheeks(61, -0.45, 0.036, 0.1);
    for (const d of [-1, 1]) hang([d * 0.36, -0.28, 0.02], 0.7, (t) => { const q = (k: number): V3 => [d * (0.05 + 0.02 * Math.sin(k * 3)), -k * 0.42, 0.06 + 0.12 * Math.sin(k * 2.4)]; for (let i = 0; i < 12; i++) { const k = i / 12, p = q(k), s = (i % 2 ? 1 : -1), r = mix(0.075, 0.05, k); t.strand([[p[0] + s * r * 0.7, p[1] + 0.05, p[2]], [p[0] + s * r * 0.5, p[1], p[2] + 0.03], [p[0] - s * r * 0.5, p[1] - 0.07, p[2] + 0.01]], r * 0.75, r * 0.7, 1, [0, 0, 1]); } const e = q(1); t.ball("#e2604f", [0.045, 0.03, 0.045], e); t.bow("#e2604f", [e[0], e[1], e[2] + 0.05], 0.8); t.tail([e, [e[0], e[1] - 0.06, e[2] + 0.01], [e[0] + d * 0.02, e[1] - 0.14, e[2] + 0.02]], 0.05, 4); });
  } else if (style === "curly") {
    c.shell({ hem: line(0.5, -0.1, -0.42, 62), n: 20, crown: 0.08, side: 0.07, tuck: 0.4 });
    for (let i = 0; i < 46; i++) { const v = 0.97 - (i / 46) * 1.15, a = i * 137.5, q = Math.abs(((a + 180) % 360) - 180); if ((q < 58 && v < 0.42) || (hat && v > 0.4)) continue; const p = at(a, v, 0.12), r = 0.088 + 0.018 * Math.sin(i * 3.7), T = new THREE.Vector3(Math.cos(a * D), 0, -Math.sin(a * D)), U = new THREE.Vector3(...p).normalize().cross(T); c.strand([0, 1, 2, 3, 4, 5].map((k): V3 => { const w = k * 1.15 + i, m = r * (1 - k * 0.12); return [p[0] * (1 + k * 0.02) + (T.x * Math.cos(w) + U.x * Math.sin(w)) * m, p[1] * (1 + k * 0.02) + (T.y * Math.cos(w) + U.y * Math.sin(w)) * m, p[2] * (1 + k * 0.02) + (T.z * Math.cos(w) + U.z * Math.sin(w)) * m]; }), 0.05, 0.05); }
  } else if (style === "sidePart") {
    c.shell({ hem: line(0.52, 0.0, -0.42, 62), n: 18, crown: 0.07, side: 0.08, tuck: 0.4, tip: 0.08 }); for (let i = 0; i < 5; i++) c.lock([[34 - i * 3, 0.84, 0.08], [18 - i * 14, 0.7, 0.14], [-2 - i * 14, 0.5, 0.15], [-14 - i * 11, 0.32 + (i === 0 ? 0.08 : 0), 0.06]], 0.082, 0.04, 1 - i * 0.02); c.lock([[36, 0.82, 0.07], [46, 0.6, 0.11], [56, 0.34, 0.07]], 0.07, 0.034); c.cheeks(66, -0.16, 0.034, 0.06);
  } else {
    const pix = style === "pixie"; c.shell({ hem: line(0.5, pix ? -0.12 : 0.02, pix ? -0.5 : -0.36, 62), n: 20, crown: 0.07, side: pix ? 0.1 : 0.06, tuck: 0.4, tip: 0.08, groove: 0.04 }); if (pix) { c.fringe(5, -40, 40, 12, 0.31, 0.12, 0.085); c.cheeks(64, -0.3, 0.036, 0.09); }
    else { for (let r = 0; r < (hat ? 0 : 3); r++) for (let i = 0; i < 6 - r; i++) { const a = mix(-42 + r * 5, 42 - r * 5, i / (5 - r)); c.lock([[a * 0.8, 0.93 - r * 0.02, 0.06], [a * 0.9, 0.78 + r * 0.05, 0.12 + r * 0.02], [a + 6, 0.5 + r * 0.13, 0.11 + r * 0.05]], 0.072, 0.04, 1 + r * 0.04); } c.cheeks(68, -0.1, 0.03, 0.05); }
  }
  return { main: c.done(), tails };
}
const made = new Map<string, Made>();
let sheen: THREE.MeshStandardMaterial | null = null;
/** Tóc, gốc tọa độ = tâm đầu (figure.ts). `hat` = đang đội mũ: phần đỉnh đầu ép sát để mũ không bị tóc xuyên qua. */
export function Hair({ style, color, hat = false }: { style: HairStyle; color: string; hat?: boolean }) {
  const h = useMemo(() => { const k = `${style}|${color}|${hat}`; let m = made.get(k); if (!m) made.set(k, (m = make(style, color, hat))); return m; }, [style, color, hat]), refs = useRef<(THREE.Group | null)[]>([]), m = (sheen ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.7, side: THREE.DoubleSide }));
  useFrame(({ clock }) => { const t = clock.elapsedTime; refs.current.forEach((g, i) => { if (g) { const k = h.tails[i]?.sway ?? 0; g.rotation.set(Math.sin(t * 1.9 + i) * 0.05 * k, 0, Math.sin(t * 1.5 + i * 2) * 0.06 * k); } }); });
  return <group dispose={null}><mesh geometry={h.main} material={m} castShadow receiveShadow />{h.tails.map((x, i) => <group key={i} position={x.at} ref={(g) => { refs.current[i] = g; }}><mesh geometry={x.geo} material={m} castShadow receiveShadow /></group>)}</group>;
}
