"use client";
import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { NPCS, npcSlot, type Npc, type Weather } from "@lucy/game-engine";
import { lifeNow } from "@/lib/use-life";
import { insideOf, stepToward, strollAt, STROLL_MS, type Plot, type Vec2 } from "./layout";
import { onStage } from "./street-plan";
import { Ball, Blob, Cone, Tube } from "./parts";
import { LOOKS } from "./people";
import { Person, type Motion } from "./Person";

/** Chuyển động của cư dân, đọc theo từng khung hình. `talk` = đang nói. */
export interface FolkMotion { run: number; talk: boolean; wave: boolean }
/** Ô che mưa. */
export const Umbrella = ({ c }: { c: string }) => <group position={[0.42, 0, 0.1]}><Tube c="#5a6080" s={[0.05, 1.7, 0.05]} position={[0, 1.65, 0]} /><Cone c={c} m="fabric" s={[1.7, 0.55, 1.7]} position={[-0.2, 2.5, 0]} /><Ball c={c} s={0.12} position={[-0.2, 2.8, 0]} /></group>;
/** Ô cầm ở tay phải (gốc = bàn tay): cán ngả ra ngoài và ra sau cho khỏi che mặt, tán vẫn nằm ngang trên đầu. */
export const HandUmbrella = ({ c }: { c: string }) => <group rotation={[-0.3, 0, -0.2]}><Tube c="#5a6080" s={[0.045, 1.75, 0.045]} position={[0, 0.7, 0]} /><group position={[0, 1.55, 0]} rotation={[0.3, 0, 0.2]}><Cone c={c} m="fabric" s={[1.8, 0.5, 1.8]} position={[-0.24, 0.12, -0.06]} /><Ball c={c} s={0.1} position={[-0.24, 0.39, -0.06]} /></group></group>;
/** Một cư dân của thị trấn, chân ở y = 0, mặt hướng +z; ngoại hình theo `LOOKS[npc.id]`. */
export function Neighbor({ npc, motion, umbrella = false }: { npc: Npc; motion: RefObject<FolkMotion>; umbrella?: boolean }) {
  const m = useRef<Motion>({ run: 0, air: false, mood: "idle", feel: "HAPPY" });
  useFrame(() => { const a = motion.current, o = m.current; o.run = a.run; o.talk = a.talk; o.act = a.wave ? "wave" : a.talk ? "talk" : null; });
  return <><Blob r={0.5} /><Person motion={m} look={LOOKS[npc.id] ?? LOOKS.MAX!} hold={umbrella ? <HandUmbrella c={npc.color} /> : undefined} /></>;
}

const WALK = 2.6;
type Where = "in" | "enter" | "exit" | "out";
export interface Body extends Vec2 { where: Where; place: string | null; face: number; motion: { current: FolkMotion } }
export type Bodies = Map<string, Body>;

