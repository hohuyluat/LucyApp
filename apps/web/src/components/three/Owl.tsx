"use client";
import { useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { WornItem } from "@/components/ui/Mascot";
import { Ball, Blob, Box, Cone, Ink, Tube } from "./parts";

/** Chuyển động đọc theo từng khung hình (đổi trực tiếp, không render lại). `run` 0–1, `air` = đang nhảy, `mood`. */
/** Dáng khi sinh hoạt; `null` = đứng/đi bình thường. */
export type Pose = "sit" | "sleep" | "dance" | "sing" | "eat" | "work" | "wash" | "wave" | null;
export interface OwlMotion { run: number; air: boolean; mood: "idle" | "cheer" | "sad"; pose?: Pose; talk?: boolean }

/** Phụ kiện 3D theo sku; hình 2D tương ứng ở ui/Mascot.tsx. Khung avatar (FRAME_*) chỉ có ở bản 2D. */
export const WEAR: Record<string, ReactNode> = {
  HAT_WOOL: <group position={[0, 1.62, 0]}><Ball c="#3aa6e8" s={[0.98, 0.62, 0.98]} /><Tube c="#f4f7ff" s={[1.02, 0.16, 1.02]} position={[0, -0.04, 0]} /><Ball c="#f4f7ff" s={0.24} position={[0, 0.34, 0]} /></group>,
  HAT_BOW: <group position={[0.34, 1.66, 0.12]} rotation={[0, 0, -0.35]}><Cone c="#ff6aa8" s={[0.3, 0.34, 0.16]} rotation={[0, 0, -1.57]} position={[-0.17, 0, 0]} /><Cone c="#ff6aa8" s={[0.3, 0.34, 0.16]} rotation={[0, 0, 1.57]} position={[0.17, 0, 0]} /><Ball c="#ff93c0" s={0.17} /></group>,
  HAT_PARTY: <group position={[0, 1.92, 0]} rotation={[0, 0, 0.12]}><Cone c="#ffc22e" s={[0.6, 0.78, 0.6]} /><Ball c="#ff4d8d" s={0.17} position={[0, 0.4, 0]} /></group>,
  HAT_PILOT: <group position={[0, 1.58, 0]}><Ball c="#8d6a45" s={[1.02, 0.66, 1.02]} />{[-0.2, 0.2].map((x) => <Tube key={x} c="#9fe3ff" s={[0.28, 0.12, 0.28]} rotation={[1.35, 0, 0]} position={[x, 0.12, 0.46]} />)}</group>,
  CROWN_GOLD: <group position={[0, 1.72, 0]}><Tube c="#ffc933" glow={0.25} s={[0.68, 0.2, 0.68]} />{[0, 1, 2, 3, 4].map((i) => <Cone key={i} c="#ffc933" glow={0.25} s={[0.17, 0.3, 0.17]} position={[Math.sin(i * 1.257) * 0.27, 0.22, Math.cos(i * 1.257) * 0.27]} />)}</group>,
  SCARF_RED: <group position={[0, 0.72, 0]}><Tube c="#e0314b" s={[1.12, 0.2, 1.06]} /><Box c="#c4233c" s={[0.2, 0.42, 0.1]} position={[0.26, -0.22, 0.5]} rotation={[-0.15, 0, 0.1]} /></group>,
  SUIT_OFFICE: <group position={[0, 0.5, 0]}><Ball c="#27334f" s={[1.18, 0.98, 1.1]} position={[0, -0.03, -0.015]} /><Cone c="#ffffff" s={[0.42, 0.46, 0.1]} rotation={[Math.PI - 0.1, 0, 0]} position={[0, 0.14, 0.53]} /><Box c="#d6284b" s={[0.11, 0.36, 0.06]} position={[0, 0.06, 0.59]} /></group>,
  CAPE_WIZARD: <group position={[0, 0.62, -0.42]} rotation={[0.28, 0, 0]}><Box c="#2f2a8f" s={[1.06, 1.05, 0.08]} /><Ball c="#ffe27a" glow={0.5} s={0.09} position={[-0.25, 0.1, -0.06]} /><Ball c="#ffe27a" glow={0.5} s={0.11} position={[0.22, -0.2, -0.06]} /></group>,
  GLASSES_SUN: <group position={[0, 1.24, 0.5]}>{[-0.2, 0.2].map((x) => <Box key={x} c="#10162b" s={[0.33, 0.22, 0.08]} position={[x, 0, 0]} />)}<Box c="#10162b" s={[0.14, 0.05, 0.06]} /></group>,
};

const eyes = (y: number, z: number, d = 0.1, r = 0.09) => [-d, d].map((x) => <Ball key={x} c="#141a36" s={r} position={[x, y, z]} />);
export const PETS: Record<string, ReactNode> = {
  PET_FISH: <group position={[0, 0.55, 0]}><Ball c="#ff9d2e" s={[0.3, 0.38, 0.55]} />{eyes(0.05, 0.2, 0.12, 0.08)}<Cone c="#ffd45c" s={[0.12, 0.34, 0.36]} rotation={[1.57, 0, 0]} position={[0, 0, -0.36]} /></group>,
  PET_CAT: <group><Ball c="#f2a65a" s={[0.42, 0.4, 0.62]} position={[0, 0.28, -0.08]} /><Ball c="#f2a65a" s={0.42} position={[0, 0.5, 0.24]} />{[-0.12, 0.12].map((x) => <Cone key={x} c="#d9823a" s={[0.14, 0.2, 0.1]} position={[x, 0.73, 0.24]} />)}{eyes(0.53, 0.42)}<Tube c="#d9823a" s={[0.08, 0.42, 0.08]} position={[0, 0.5, -0.44]} rotation={[-0.4, 0, 0]} /></group>,
  PET_BIRD: <group position={[0, 0.7, 0]}><Ball c="#4db8ff" s={[0.38, 0.38, 0.46]} />{eyes(0.07, 0.19)}<Cone c="#ffb52e" s={[0.1, 0.16, 0.1]} rotation={[1.57, 0, 0]} position={[0, 0, 0.28]} />{[-0.22, 0.22].map((x) => <Ball key={x} c="#2a8fd6" s={[0.1, 0.24, 0.34]} position={[x, 0, -0.04]} />)}</group>,
  PET_TURTLE: <group><Ball c="#e0b23a" s={[0.66, 0.46, 0.72]} position={[0, 0.28, 0]} /><Ball c="#7cc46a" s={0.28} position={[0, 0.3, 0.44]} />{eyes(0.35, 0.55, 0.07, 0.06)}{[[-0.26, 0.24], [0.26, 0.24], [-0.26, -0.24], [0.26, -0.24]].map(([x, z]) => <Ball key={`${x}${z}`} c="#7cc46a" s={[0.2, 0.18, 0.24]} position={[x!, 0.09, z!]} />)}</group>,
  PET_DRAGON: <group position={[0, 0.25, 0]}><Ball c="#43c97a" s={[0.46, 0.5, 0.6]} position={[0, 0.2, -0.05]} /><Ball c="#43c97a" s={0.44} position={[0, 0.56, 0.2]} />{eyes(0.62, 0.39)}{[-0.12, 0.12].map((x) => <Cone key={x} c="#ffd45c" s={[0.1, 0.22, 0.1]} position={[x, 0.82, 0.14]} />)}{[-0.38, 0.38].map((x) => <Box key={x} c="#ff8a5c" s={[0.42, 0.04, 0.3]} rotation={[0, 0, x > 0 ? 0.5 : -0.5]} position={[x, 0.42, -0.1]} />)}</group>,
};

/** Cú Lucy low-poly, chân ở y=0, cao ~1,7; mặt hướng +z. */
export function Owl({ motion, items = [] }: { motion: RefObject<OwlMotion>; items?: WornItem[] }) {
  const root = useRef<Group>(null), wl = useRef<Group>(null), wr = useRef<Group>(null), fl = useRef<Group>(null), fr = useRef<Group>(null);
  const phase = useRef(0);
  useFrame((st, dt) => {
    const m = motion.current, t = st.clock.elapsedTime;
    phase.current += Math.min(dt, 0.1) * (4 + m.run * 13);
    const p = phase.current, swing = Math.sin(p) * m.run;
    if (root.current) {
      const cheer = m.mood === "cheer" ? Math.abs(Math.sin(t * 9)) * 0.35 : 0;
      root.current.position.y = m.air ? 0 : Math.abs(Math.sin(p)) * 0.14 * m.run + cheer;
      root.current.rotation.x = 0.16 * m.run + (m.mood === "sad" ? 0.22 : 0);
      root.current.rotation.z = Math.sin(p) * 0.07 * m.run;
      const breathe = 1 + Math.sin(t * 2.4) * 0.018 * (1 - m.run);
      root.current.scale.set(1 / breathe, breathe, 1 / breathe);
      const pose = m.run > 0.2 || m.air ? null : m.pose, y = root.current.position;
      root.current.rotation.y += ((pose === "dance" ? Math.sin(t * 5) * 0.6 : 0) - root.current.rotation.y) * 0.2;
      if (pose === "dance") { y.y = Math.abs(Math.sin(t * 7)) * 0.3; root.current.rotation.z = Math.sin(t * 7) * 0.2; }
      else if (pose === "sleep") { y.y = 0.45; root.current.rotation.z = -1.4; root.current.rotation.x = 0; }
      else if (pose === "sit") { y.y = 0.12; root.current.rotation.x = -0.12; }
      else if (pose === "eat" || pose === "work") root.current.rotation.x = 0.16 + Math.sin(t * 6) * 0.08;
      else if (pose === "sing" || m.talk) { y.y = Math.abs(Math.sin(t * 4)) * 0.06; root.current.rotation.z = Math.sin(t * 4) * 0.06; }
      else if (pose === "wash") root.current.rotation.z = Math.sin(t * 9) * 0.1;
    }
    const busy = m.run > 0.2 ? null : m.pose, flap = busy === "dance" ? 1.5 + Math.sin(t * 7) * 0.7 : busy === "wash" || busy === "work" ? 0.7 + Math.sin(t * 14) * 0.35 : busy === "wave" ? 0.2 : busy === "sing" ? 0.8 + Math.sin(t * 4) * 0.3 : busy === "eat" ? 0.9 + Math.sin(t * 6) * 0.2 : m.air ? 1.5 + Math.sin(t * 38) * 0.45 : m.mood === "cheer" ? 1.7 + Math.sin(t * 20) * 0.4 : 0.14 + Math.abs(swing) * 0.4;
    if (wl.current) wl.current.rotation.z = -flap;
    if (wr.current) wr.current.rotation.z = busy === "wave" ? 2.3 + Math.sin(t * 11) * 0.4 : flap;
    if (fl.current) fl.current.position.set(-0.22, 0.07 + Math.max(0, swing) * 0.16, 0.12 + swing * 0.26);
    if (fr.current) fr.current.position.set(0.22, 0.07 + Math.max(0, -swing) * 0.16, 0.12 - swing * 0.26);
  });
  return (
    <Ink><group>
      <group ref={root}>
        <Ball c="#7250ff" s={[1.12, 1.24, 1.04]} position={[0, 0.72, 0]} />
        <Ball c="#7a5aff" s={[1.04, 0.92, 0.98]} position={[0, 1.2, 0]} />
        <Ball c="#ffe3a0" s={[0.78, 0.86, 0.42]} position={[0, 0.62, 0.36]} />
        {[-1, 1].map((d) => <Cone key={d} c="#5a36e0" s={[0.3, 0.46, 0.26]} position={[d * 0.34, 1.68, 0]} rotation={[0, 0, -d * 0.35]} />)}
        {[-0.2, 0.2].map((x) => (
          <group key={x} position={[x, 1.24, 0.36]}><Ball c="#ffffff" s={[0.36, 0.38, 0.24]} /><Ball c="#1b1440" s={[0.18, 0.2, 0.12]} position={[0, 0, 0.09]} /><Ball c="#ffffff" s={0.06} position={[0.04, 0.05, 0.15]} /></group>
        ))}
        <Cone c="#ffb52e" s={[0.17, 0.26, 0.17]} rotation={[2.0, 0, 0]} position={[0, 1.07, 0.53]} />
        <group ref={wl} position={[-0.5, 0.98, 0]}><Ball c="#5a36e0" s={[0.2, 0.74, 0.52]} position={[-0.03, -0.32, 0]} /></group>
        <group ref={wr} position={[0.5, 0.98, 0]}><Ball c="#5a36e0" s={[0.2, 0.74, 0.52]} position={[0.03, -0.32, 0]} /></group>
        {items.map((i) => (WEAR[i.sku] ? <group key={i.sku}>{WEAR[i.sku]}</group> : null))}
      </group>
      <group ref={fl}><Ball c="#ffb52e" s={[0.28, 0.14, 0.38]} /></group>
      <group ref={fr}><Ball c="#ffb52e" s={[0.28, 0.14, 0.38]} /></group>
    </group></Ink>
  );
}

/** Thú cưng đang trang bị (nếu có hình 3D). */
export function Pet({ items }: { items: WornItem[] }) {
  const ref = useRef<Group>(null);
  const pet = items.find((i) => i.slot === "PET" && PETS[i.sku]);
  useFrame((st) => { if (ref.current) ref.current.position.y = Math.abs(Math.sin(st.clock.elapsedTime * 5)) * 0.12; });
  return pet ? <><Blob r={0.4} /><Ink w={0.035}><group ref={ref} scale={0.95}>{PETS[pet.sku]}</group></Ink></> : null;
}
