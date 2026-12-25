"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { grain, mat, type Kind } from "./look";
import { GEO, roundGeo } from "./parts";

/** Vật đứng yên ghép từ nhiều khối: gộp các khối cùng chất liệu thành một nên cả tòa nhà chỉ tốn vài lệnh vẽ, và vân gạch, vân gỗ chạy liền qua các khối. */
export type V3 = [number, number, number];
export interface Part { /** hình; mặc định là hộp vê mép */ g?: keyof typeof GEO | THREE.BufferGeometry; c: string; m?: Kind; s: V3 | number; p?: V3; r?: V3; glow?: number }
const baked = new Map<string, { geo: THREE.BufferGeometry; m: THREE.Material; cast: boolean }[]>();
const T = new THREE.Object3D(), ZERO: V3 = [0, 0, 0];
function bake(parts: Part[]) {
  const by = new Map<THREE.Material, { list: THREE.BufferGeometry[]; cast: boolean }>();
  for (const { g = "BOX", c, m, s, p = ZERO, r = ZERO, glow = 0 } of parts) {
    const v: V3 = typeof s === "number" ? [s, s, s] : s, low = Math.min(...v), box = g === "BOX", src = box ? (low > 0.09 ? roundGeo(v, Math.min(0.03, low * 0.2), 1) : GEO.BOX) : typeof g === "string" ? GEO[g] : g;
    const one = src.index ? src.toNonIndexed() : src.clone(); for (const k of Object.keys(one.attributes)) if (k !== "position" && k !== "normal") one.deleteAttribute(k);
    T.position.set(...p); T.rotation.set(...r); if (box && low > 0.09) T.scale.setScalar(1); else T.scale.set(...v); T.updateMatrix(); one.applyMatrix4(T.matrix);
    const k = mat(c, glow, 1, m, grain(v)); if (!by.has(k)) by.set(k, { list: [], cast: !glow }); by.get(k)!.list.push(one);
  }
  return [...by].map(([m, { list, cast }]) => ({ geo: mergeGeometries(list)!, m, cast }));
}
/** `id` phải khác nhau với mỗi bộ khối khác nhau (kết quả gộp được giữ lại dùng cho lần sau). */
export function Solid({ id, parts, position, rotation }: { id: string; parts: () => Part[]; position?: V3; rotation?: V3 }) {
  const list = useMemo(() => { let b = baked.get(id); if (!b) baked.set(id, (b = bake(parts()))); return b; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <group position={position} rotation={rotation} dispose={null}>{list.map((x, i) => <mesh key={i} geometry={x.geo} material={x.m} castShadow={x.cast} receiveShadow={x.cast} />)}</group>;
}
const shapes = new Map<string, THREE.BufferGeometry>();
const kept = (k: string, f: () => THREE.BufferGeometry) => { let g = shapes.get(k); if (!g) shapes.set(k, (g = f())); return g; };
const extrude = (pts: [number, number][], d: number, k: string) => kept(k, () => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -d / 2); });
/** Tấm đầu hồi tam giác: rộng `w`, cao `h`, dày `d`. */
export const gable = (w: number, h: number, d: number) => extrude([[-w / 2, 0], [w / 2, 0], [0, h]], d, `gable${w}|${h}|${d}`);
/** Khối vách tôn sóng dựng đứng. */
export const ribbed = (w: number, h: number, d: number, pitch = 0.22) => kept(`rib${w}|${h}|${d}|${pitch}`, () => {
  const pts: [number, number][] = [], side = (len: number, at: (t: number, o: number) => [number, number]) => { const n = Math.max(2, Math.round(len / pitch)); for (let i = 0; i < n; i++) for (const [f, o] of [[0, 0], [0.3, 0], [0.42, 0.045], [0.88, 0.045]] as const) pts.push(at(((i + f) / n) * len - len / 2, o)); };
  side(w, (t, o) => [t, -d / 2 - o]); side(d, (t, o) => [w / 2 + o, t]); side(w, (t, o) => [-t, d / 2 + o]); side(d, (t, o) => [-w / 2 - o, -t]);
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
});
/** Khối tròn xoay theo biên dạng [bán kính, cao]. */
export const turned = (k: string, pts: [number, number][], seg = 28) => kept(`turn${k}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y)), seg));
/** Múi thứ `i` trong 12 múi vải của khinh khí cầu. */
export const gore = (i: number) => kept(`gore${i}`, () => new THREE.LatheGeometry([[0.5, -2.75], [0.62, -2.6], [1.3, -1.6], [2.05, -0.3], [2.3, 0.7], [2.15, 1.6], [1.6, 2.35], [0.8, 2.75], [0.001, 2.85]].map(([x, y]) => new THREE.Vector2(x, y)), 3, (i / 12) * 6.28318, 0.5236));
/** Mái cong hình cung: rộng `w`, võng `h`, sâu `d`, dày 0.14. */
export const vault = (w: number, h: number, d: number) => { const n = 16, up = Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n; return [-w / 2 + w * t, Math.sin(Math.PI * t) * h]; }); return extrude([...up, ...[...up].reverse().map(([x, y]): [number, number] => [x, y - 0.14])], d, `vault${w}|${h}|${d}`); };
