"use client";
import { useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, type Group } from "three";
import type { Npc } from "@lucy/game-engine";
import { Ball, Blob, Box, Cone, Ink, Tube } from "./parts";

/** Chuyển động của cư dân, đọc theo từng khung hình. `talk` = đang nói (gật gù, miệng mở). */
export interface AnimalMotion { run: number; talk: boolean; wave: boolean }
const shade = (c: string, k: number) => `#${new Color(c).lerp(new Color(k > 0 ? "#ffffff" : "#2a1f4a"), Math.abs(k)).getHexString()}`;
const pair = (f: (d: 1 | -1) => ReactNode) => <>{f(-1)}{f(1)}</>;

const EARS: Record<Npc["species"], (c: string) => ReactNode> = {
  rabbit: (c) => pair((d) => <group key={d} position={[d * 0.2, 1.95, 0]} rotation={[0, 0, -d * 0.12]}><Ball c={c} s={[0.2, 0.75, 0.14]} /><Ball c="#ff9fb5" s={[0.1, 0.55, 0.06]} position={[0, 0, 0.06]} /></group>),
  fox: (c) => pair((d) => <group key={d} position={[d * 0.3, 1.78, 0]} rotation={[0, 0, -d * 0.2]}><Cone c={c} s={[0.32, 0.46, 0.18]} /><Cone c="#4a2a20" s={[0.16, 0.24, 0.12]} position={[0, 0.06, 0.06]} /></group>),
  cat: (c) => pair((d) => <Cone key={d} c={c} s={[0.3, 0.36, 0.18]} position={[d * 0.28, 1.74, 0]} rotation={[0, 0, -d * 0.2]} />),
  bear: (c) => pair((d) => <group key={d} position={[d * 0.34, 1.68, 0]}><Ball c={c} s={[0.3, 0.3, 0.18]} /><Ball c={shade(c, 0.45)} s={[0.16, 0.16, 0.1]} position={[0, 0, 0.07]} /></group>),
  panda: () => pair((d) => <Ball key={d} c="#2a2f4a" s={[0.32, 0.32, 0.2]} position={[d * 0.35, 1.68, 0]} />),
  koala: (c) => pair((d) => <group key={d} position={[d * 0.48, 1.55, 0]}><Ball c={c} s={[0.46, 0.46, 0.2]} /><Ball c="#ffd9e2" s={[0.26, 0.26, 0.12]} position={[0, 0, 0.07]} /></group>),
  dog: (c) => pair((d) => <Ball key={d} c={shade(c, -0.35)} s={[0.22, 0.58, 0.28]} position={[d * 0.5, 1.3, 0]} rotation={[0, 0, d * 0.2]} />),
  frog: (c) => pair((d) => <group key={d} position={[d * 0.24, 1.7, 0.12]}><Ball c={c} s={0.32} /><Ball c="#ffffff" s={0.24} position={[0, 0.02, 0.07]} /><Ball c="#1b1440" s={0.12} position={[0, 0.03, 0.17]} /></group>),
  owl: (c) => pair((d) => <Cone key={d} c={shade(c, -0.25)} s={[0.26, 0.4, 0.22]} position={[d * 0.32, 1.7, 0]} rotation={[0, 0, -d * 0.35]} />),
};
/** Đồ nghề theo nơi làm việc: nhìn là biết ai làm gì. */
const OUTFIT: Record<string, { shirt: string; extra?: ReactNode }> = {
  HOTEL: { shirt: "#c4553d", extra: <><Tube c="#c4553d" s={[0.5, 0.2, 0.5]} position={[0, 1.8, 0]} /><Tube c="#ffc93a" s={[0.52, 0.06, 0.52]} position={[0, 1.74, 0]} /></> },
  AIRPORT: { shirt: "#2f5fb8", extra: <><Tube c="#22407c" s={[0.66, 0.16, 0.66]} position={[0, 1.82, 0]} /><Box c="#ffc93a" s={[0.16, 0.12, 0.05]} position={[0, 1.82, 0.33]} /></> },
  RESTAURANT: { shirt: "#ffffff", extra: <><Tube c="#ffffff" s={[0.5, 0.34, 0.5]} position={[0, 1.86, 0]} /><Ball c="#ffffff" s={[0.72, 0.34, 0.72]} position={[0, 2.06, 0]} /></> },
  SHOPPING: { shirt: "#e2447f" },
  HEALTH: { shirt: "#ffffff", extra: <><Tube c="#ffffff" s={[0.6, 0.18, 0.5]} position={[0, 1.8, 0.02]} /><Box c="#ff4d67" s={[0.2, 0.07, 0.04]} position={[0, 1.81, 0.28]} /><Box c="#ff4d67" s={[0.07, 0.2, 0.04]} position={[0, 1.81, 0.28]} /></> },
  INTERVIEW: { shirt: "#3b3560", extra: <Box c="#ffd35c" s={[0.1, 0.36, 0.05]} position={[0, 0.72, 0.46]} /> },
  OFFICE: { shirt: "#4c8fe0", extra: <Box c="#d6284b" s={[0.1, 0.36, 0.05]} position={[0, 0.72, 0.46]} /> },
  LOGISTICS: { shirt: "#ff8a2e", extra: <Ball c="#ffc93a" s={[0.86, 0.46, 0.86]} position={[0, 1.74, 0]} /> },
  TOEIC: { shirt: "#2f9c86", extra: <>{[-0.17, 0.17].map((x) => <Tube key={x} c="#2a2f4a" s={[0.28, 0.04, 0.28]} rotation={[Math.PI / 2, 0, 0]} position={[x, 1.32, 0.46]} />)}</> },
  HOME: { shirt: "#ff8fb4", extra: <Box c="#fff6dc" s={[0.56, 0.5, 0.06]} position={[0, 0.55, 0.47]} /> },
};
/** Ô che mưa. */
export const Umbrella = ({ c }: { c: string }) => <group position={[0.42, 0, 0.1]}><Tube c="#5a6080" s={[0.05, 1.7, 0.05]} position={[0, 1.65, 0]} /><Cone c={c} s={[1.7, 0.55, 1.7]} position={[-0.2, 2.5, 0]} /><Ball c={c} s={0.12} position={[-0.2, 2.8, 0]} /></group>;

