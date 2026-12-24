"use client";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Ball, Cone, INK, Ink, mat, RAMP, Tube } from "./parts";

export interface DragonLook { body: string; back: string; belly: string; wing: string; wingEdge: string; horn: string; eye: string }
export const MOTHER: DragonLook = { body: "#1fae9b", back: "#148a80", belly: "#ffe2a1", wing: "#ff8f5a", wingEdge: "#d9562f", horn: "#fff1cf", eye: "#ffce3d" };
export const STORM: DragonLook = { body: "#5a3f9e", back: "#3d2a78", belly: "#c9a8ff", wing: "#a13fc4", wingEdge: "#5d1f86", horn: "#ffd9f3", eye: "#ff4d6d" };
export const BABIES: DragonLook[] = [
  { body: "#5bbcf5", back: "#2d8fd0", belly: "#e6f7ff", wing: "#a5e1ff", wingEdge: "#2d8fd0", horn: "#fff1cf", eye: "#2b2250" },
  { body: "#b48cf2", back: "#8a5cdb", belly: "#f3e8ff", wing: "#dcc3ff", wingEdge: "#8a5cdb", horn: "#fff1cf", eye: "#2b2250" },
  { body: "#ffb23e", back: "#ea8a13", belly: "#fff3cf", wing: "#ffdc85", wingEdge: "#ea8a13", horn: "#fff1cf", eye: "#2b2250" },
  { body: "#ff86b8", back: "#e0568f", belly: "#ffe6f0", wing: "#ffc0da", wingEdge: "#e0568f", horn: "#fff1cf", eye: "#2b2250" },
];

// Thân liền: các vòng tròn dọc trục z (đầu ở -z, đuôi ở +z), bán kính nội suy giữa các mốc. Mỗi khung hình chỉ dời vòng để đuôi uốn lượn.
const RINGS = 34, SEG = 14, Z0 = -1.75, Z1 = 4.1;
const KEYS: [u: number, r: number][] = [[0, 0.24], [0.1, 0.23], [0.2, 0.32], [0.33, 0.62], [0.45, 0.66], [0.58, 0.42], [0.72, 0.24], [0.88, 0.12], [1, 0.03]];
const radius = (u: number) => { let i = 0; while (i < KEYS.length - 2 && u > KEYS[i + 1]![0]) i++; const [a, ra] = KEYS[i]!, [b, rb] = KEYS[i + 1]!, k = (u - a) / (b - a), s = k * k * (3 - 2 * k); return ra + (rb - ra) * s; };
const spineY = (u: number) => (u < 0.3 ? 0.62 * ((0.3 - u) / 0.3) ** 1.6 : 0);
function spineGeo() {
  const g = new THREE.BufferGeometry(), idx: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const n = RINGS * (SEG + 1);
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(idx);
  return g;
}
export interface Spine { body: THREE.BufferGeometry; belly: THREE.BufferGeometry; ink: THREE.BufferGeometry }
function bend(s: Spine, t: number) {
  for (const [g, k, drop, fat] of [[s.body, 1, 0, 0], [s.belly, 0.86, 0.24, 0], [s.ink, 1, 0, 0.05]] as const) {
    const p = g.attributes.position as THREE.BufferAttribute, nn = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1), r = radius(u) * k + fat, w = Math.max(0, u - 0.4), cx = Math.sin(t * 2.6 - u * 6) * 1.1 * w * w * 2, cy = spineY(u) + Math.cos(t * 2.2 - u * 5) * 0.55 * w - radius(u) * drop, z = Z0 + (Z1 - Z0) * u;
      for (let j = 0; j <= SEG; j++) { const a = (j / SEG) * 6.28319, c = Math.cos(a), q = Math.sin(a), n = i * (SEG + 1) + j; p.setXYZ(n, cx + c * r, cy + q * r * 0.94, z); nn.setXYZ(n, c, q, 0); }
    }
    p.needsUpdate = nn.needsUpdate = true;
  }
}
/** Thân rồng uốn lượn; nhiều rồng con dùng chung một thân cho nhẹ. */
export function useSpine(speed = 1): Spine {
  const s = useMemo(() => ({ body: spineGeo(), belly: spineGeo(), ink: spineGeo() }), []);
  useEffect(() => () => { s.body.dispose(); s.belly.dispose(); s.ink.dispose(); }, [s]);
  useFrame(({ clock }) => bend(s, clock.elapsedTime * speed));
  return s;
}

