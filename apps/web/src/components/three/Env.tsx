"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Object3D, type Group, type InstancedMesh } from "three";
import { Ball, Cone, Disc, GEO, Ink, mat, Tube } from "./parts";

/** Đám mây phồng trôi chậm quanh cảnh. */
export function Clouds({ n = 9, r = 46, y = 13, night = false }: { n?: number; r?: number; y?: number; night?: boolean }) {
  const ref = useRef<Group>(null), c = night ? "#7480c4" : "#ffffff";
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += Math.min(dt, 0.1) * 0.008; });
  return (
    <group ref={ref}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2, d = r + ((i * 7) % 12), s = 1.5 + ((i * 5) % 4) * 0.4;
        return <group key={i} position={[Math.sin(a) * d, y + ((i * 11) % 9) - 3, Math.cos(a) * d]} rotation={[0, a, 0]} scale={s}>
          <Ball c={c} glow={0.25} s={[3, 1.7, 1.9]} /><Ball c={c} glow={0.25} s={[2.1, 1.3, 1.6]} position={[1.6, -0.15, 0]} /><Ball c={c} glow={0.25} s={[2, 1.2, 1.5]} position={[-1.6, -0.2, 0]} />
        </group>;
      })}
    </group>
  );
}

/** Đảo nhỏ lơ lửng ở xa: làm rõ rằng thị trấn cũng nằm trên một hòn đảo giữa trời. */
export function SkyIslands({ night = false }: { night?: boolean }) {
  const ref = useRef<Group>(null);
  useFrame((st) => ref.current?.children.forEach((g, i) => { g.position.y = 2 + (i % 3) * 3 + Math.sin(st.clock.elapsedTime * 0.5 + i * 1.7) * 0.7; }));
  return (
    <group ref={ref}>
      {[0.5, 1.35, 2.5, 3.7, 4.7, 5.7].map((a, i) => (
        <group key={a} position={[Math.sin(a) * 60, 3, -Math.cos(a) * 60]} scale={1 + (i % 3) * 0.35}>
          <Ink w={0.12}>
            <Tube c={night ? "#4d8f6d" : "#86d179"} s={[9, 1, 9]} /><Cone c="#a07a58" s={[8.4, 6, 8.4]} rotation={[Math.PI, 0, 0]} position={[0, -3.4, 0]} />
            <Tube c="#8a5a34" s={[0.6, 2, 0.6]} position={[1.6, 1.4, 0]} /><Ball c={i % 2 ? "#ff9fc0" : "#4fae63"} s={[3.4, 3.2, 3.4]} position={[1.6, 3.5, 0]} />
            <Ball c={i % 2 ? "#ffc2d6" : "#66c477"} s={[2.2, 2, 2.2]} position={[-1.8, 1.2, 0.8]} />
          </Ink>
        </group>
      ))}
    </group>
  );
}

/** Rải nhiều vật giống nhau bằng InstancedMesh (một lệnh vẽ). */
export function Scatter({ geo, color, items, glow = 0 }: { geo: keyof typeof GEO; color: string; items: { p: [number, number, number]; s: [number, number, number] }[]; glow?: number }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D(), m = ref.current;
    if (!m) return;
    items.forEach((it, i) => { o.position.set(...it.p); o.scale.set(...it.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh key={items.length} ref={ref} args={[GEO[geo], mat(color, glow), items.length]} />;
}

/** Hạt sáng lơ lửng quanh gốc cảnh (đom đóm ban đêm, bụi nắng ban ngày). */
export function Motes({ n = 40, r = 14, color = "#fff6c8" }: { n?: number; r?: number; color?: string }) {
  const ref = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  useFrame((st) => {
    const m = ref.current, t = st.clock.elapsedTime;
    if (!m) return;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963 + t * 0.04, d = r * Math.sqrt((i + 0.5) / n);
      o.position.set(Math.sin(a) * d, 0.8 + ((i * 0.77 + t * 0.35) % 5.5), Math.cos(a) * d);
      o.scale.setScalar(0.07 + 0.04 * Math.sin(t * 3 + i)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.BALL, mat(color, 1, 0.85), n]} frustumCulled={false} />;
}

const PARTY = ["#ffd35c", "#ff6aa8", "#42b8ff", "#2ed99a", "#c79bff"];
/** Pháo giấy 3D: mỗi lần `fire.current` tăng thì nổ một loạt từ gốc nhóm. */
export function Party({ fire, n = 48, power = 7 }: { fire: RefObject<number>; n?: number; power?: number }) {
  const ref = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  const st = useRef({ seen: 0, t: 9 });
  useEffect(() => {
    const m = ref.current, c = new Color();
    if (!m) return;
    for (let i = 0; i < n; i++) m.setColorAt(i, c.set(PARTY[i % PARTY.length]!));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [n]);
  useFrame((_, dt) => {
    const m = ref.current, s = st.current;
    if (!m) return;
    if (fire.current !== s.seen) { s.seen = fire.current; s.t = 0; }
    s.t += Math.min(dt, 0.1);
    m.visible = s.t < 1.7;
    if (!m.visible) return;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963, up = 0.55 + ((i * 7) % 10) / 14, out = 0.35 + ((i * 3) % 10) / 15;
      o.position.set(Math.sin(a) * out * power * s.t * 0.55, up * power * s.t - 6.5 * s.t * s.t, Math.cos(a) * out * power * s.t * 0.55);
      o.rotation.set(s.t * 7 + i, s.t * 5 + i, 0);
      const k = 0.17 * Math.max(0, 1 - s.t / 1.7);
      o.scale.set(k, k, k * 0.3); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.BOX, mat("#ffffff", 0.01), n]} frustumCulled={false} visible={false} />;
}

/** Đảo tròn có vách đất bên dưới, dùng làm sân khấu. */
export const Island = ({ r, top = "#7ccb70", y = 0 }: { r: number; top?: string; y?: number }) => <group position={[0, y, 0]}><Disc c={top} s={r * 2} position={[0, -0.02, 0]} /><Tube c="#5fae5a" s={[r * 2, 0.8, r * 2]} position={[0, -0.45, 0]} /><Cone c="#a07a58" s={[r * 1.92, r * 0.9, r * 1.92]} rotation={[Math.PI, 0, 0]} position={[0, -0.8 - r * 0.45, 0]} /></group>;