/** Một cư dân của thị trấn, chân ở y = 0, cao ~1,9, mặt hướng +z. */
export function Animal({ npc, motion, umbrella = false }: { npc: Npc; motion: RefObject<AnimalMotion>; umbrella?: boolean }) {
  const root = useRef<Group>(null), head = useRef<Group>(null), al = useRef<Group>(null), ar = useRef<Group>(null), fl = useRef<Group>(null), fr = useRef<Group>(null), mouth = useRef<Group>(null), ph = useRef(npc.shift);
  const c = npc.color, light = npc.species === "panda" ? "#ffffff" : shade(c, 0.55), fit = OUTFIT[npc.work] ?? { shirt: "#7fa0f0" }, dark = npc.species === "panda" ? "#2a2f4a" : c;
  useFrame(({ clock }, raw) => {
    const m = motion.current, e = clock.elapsedTime + npc.shift, dt = Math.min(raw, 0.1);
    ph.current += dt * (3 + m.run * 9);
    const p = ph.current, sw = Math.sin(p) * m.run;
    if (root.current) { root.current.position.y = Math.abs(Math.sin(p)) * 0.1 * m.run; const b = 1 + Math.sin(e * 2.2) * 0.015; root.current.scale.set(1 / b, b, 1 / b); }
    if (head.current) { head.current.rotation.x = m.talk ? Math.sin(e * 7) * 0.09 : 0; head.current.rotation.z = Math.sin(e * 0.9) * 0.05; }
    if (mouth.current) mouth.current.scale.y = m.talk ? 0.6 + Math.abs(Math.sin(e * 11)) * 2.2 : 0.5;
    if (al.current) al.current.rotation.x = -sw * 0.9;
    if (ar.current) { ar.current.rotation.x = sw * 0.9; ar.current.rotation.z = m.wave ? 2.4 + Math.sin(e * 10) * 0.35 : 0.12; }
    if (fl.current) fl.current.position.z = sw * 0.24;
    if (fr.current) fr.current.position.z = -sw * 0.24;
  });
  return (
    <>
      <Blob r={0.6} />
      <Ink w={0.045}>
        <group ref={root}>
          <Ball c={fit.shirt} s={[0.92, 0.94, 0.86]} position={[0, 0.62, 0]} />
          <group ref={head}>
            <Ball c={c} s={[1.02, 0.94, 0.94]} position={[0, 1.32, 0]} />
            {npc.species !== "frog" && pair((d) => <group key={d} position={[d * 0.19, 1.38, 0.4]}>{npc.species === "panda" && <Ball c="#2a2f4a" s={[0.28, 0.34, 0.12]} rotation={[0, 0, d * 0.4]} />}<Ball c="#ffffff" s={[0.17, 0.2, 0.1]} position={[0, 0, 0.05]} /><Ball c="#1b1440" s={[0.11, 0.14, 0.08]} position={[0, 0, 0.09]} /></group>)}
            {npc.species === "owl" ? <Cone c="#ffb52e" s={[0.16, 0.24, 0.16]} rotation={[2, 0, 0]} position={[0, 1.2, 0.5]} /> : npc.species !== "frog" && <><Ball c={light} s={[0.46, 0.32, 0.3]} position={[0, 1.18, 0.4]} /><Ball c="#2a1f4a" s={[0.13, 0.1, 0.09]} position={[0, 1.27, 0.55]} /></>}
            <group ref={mouth} position={[0, npc.species === "owl" ? 1.06 : 1.13, npc.species === "frog" ? 0.46 : 0.53]}><Ball c="#8a2f45" s={[0.16, 0.05, 0.05]} /></group>
            {EARS[npc.species](c)}{fit.extra}
          </group>
          <group ref={al} position={[-0.44, 0.9, 0]}><Ball c={fit.shirt} s={[0.22, 0.5, 0.24]} position={[-0.05, -0.2, 0]} /><Ball c={dark} s={0.2} position={[-0.07, -0.44, 0]} /></group>
          <group ref={ar} position={[0.44, 0.9, 0]}><Ball c={fit.shirt} s={[0.22, 0.5, 0.24]} position={[0.05, -0.2, 0]} /><Ball c={dark} s={0.2} position={[0.07, -0.44, 0]} /></group>
          {(npc.species === "fox" || npc.species === "cat" || npc.species === "dog") && <Ball c={c} s={npc.species === "fox" ? [0.3, 0.34, 0.8] : [0.14, 0.14, 0.6]} position={[0, 0.5, -0.6]} rotation={[0.6, 0, 0]} />}
          {umbrella && <Umbrella c={npc.work === "HEALTH" ? "#5fd7e8" : fit.shirt === "#ffffff" ? "#ffb52e" : fit.shirt} />}
        </group>
        <group ref={fl} position={[-0.2, 0.09, 0]}><Ball c={dark} s={[0.26, 0.18, 0.36]} /></group>
        <group ref={fr} position={[0.2, 0.09, 0]}><Ball c={dark} s={[0.26, 0.18, 0.36]} /></group>
      </Ink>
    </>
  );
}
