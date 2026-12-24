"use client";
import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { NPCS, npcSlot, type Npc, type Weather } from "@lucy/game-engine";
import { lifeNow } from "@/lib/use-life";
import { Animal, type AnimalMotion } from "./Animal";
import { insideOf, stepToward, strollAt, STROLL_MS, type Plot, type Vec2 } from "./layout";

const WALK = 2.6;
type Where = "in" | "enter" | "exit" | "out";
export interface Body extends Vec2 { where: Where; place: string | null; face: number; motion: { current: AnimalMotion } }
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
export function Folk({ bodies, plotOf, talk, lucy, speaking, weather, onMeet }: { bodies: RefObject<Bodies>; plotOf: (place: string) => Plot | null; /** đang nói chuyện với ai */ talk: RefObject<string | null>; lucy: RefObject<{ pos: Vec2 }>; speaking: RefObject<boolean>; weather: Weather; onMeet: (id: string) => void }) {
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
      g.visible = b.where !== "in" && Math.hypot(camera.position.x - b.x, camera.position.z - b.z) > 3.6;
      g.position.set(b.x, 0, b.z);
      g.rotation.y += turn(b.face - g.rotation.y) * Math.min(1, dt * 8);
    }
  });
  return <>{NPCS.map((n) => (
    <group key={n.id} ref={(g) => { if (g) groups.current.set(n.id, g); else groups.current.delete(n.id); }} onClick={(e) => { if (e.delta > 12 || bodies.current.get(n.id)?.where === "in") return; e.stopPropagation(); onMeet(n.id); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
      <Animal npc={n} motion={bodies.current.get(n.id)!.motion} umbrella={weather === "RAINY"} />
    </group>
  ))}</>;
}