const membrane = (pts: [number, number][], scallops: [number, number, number, number][]) => {
  const s = new THREE.Shape(); s.moveTo(...pts[0]!); pts.slice(1).forEach((p) => s.lineTo(...p)); scallops.forEach((q) => s.quadraticCurveTo(...q)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 8 }); g.rotateX(Math.PI / 2); return g;
};
// mặt phẳng cánh: x ra ngoài, y (shape) → z về sau
const INNER = membrane([[0, -0.35], [1.7, -0.75], [2.05, 1.15]], [[1.35, 0.72, 0.95, 1.35], [0.5, 0.85, 0, 1.1]]);
const OUTER = membrane([[0, -0.75], [1.1, -0.35], [2.5, 0.95]], [[1.6, 0.6, 1.35, 1.45], [0.85, 0.75, 0.35, 1.15]]);
const wingMats = new Map<string, THREE.Material[]>();
const wingMat = (c: string, e: string) => { const k = c + e; let m = wingMats.get(k); if (!m) { m = [new THREE.MeshToonMaterial({ color: c, gradientMap: RAMP, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.12 }), new THREE.MeshBasicMaterial({ color: e })]; wingMats.set(k, m); } return m; };
const Bone = ({ from, to, r, c }: { from: [number, number]; to: [number, number]; r: number; c: string }) => {
  const dx = to[0] - from[0], dz = to[1] - from[1], len = Math.hypot(dx, dz);
  return <Tube c={c} s={[r, len, r]} position={[(from[0] + to[0]) / 2, 0.02, (from[1] + to[1]) / 2]} rotation={[Math.PI / 2, 0, -Math.atan2(dx, dz)]} />;
};
function Wing({ side, look, flap }: { side: 1 | -1; look: DragonLook; flap: RefObject<number> }) {
  const inner = useRef<THREE.Group>(null), outer = useRef<THREE.Group>(null), m = wingMat(look.wing, look.wingEdge);
  useFrame(() => { const p = flap.current; if (inner.current) inner.current.rotation.z = 0.22 + Math.sin(p) * 0.55; if (outer.current) outer.current.rotation.z = -0.18 + Math.sin(p - 0.9) * 0.62; });
  return (
    <group position={[side * 0.42, 0.34, -0.1]} scale={[side, 1, 1]}><group ref={inner}>
      <mesh geometry={INNER} material={m} /><Bone from={[0, -0.33]} to={[1.7, -0.75]} r={0.17} c={look.body} /><Bone from={[1.7, -0.75]} to={[0.95, 1.3]} r={0.07} c={look.wingEdge} />
      <group ref={outer} position={[1.7, 0, 0]}>
        <mesh geometry={OUTER} material={m} /><Bone from={[0, -0.75]} to={[1.1, -0.35]} r={0.13} c={look.body} /><Bone from={[1.1, -0.35]} to={[2.45, 0.92]} r={0.08} c={look.body} /><Bone from={[0.05, -0.72]} to={[1.33, 1.4]} r={0.06} c={look.wingEdge} /><Bone from={[0, -0.75]} to={[0.35, 1.12]} r={0.06} c={look.wingEdge} />
        <Cone c={look.horn} s={[0.13, 0.36, 0.13]} position={[0, 0.06, -0.95]} rotation={[-1.4, 0, 0]} />
      </group>
    </group></group>
  );
}

/** Rồng bay, mặt hướng -z. `flap` = pha vỗ cánh (đổi trực tiếp mỗi khung hình). `baby` = đầu to, mắt tròn. */
export function Dragon({ look, spine, flap, baby = false, open = 0, children }: { look: DragonLook; spine: Spine; flap: RefObject<number>; baby?: boolean; open?: number; children?: ReactNode }) {
  const head = useRef<THREE.Group>(null), k = baby ? 1.55 : 1;
  useFrame(({ clock }) => { if (head.current) { head.current.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.12; head.current.rotation.x = Math.sin(clock.elapsedTime * 1.9) * 0.06; } });
  return (
    <group>
      <mesh geometry={spine.body} material={mat(look.body)} frustumCulled={false} /><mesh geometry={spine.belly} material={mat(look.belly)} frustumCulled={false} /><mesh geometry={spine.ink} material={INK} frustumCulled={false} />
      <Ink w={baby ? 0.07 : 0.05}>
        {[[-1.15, 0.72, 0.16], [-0.75, 0.62, 0.2], [-0.3, 0.72, 0.26], [0.95, 0.68, 0.28], [1.45, 0.52, 0.24], [1.95, 0.36, 0.2]].map(([z, y, s]) => <Cone key={z} c={look.horn} s={[s! * 0.8, s! * 2, s! * 1.2]} position={[0, y!, z!]} rotation={[0.55, 0, 0]} />)}
        {[-1, 1].map((d) => <group key={d}><Ball c={look.body} s={[0.42, 0.5, 0.72]} position={[d * 0.5, -0.32, 1]} rotation={[0.5, 0, 0]} /><Ball c={look.back} s={[0.26, 0.2, 0.42]} position={[d * 0.54, -0.52, 1.42]} /><Ball c={look.body} s={[0.24, 0.3, 0.46]} position={[d * 0.42, -0.42, -0.45]} rotation={[0.6, 0, 0]} /></group>)}
        <group ref={head} position={[0, 0.74, -1.9]} scale={k}>
          <Ball c={look.body} s={[0.74, 0.62, 0.82]} /><Ball c={look.body} s={[0.5, 0.34, 0.72]} position={[0, -0.06, -0.5]} /><Ball c={look.belly} s={[0.44, 0.2, 0.66]} position={[0, -0.2 - open * 0.12, -0.42]} rotation={[-open * 0.5, 0, 0]} />
          {[-1, 1].map((d) => (
            <group key={d}>
              <Ball c={look.back} s={0.1} position={[d * 0.13, 0.07, -0.8]} />
              <Ball c="#ffffff" s={baby ? [0.24, 0.32, 0.26] : [0.16, 0.22, 0.24]} position={[d * 0.29, 0.13, -0.22]} /><Ball c={look.eye} s={baby ? [0.12, 0.22, 0.2] : [0.1, 0.15, 0.16]} position={[d * 0.36, 0.13, -0.27]} />
              <Cone c={look.horn} s={[0.16, 0.62, 0.16]} position={[d * 0.24, 0.42, 0.3]} rotation={[1.0, 0, -d * 0.25]} />
              <Cone c={look.wing} s={[0.3, 0.46, 0.08]} position={[d * 0.46, 0.06, 0.22]} rotation={[0.7, 0, -d * 1.15]} />
            </group>
          ))}
        </group>
        <Wing side={1} look={look} flap={flap} /><Wing side={-1} look={look} flap={flap} />
      </Ink>
      {children}
    </group>
  );
}
