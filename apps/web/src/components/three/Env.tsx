"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, Object3D, type InstancedMesh } from "three";
import { GEO, mat } from "./parts";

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