const toward = (p: Vec2, to: Vec2, d: number): Vec2 => { const dx = to.x - p.x, dz = to.z - p.z, n = Math.hypot(dx, dz); return n <= d ? { ...to } : { x: p.x + (dx / n) * d, z: p.z + (dz / n) * d }; };
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Một nhịp của cư dân: theo lịch thì đi dạo, tới cửa, bước vào nhà hoặc bước ra. Hàm thuần trên `b` để kiểm thử được. */
export function stepBody(b: Body, npc: Npc, now: number, dt: number, plotOf: (place: string) => Plot | null): void {
  const slot = npcSlot(npc, now), want = plotOf(slot.place) ? slot.place : null, before = { x: b.x, z: b.z };
  const here = b.place ? plotOf(b.place) : null;
  if (b.where === "in") { if (want !== b.place) { b.where = here ? "exit" : "out"; if (here) Object.assign(b, insideOf(here)); } }
  else if (b.where === "exit") { Object.assign(b, toward(b, here!.door, WALK * dt)); if (b.x === here!.door.x && b.z === here!.door.z) { b.where = "out"; b.place = null; } }
  else if (b.where === "enter") { const to = insideOf(here!); Object.assign(b, toward(b, to, WALK * dt)); if (b.x === to.x && b.z === to.z) b.where = "in"; }
  else if (want) { const door = plotOf(want)!.door; Object.assign(b, stepToward(b, door, WALK * dt)); if (b.x === door.x && b.z === door.z) { b.where = "enter"; b.place = want; } }
  else Object.assign(b, stepToward(b, strollAt(npc.id, Math.floor((now - slot.since) / STROLL_MS) + Math.floor(slot.since / 1000)), WALK * dt));
  const mx = b.x - before.x, mz = b.z - before.z, moved = Math.hypot(mx, mz) > 1e-4;
  if (moved) b.face = Math.atan2(mx, mz);
  b.motion.current.run += ((moved ? 1 : 0) - b.motion.current.run) * Math.min(1, dt * 8);
}
export function spawnBody(npc: Npc, now: number, plotOf: (place: string) => Plot | null): Body {
  const slot = npcSlot(npc, now), plot = plotOf(slot.place), motion = { current: { run: 0, talk: false, wave: false } };
  if (plot && now - slot.since > 8_000) return { ...insideOf(plot), where: "in", place: slot.place, face: 0, motion };
  return { ...strollAt(npc.id, Math.floor((now - slot.since) / STROLL_MS) + Math.floor(slot.since / 1000)), where: "out", place: null, face: 0, motion };
}

/** Cư dân của thị trấn: có lịch riêng, ra vào các tòa nhà, dừng lại khi nói chuyện với Lucy. */
export function Folk({ bodies, plotOf, talk, lucy, speaking, weather, onMeet, hush }: { /** đang diễn tình huống: ai ở gần chỗ diễn thì tạm khuất */ hush?: RefObject<boolean>; bodies: RefObject<Bodies>; plotOf: (place: string) => Plot | null; /** đang nói chuyện với ai */ talk: RefObject<string | null>; lucy: RefObject<{ pos: Vec2 }>; speaking: RefObject<boolean>; weather: Weather; onMeet: (id: string) => void }) {
  const groups = useRef(new Map<string, Group>());
  useMemo(() => { const now = lifeNow(); for (const n of NPCS) if (!bodies.current.has(n.id)) bodies.current.set(n.id, spawnBody(n, now, plotOf)); }, [bodies, plotOf]);
  useFrame(({ camera }, raw) => {
    const now = lifeNow(), dt = Math.min(raw, 0.1);
    for (const n of NPCS) {
      const b = bodies.current.get(n.id)!, g = groups.current.get(n.id), m = b.motion.current;
      if (talk.current === n.id && b.where === "out") {
        b.face = Math.atan2(lucy.current.pos.x - b.x, lucy.current.pos.z - b.z);
        m.run *= 1 - Math.min(1, dt * 8); m.talk = speaking.current; m.wave = !speaking.current && Math.floor(now / 1000) % 6 === 0;
      } else { m.talk = false; m.wave = false; stepBody(b, n, now, dt, plotOf); }
      if (!g) continue;
      // đi sát ống kính thì tạm ẩn, kẻo choán hết màn hình
      g.visible = b.where !== "in" && !(hush?.current && onStage(b)) && Math.hypot(camera.position.x - b.x, camera.position.z - b.z) > 3.6;
      g.position.set(b.x, 0, b.z);
      g.rotation.y += turn(b.face - g.rotation.y) * Math.min(1, dt * 8);
    }
  });
  return <>{NPCS.map((n) => (
    <group key={n.id} ref={(g) => { if (g) groups.current.set(n.id, g); else groups.current.delete(n.id); }} onClick={(e) => { if (e.delta > 12 || bodies.current.get(n.id)?.where === "in") return; e.stopPropagation(); onMeet(n.id); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
      <Neighbor npc={n} motion={bodies.current.get(n.id)!.motion} umbrella={weather === "RAINY"} />
    </group>
  ))}</>;
}
