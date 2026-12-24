"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerspectiveCamera, Vector3, type Group } from "three";
import { t } from "@/i18n";
import type { WornItem } from "@/components/ui/Mascot";
import type { ZoneInfo } from "@/components/ZoneMap";
import { ICON } from "@/components/zone-icons";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { playSfx } from "@/lib/sfx";
import { markView3DFailed, setViewPref } from "@/lib/view3d";
import { LIFE_ACTS, npcById, NPCS, type LifeAct } from "@lucy/game-engine";
import { ApiError } from "@/lib/api";
import type { LifeWord } from "@/lib/life";
import { useLife } from "@/lib/use-life";
import { ClockChip, MOOD_ART } from "@/components/life/Bits";
import { Talk } from "@/components/life/Talk";
import { TownLife } from "@/components/life/TownLife";
import { WordPop } from "@/components/life/WordPop";
import { Umbrella } from "./Animal";
import { Building, DoorCtx, type PlotState } from "./Buildings";
import { Folk, type Bodies } from "./Folk";
import { Touch, TouchCtx, type TouchApi } from "./Touch";
import { DaySky, useDay, WeatherFx, type Day } from "./Weather";
import { Clouds, Island, Motes, Scatter, SkyIslands } from "./Env";
import { autoSpeed, BENCHES, byUnlock, clampToPlaza, followCam, insideOf, placePlots, plots, relMove, stepToward, TOWN_AT, walkBy, type Plot, type Vec2 } from "./layout";
import { Owl, Pet, type OwlMotion, type Pose } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, Disc, GEO, Ink, PerfGuard, startDpr, Tube } from "./parts";

interface Spot { id: string; name: string; plot: Plot; state: PlotState; lit: number; zone?: ZoneInfo; href?: string }
const stateOf = (z: ZoneInfo): PlotState => (z.lesson_count === 0 ? "soon" : z.unlocked ? "open" : "locked");
const START: Vec2 = { x: 0.8, z: 7.5 };
const NEAR = 4;
const SPEED = 8.5, JUMP = 9, GRAVITY = 23;
/** Nấm nhún: nhảy lên là bật cao hơn. */
const SHROOMS: Vec2[] = [{ x: 8.2, z: 3.4 }, { x: -7.6, z: -5 }, { x: -5.4, z: 9.2 }];
/** Nhớ chỗ đứng và góc nhìn để học xong quay lại vẫn ở trước tòa nhà vừa vào. */
let last: { pos: Vec2; yaw: number; /** tòa nhà vừa vào: lúc quay lại Lucy bước từ trong đó ra */ from: string | null } = { pos: START, yaw: 0, from: null };
/** Để yên chừng này giây thì Lucy tự tìm việc làm. */
const IDLE_AFTER = 13;
const IDLE_ACTS: { act: string; pose: Pose }[] = [{ act: "SIT", pose: "sit" }, { act: "DANCE", pose: "dance" }, { act: "SING", pose: "sing" }];

/** Điều khiển trong cảnh; ghi thẳng vào ref để không render lại React mỗi khung hình. */
interface Ctl { pos: Vec2; y: number; vy: number; face: number; target: Vec2 | null; speed: number; keys: Set<string>; stick: Vec2; onArrive: (() => void) | null; yaw: number; pitch: number; dist: number; drag: { id: number; x: number; y: number } | null; /** đang bước qua cửa */ through: { to: Vec2; then: (() => void) | null } | null; idle: number; pose: Pose; /** nhìn về phía này khi đứng yên */ gaze: (() => Vec2 | null) | null }

const KEYS: Record<string, [number, number]> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function Player({ ctl, equipped, spots, sfx, rain, speaking, onNear, onIdle, onDo }: { ctl: RefObject<Ctl>; equipped: WornItem[]; spots: Spot[]; sfx: boolean; rain: boolean; speaking: RefObject<boolean>; onNear: (id: string | null) => void; onIdle: () => void; /** vừa bắt đầu một động tác: đi, nhảy, mở cửa */ onDo: (word: string) => void }) {
  const act = useRef<string | null>(null), closer = useRef(1);
  const hero = useRef<Group>(null), pet = useRef<Group>(null), mark = useRef<Group>(null), shade = useRef<Group>(null);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" });
  const near = useRef<string | null>(null);
  const look = useRef(new Vector3(ctl.current.pos.x, 1.6, ctl.current.pos.z));
  const petPos = useRef<Vec2>({ x: ctl.current.pos.x + 1, z: ctl.current.pos.z + 0.6 });
  const { camera, size } = useThree();
  const first = useRef(true);
  const portrait = size.width / size.height < 1;
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = portrait ? 62 : 50;
    // HUD dưới che bớt cảnh: đẩy khung hình lên để Lucy đứng giữa phần còn nhìn thấy
    camera.setViewOffset(size.width, size.height, 0, size.height * (portrait ? 0.23 : 0.14), size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size, portrait]);
  useFrame((st, raw) => {
    const c = ctl.current, dt = Math.min(raw, 0.1);
    let kx = c.stick.x, kz = c.stick.z;
    for (const k of c.keys) { const d = KEYS[k]; if (d) { kx += d[0]; kz += d[1]; } }
    const before = c.pos, n = Math.hypot(kx, kz);
    if (n > 0.12 || c.target || c.y > 0 || c.through) { c.idle = 0; if (n > 0.12) c.pose = null; } else if ((c.idle += dt) > IDLE_AFTER) { c.idle = 0; onIdle(); }
    if (c.through) {
      const q = c.through, dx = q.to.x - c.pos.x, dz = q.to.z - c.pos.z, d = Math.hypot(dx, dz), step = Math.min(d, 6 * dt);
      if (d > 0.02) c.pos = { x: c.pos.x + (dx / d) * step, z: c.pos.z + (dz / d) * step }; else { c.through = null; q.then?.(); }
    } else if (n > 0.12) {
      c.target = null; c.onArrive = null;
      const v = SPEED * Math.min(1, n), m = relMove(kx / n, kz / n, c.yaw);
      c.pos = walkBy(c.pos, m, v * dt);
    } else if (c.target) {
      c.pos = stepToward(c.pos, c.target, c.speed * dt);
      if (Math.hypot(c.target.x - c.pos.x, c.target.z - c.pos.z) < 0.05) { const cb = c.onArrive; c.target = null; c.onArrive = null; cb?.(); }
    }
    const mx = c.pos.x - before.x, mz = c.pos.z - before.z, moved = Math.hypot(mx, mz) > 1e-4;
    const doing = c.through ? "open" : c.y > 0 ? "jump" : moved ? "walk" : null;
    if (doing !== act.current) { act.current = doing; if (doing) onDo(doing); }
    if (moved) c.face = Math.atan2(mx, mz);
    else { const g = c.gaze?.(); if (g) c.face = Math.atan2(g.x - c.pos.x, g.z - c.pos.z); }
    motion.current.pose = c.pose; motion.current.talk = speaking.current;
    // đi tự động: camera từ từ vòng ra sau lưng để nhìn thấy nơi đang tới
    // đang nói chuyện: camera vòng sang bên để thấy cả hai, người đối diện ở bên trái (bảng hội thoại ở bên phải)
    const facing = !moved && !c.target && !!c.gaze?.();
    if (facing && !c.drag) c.yaw += wrap(c.face + Math.PI - 1.1 - c.yaw) * Math.min(1, dt * 2.4);
    closer.current += ((facing ? 0.78 : 1) - closer.current) * Math.min(1, dt * 2.4);
    if (moved && c.target && !c.drag) c.yaw += wrap(c.face + Math.PI - c.yaw) * Math.min(1, dt * 2.4);
    if (c.y > 0 || c.vy > 0) {
      c.vy -= GRAVITY * dt; c.y += c.vy * dt;
      if (c.y <= 0) {
        const onShroom = SHROOMS.some((m) => Math.hypot(m.x - c.pos.x, m.z - c.pos.z) < 1.3);
        c.y = 0; c.vy = onShroom ? 14 : 0;
        if (onShroom) playSfx("star", sfx);
      }
    }
    const air = c.y > 0.05;
    motion.current.air = air;
    motion.current.run += ((moved && !air ? 1 : 0) - motion.current.run) * Math.min(1, dt * 12);
    if (!c.through) last = { ...last, pos: c.pos, yaw: c.yaw };
    if (hero.current) {
      hero.current.visible = Math.hypot(c.pos.x, c.pos.z) < 19.6;
      hero.current.position.set(c.pos.x, c.y, c.pos.z);
      hero.current.rotation.y += wrap(c.face - hero.current.rotation.y) * Math.min(1, dt * 12);
    }
    if (shade.current) { shade.current.position.set(c.pos.x, 0, c.pos.z); shade.current.scale.setScalar(Math.max(0.4, 1 - c.y * 0.12)); }
    if (pet.current) {
      const p = petPos.current, dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > 1.3) { const k = Math.min(1, dt * 4) * ((d - 1.3) / d); p.x += dx * k; p.z += dz * k; pet.current.rotation.y = Math.atan2(dx, dz); }
      pet.current.position.set(p.x, 0, p.z);
    }
    if (mark.current) {
      mark.current.visible = !!c.target;
      if (c.target) { mark.current.position.set(c.target.x, 0.06, c.target.z); mark.current.scale.setScalar(1 + Math.sin(st.clock.elapsedTime * 8) * 0.15); }
    }
    const k = first.current ? 1 : 1 - Math.exp(-7 * dt), cam = followCam(c.pos, c.yaw, c.pitch, c.dist * closer.current * (portrait ? 1.15 : 1));
    first.current = false;
    camera.position.set(camera.position.x + (cam.x - camera.position.x) * k, camera.position.y + (cam.y + c.y * 0.4 - camera.position.y) * k, camera.position.z + (cam.z - camera.position.z) * k);
    // nhìn quá Lucy một đoạn để thấy phố và trời phía trước
    look.current.x += (c.pos.x - Math.sin(c.yaw) * 5 - look.current.x) * k; look.current.z += (c.pos.z - Math.cos(c.yaw) * 5 - look.current.z) * k; look.current.y += (2.7 + c.y * 0.6 - look.current.y) * k;
    camera.lookAt(look.current);
    let best: string | null = null, bd = NEAR;
    for (const s of spots) { const d = Math.hypot(s.plot.door.x - c.pos.x, s.plot.door.z - c.pos.z); if (d < bd) { bd = d; best = s.id; } }
    if (best !== near.current) { near.current = best; onNear(best); }
  });
  return (
    <>
      <group ref={shade}><Blob r={0.75} /></group>
      <group ref={hero} position={[ctl.current.pos.x, 0, ctl.current.pos.z]} rotation={[0, ctl.current.face, 0]}><Owl motion={motion} items={equipped} />{rain && <Umbrella c="#ffd35c" />}</group>
      <group ref={pet}><Pet items={equipped} /></group>
      <group ref={mark} visible={false}><Disc c="#ffd35c" glow={0.6} s={0.9} opacity={0.65} /></group>
    </>
  );
}

/** Đặt nhãn HTML lên đầu tòa nhà: chữ luôn nét ở mọi độ phân giải. Chỉ trang trí, nút thật nằm ở thanh dưới. */
function LabelSync({ spots, els, bodies }: { spots: Spot[]; els: RefObject<Map<string, HTMLElement>>; bodies: RefObject<Bodies> }) {
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const s of spots) {
      const el = els.current.get(s.id);
      if (!el) continue;
      v.set(s.plot.x * 0.95, 5.2, s.plot.z * 0.95).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${Math.max(110, ((1 - v.y) / 2) * size.height)}px)`;
    }
    for (const [id, b] of bodies.current) {
      const el = els.current.get(id);
      if (!el) continue;
      v.set(b.x, 2.5, b.z); const far = v.distanceTo(camera.position); v.project(camera);
      const on = b.where !== "in" && far < 24 && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
    }
  });
  return null;
}

/** Mở cửa tòa nhà khi có người (Lucy hoặc cư dân) đang bước qua. */
function DoorDriver({ spots, doorOf, bodies, ctl }: { spots: Spot[]; doorOf: (id: string) => { open: number }; bodies: RefObject<Bodies>; ctl: RefObject<Ctl> }) {
  useFrame(() => {
    const c = ctl.current, going = c.through || c.onArrive;
    for (const s of spots) {
      const near = (p: Vec2, r: number) => Math.hypot(p.x - s.plot.door.x, p.z - s.plot.door.z) < r || Math.hypot(p.x - s.plot.x * 0.95, p.z - s.plot.z * 0.95) < r;
      let open = !!going && near(c.pos, 2.2);
      if (!open) for (const b of bodies.current.values()) if ((b.where === "enter" || b.where === "exit") && b.place === s.id) { open = true; break; }
      doorOf(s.id).open = open ? 1 : 0;
    }
  });
  return null;
}

/** Rừng và hoa trên đảo: InstancedMesh nên cả rừng chỉ tốn vài lệnh vẽ. */
function Nature() {
  const { trunks, green, pink, petals, hearts } = useMemo(() => {
    // góc vàng: rải đều mà không cần số ngẫu nhiên
    const trees = Array.from({ length: 80 }, (_, i) => { const a = i * 2.399963, r = 26.5 + ((i * 7) % 15); return { x: Math.sin(a) * r, z: -Math.cos(a) * r, s: 0.9 + ((i * 13) % 10) / 10, k: i }; });
    const crown = (f: (i: number) => boolean) => trees.filter((p) => f(p.k)).flatMap((p) => [
      { p: [p.x, 2.5 * p.s, p.z] as [number, number, number], s: [2.5 * p.s, 2.7 * p.s, 2.5 * p.s] as [number, number, number] },
      { p: [p.x + 0.7 * p.s, 2 * p.s, p.z + 0.5 * p.s] as [number, number, number], s: [1.6 * p.s, 1.5 * p.s, 1.6 * p.s] as [number, number, number] },
    ]);
    const flowers = Array.from({ length: 120 }, (_, i) => { const a = i * 2.399963 + 1, r = 17.2 + ((i * 5) % 22) + (i % 3) * 0.4; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; });
    return {
      trunks: trees.map((p) => ({ p: [p.x, 0.7 * p.s, p.z] as [number, number, number], s: [0.45 * p.s, 1.4 * p.s, 0.45 * p.s] as [number, number, number] })),
      green: crown((i) => i % 4 !== 0), pink: crown((i) => i % 4 === 0),
      petals: flowers.map((f) => ({ p: [f.x, 0.16, f.z] as [number, number, number], s: [0.42, 0.14, 0.42] as [number, number, number] })),
      hearts: flowers.map((f) => ({ p: [f.x, 0.23, f.z] as [number, number, number], s: [0.17, 0.14, 0.17] as [number, number, number] })),
    };
  }, []);
  return <><Touch w="tree"><Scatter geo="TUBE" color="#8a5a34" items={trunks} /><Scatter geo="BALL" color="#4fae63" items={green} /><Scatter geo="BALL" color="#ff9fc0" items={pink} /></Touch><Touch w="flower"><Scatter geo="BALL" color="#ffffff" items={petals} /><Scatter geo="BALL" color="#ffd45c" items={hearts} /></Touch></>;
}

/** Lửa trại chuỗi ngày: học càng nhiều ngày liên tiếp lửa càng to; đứt chuỗi thì chỉ còn củi. */
function Campfire({ streak }: { streak: number }) {
  const ref = useRef<Group>(null), size = streak > 0 ? Math.min(1.7, 0.7 + streak * 0.06) : 0;
  useFrame((st) => { const e = st.clock.elapsedTime; ref.current?.scale.set(size * (1 + Math.sin(e * 9) * 0.05), size * (1 + Math.sin(e * 13) * 0.12), size); });
  return (
    <group position={[6.4, 0, -6.6]}>
      <Blob r={1.3} />
      <Ink>{Array.from({ length: 8 }, (_, i) => <Ball key={i} c="#9aa1b8" s={0.5} position={[Math.sin(i * 0.785) * 1.1, 0.15, Math.cos(i * 0.785) * 1.1]} />)}{[0, 1.05, 2.1].map((r) => <Tube key={r} c="#8a5527" s={[0.24, 1.5, 0.24]} rotation={[0, r, Math.PI / 2]} position={[0, 0.2, 0]} />)}</Ink>
      {size > 0 && <group ref={ref} position={[0, 0.25, 0]}><Cone c="#ff7a2e" glow={0.9} s={[0.95, 1.7, 0.95]} position={[0, 0.8, 0]} /><Cone c="#ffd45c" glow={1} s={[0.55, 1.05, 0.55]} position={[0, 0.55, 0.22]} /></group>}
    </group>
  );
}

function Balloon() {
  const ref = useRef<Group>(null);
  useFrame((st) => { const a = st.clock.elapsedTime * 0.05; ref.current?.position.set(Math.sin(a) * 30, 15 + Math.sin(a * 9) * 1.2, -Math.cos(a) * 30); });
  return <group ref={ref}><Ink w={0.1}><Ball c="#ff6aa8" s={[4.4, 5, 4.4]} /><Tube c="#ffd45c" s={[4.45, 0.7, 4.45]} /><Cone c="#e2447f" s={[2.2, 1.6, 2.2]} rotation={[Math.PI, 0, 0]} position={[0, -2.6, 0]} /><Box c="#a86f3a" s={[1.1, 0.8, 1.1]} position={[0, -4.3, 0]} /></Ink></group>;
}

/** Chim đậu và bay vòng trên quảng trường. */
function Birds() {
  const refs = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => refs.current.forEach((g, i) => { if (!g) return; const e = clock.elapsedTime * (0.35 + i * 0.05) + i * 2.1, r = 7 + i * 2.4; g.position.set(Math.sin(e) * r, 5.4 + i * 0.7 + Math.sin(e * 3) * 0.4, Math.cos(e) * r); g.rotation.y = e + Math.PI / 2; g.children[0]!.rotation.z = Math.sin(clock.elapsedTime * 12 + i) * 0.7; g.children[1]!.rotation.z = -Math.sin(clock.elapsedTime * 12 + i) * 0.7; }));
  return <Touch w="bird">{["#4db8ff", "#ff8fb4", "#ffd35c"].map((c, i) => <group key={c} ref={(g) => { refs.current[i] = g; }}>{[1, -1].map((d) => <group key={d}><Box c={c} s={[0.6, 0.05, 0.32]} position={[d * 0.36, 0.05, 0]} /></group>)}<Ink w={0.04}><Ball c={c} s={[0.36, 0.34, 0.56]} /><Ball c={c} s={0.28} position={[0, 0.16, 0.3]} /><Cone c="#ffb52e" s={[0.1, 0.18, 0.1]} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.15, 0.5]} /></Ink></group>)}</Touch>;
}
/** Vật nhỏ ngoài phố để chạm: chong chóng (gió), bảng đường, nhà nhỏ, bụi cỏ, ô dựng, vũng mưa, sao đêm. */
function Curios({ day }: { day: Day }) {
  const vane = useRef<Group>(null), windy = day.weather === "WINDY";
  useFrame((_, dt) => { if (vane.current) vane.current.rotation.z -= dt * (windy ? 9 : 2); });
  const at = (w: string): [number, number, number] => [TOWN_AT[w]!.x, 0, TOWN_AT[w]!.z];
  return (
    <>
      <group position={at("wind")}><Touch w="wind" dot={3.5}><Blob r={0.4} /><Ink w={0.04}><Box c="#ffffff" s={[0.12, 2.4, 0.12]} position={[0, 1.2, 0]} /></Ink><group ref={vane} position={[0, 2.4, 0.14]}>{["#ff5a70", "#ffc93a", "#42a8ee", "#5fca70"].map((c, i) => <group key={c} rotation={[0, 0, (i * Math.PI) / 2]}><Cone c={c} s={[0.5, 0.95, 0.1]} position={[0.12, 0.48, 0]} /></group>)}<Ball c="#ffffff" s={0.2} position={[0, 0, 0.08]} /></group></Touch></group>
      <group position={at("road")} rotation={[0, 0.5, 0]}><Touch w="road" dot={2.7}><Blob r={0.4} /><Ink w={0.04}><Tube c="#5a6080" s={[0.12, 2, 0.12]} position={[0, 1, 0]} /><Box c="#2f9c57" s={[1.5, 0.5, 0.1]} position={[0.2, 1.9, 0]} /><Cone c="#2f9c57" s={[0.5, 0.45, 0.1]} rotation={[0, 0, -Math.PI / 2]} position={[1.15, 1.9, 0]} /></Ink>{[-0.25, 0.1, 0.45].map((x) => <Box key={x} c="#ffffff" s={[0.22, 0.08, 0.12]} position={[x, 1.9, 0]} />)}</Touch></group>
      <group position={at("house")} rotation={[0, 2.5, 0]}><Blob r={1} /><Touch w="house" dot={2.3}><Ink w={0.05}><Box c="#ff8b5a" s={[1.4, 1.05, 1.3]} position={[0, 0.53, 0]} /><Box c="#8a2f6b" s={[1.1, 0.12, 1.6]} position={[-0.42, 1.36, 0]} rotation={[0, 0, 0.75]} /><Box c="#8a2f6b" s={[1.1, 0.12, 1.6]} position={[0.42, 1.36, 0]} rotation={[0, 0, -0.75]} /></Ink></Touch><Touch w="door" dot={[0, 0.95, 0.75]}><Box c="#5a3a86" s={[0.6, 0.8, 0.08]} position={[0, 0.4, 0.68]} /><Ball c="#ffd45c" s={0.1} position={[0.18, 0.42, 0.74]} /></Touch></group>
      <group position={at("grass")}><Touch w="grass" dot={1.15}>{Array.from({ length: 9 }, (_, i) => <Cone key={i} c={i % 2 ? "#4fb35c" : "#6fce6a"} s={[0.2, 0.7 + (i % 3) * 0.2, 0.2]} position={[Math.sin(i * 2.4) * 0.6, 0.35, Math.cos(i * 2.4) * 0.45]} rotation={[Math.cos(i) * 0.25, 0, -Math.sin(i * 2.4) * 0.3]} />)}</Touch></group>
      <group position={at("umbrella")}><Touch w="umbrella" dot={3.4}><Blob r={1.2} /><group position={[-0.2, 0.2, 0]}><Umbrella c="#ff5a70" /></group><Tube c="#5a6080" s={[0.5, 0.2, 0.5]} position={[0.22, 0.1, 0.1]} /></Touch></group>
      {day.weather === "RAINY" && <group position={at("rain")}><Touch w="rain" dot={0.5}>{[[0, 0, 2.2], [1.1, 0.5, 1.2], [-1, 0.6, 1]].map(([x, z, s]) => <Disc key={x} c="#8fc4e8" opacity={0.75} s={s!} position={[x!, 0.03, z!]} />)}</Touch></group>}
      {day.night && <Touch w="star">{Array.from({ length: 7 }, (_, i) => <Ball key={i} c="#fff3b0" glow={1} s={0.5 + (i % 3) * 0.2} position={[-24 + i * 8, 17 + ((i * 5) % 6), -34]} />)}</Touch>}
    </>
  );
}
const Bench = () => <><Blob r={1.1} /><Ink w={0.04}>{[-0.24, 0, 0.24].map((z) => <Box key={z} c="#c98650" s={[2.1, 0.09, 0.2]} position={[0, 0.5, z]} />)}{[0.8, 1.05].map((y) => <Box key={y} c="#c98650" s={[2.1, 0.2, 0.08]} position={[0, y, -0.36]} />)}{[-0.85, 0.85].map((x) => <Box key={x} c="#4a5478" s={[0.12, 0.5, 0.6]} position={[x, 0.25, 0]} />)}</Ink></>;

function Plaza({ spots, day, streak }: { spots: Spot[]; day: Day; streak: number }) {
  const night = day.night;
  const water = useRef<Group>(null);
  useFrame((st) => { if (water.current) water.current.scale.y = 1 + Math.sin(st.clock.elapsedTime * 5) * 0.08; });
  return (
    <>
      <Island r={44} />
      <Disc c="#ead9ae" s={29} position={[0, 0.005, 0]} />
      <Disc c="#f7ecd0" s={14} position={[0, 0.012, 0]} />
      {spots.map((s) => <Box key={s.id} c="#ead9ae" s={[2.6, 0.02, 6]} position={[s.plot.x * 0.74, -0.004, s.plot.z * 0.74]} rotation={[0, s.plot.ry, 0]} />)}
      <Blob r={3} />
      <Touch w="fountain" dot={3.9}><Ink w={0.07}>
        <Tube c="#b9c3dd" s={[5, 0.6, 5]} position={[0, 0.3, 0]} />
        <Tube c="#5cc8f2" glow={0.15} s={[4.4, 0.1, 4.4]} position={[0, 0.6, 0]} />
        <Tube c="#dfe5f5" s={[0.7, 2, 0.7]} position={[0, 1.1, 0]} />
        <Tube c="#b9c3dd" s={[2, 0.24, 2]} position={[0, 2.1, 0]} />
      </Ink></Touch>
      <Touch w="water"><group ref={water} position={[0, 2.2, 0]}><Cone c="#bdeeff" glow={0.2} opacity={0.8} s={[1.1, 1.2, 1.1]} position={[0, 0.6, 0]} /></group></Touch>
      <Touch w="bench">{BENCHES.map((b) => <group key={b.x} position={[b.x, 0, b.z]} rotation={[0, b.ry, 0]}><Bench /></group>)}</Touch>
      <Birds /><Curios day={day} />
      <Touch w="lamp">{[0.35, 1.4, 2.4, 3.9, 4.9, 5.9].map((a) => <group key={a} position={[Math.sin(a) * 11, 0, -Math.cos(a) * 11]}><Tube c="#4a5478" s={[0.16, 3, 0.16]} position={[0, 1.5, 0]} /><Ball c="#ffe9a8" glow={night ? 1 : 0.3} s={0.6} position={[0, 3.2, 0]} />{night && <Disc c="#ffe9a8" glow={0.6} opacity={0.18} s={5} position={[0, 0.02, 0]} />}</group>)}</Touch>
      <Touch w="mushroom">{SHROOMS.map((m) => <group key={m.x} position={[m.x, 0, m.z]}><Blob r={1.2} /><Ink><Tube c="#fff1dc" s={[0.8, 0.7, 0.8]} position={[0, 0.3, 0]} /><Ball c="#ff5a70" s={[2.2, 1, 2.2]} position={[0, 0.62, 0]} /></Ink>{[[0.5, 0.4], [-0.6, 0.2], [0, -0.6]].map(([x, z]) => <Ball key={x} c="#ffffff" s={[0.4, 0.2, 0.4]} position={[x!, 0.98, z!]} />)}</group>)}</Touch>
      <Touch w="fire"><Campfire streak={streak} /></Touch>
    </>
  );
}

/** Cần gạt cảm ứng (chỉ hiện ở máy dùng ngón tay). Chạm tòa nhà hoặc bấm nút vùng vẫn đi được nên đây chỉ là cách điều khiển thêm. */
function Stick({ ctl }: { ctl: RefObject<Ctl> }) {
  const knob = useRef<HTMLSpanElement>(null), id = useRef<number | null>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, z = (e.clientY - r.top - R) / R;
    const n = Math.hypot(x, z);
    if (n > 1) { x /= n; z /= n; }
    ctl.current.stick = { x, z };
    if (knob.current) knob.current.style.transform = `translate(${x * R * 0.6}px, ${z * R * 0.6}px)`;
  };
  const end = () => { id.current = null; ctl.current.stick = { x: 0, z: 0 }; if (knob.current) knob.current.style.transform = ""; };
  return <div className="town-stick" aria-hidden onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><span ref={knob} /></div>;
}

export interface TownProps { zones: ZoneInfo[]; busy: boolean; current?: string | null; equipped: WornItem[]; streak: number; arcade: boolean; shop: boolean; sfx: boolean; /** thẻ người chơi nổi ở góc trên */ top: ReactNode; /** nút chơi ở thanh dưới */ action: ReactNode }

/**
 * Thế giới Lucy: một hòn đảo 3D phủ kín màn hình, là màn chính của game. Mỗi vùng học, cửa hàng, nhà Lucy và khu trò chơi là một tòa nhà.
 * Chạm mặt đất để đi, chạm tòa nhà (hoặc nút vùng) để tới và vào; kéo để xoay camera; WASD/mũi tên, Space để nhảy, Enter để vào.
 * Chỉ là lớp hiển thị: bài học vẫn do server chọn và chấm.
 */
export default function Town({ zones, busy, current, equipped, streak, arcade, shop, sfx, top, action }: TownProps) {
  const router = useRouter();
  const day = useDay(), night = day.night, life = useLife();
  const zoneSpots = useMemo<Spot[]>(() => {
    const sorted = byUnlock(zones), ps = plots(sorted.length);
    return sorted.map((zone, i) => ({ id: zone.zone_id, name: zone.name_vi, zone, plot: ps[i]!, state: stateOf(zone), lit: zone.lesson_count ? (zone.played ?? 0) / zone.lesson_count : 0 }));
  }, [zones]);
  const spots = useMemo<Spot[]>(() => {
    const [a, b, c] = placePlots();
    return [...zoneSpots,
      ...(shop ? [{ id: "@SHOP", name: t("nav.shop"), plot: a!, state: "open" as const, lit: 1, href: "/shop" }] : []),
      { id: "@HOUSE", name: t("world.house"), plot: b!, state: "open", lit: 1, href: "/house" },
      ...(arcade ? [{ id: "@ARCADE", name: t("nav.arcade"), plot: c!, state: "open" as const, lit: 1, href: "/arcade" }] : [])];
  }, [zoneSpots, shop, arcade]);
  const back = useRef(spots.find((s) => s.id === last.from)?.plot ?? null).current;
  const ctl = useRef<Ctl>({ through: back ? { to: back.door, then: null } : null, idle: 0, pose: null, gaze: null, pos: back ? insideOf(back) : last.pos, y: 0, vy: 0, face: last.yaw + Math.PI, target: null, speed: SPEED, keys: new Set(), stick: { x: 0, z: 0 }, onArrive: null, yaw: last.yaw, pitch: 0.24, dist: 12.5, drag: null });
  const els = useRef(new Map<string, HTMLElement>());
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [going, setGoing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [verb, setVerb] = useState<LifeWord | null>(null), verbOff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDo = (w: string) => { const x = life.words.get(w); if (!x || panel || word) return; setVerb(x); if (verbOff.current) clearTimeout(verbOff.current); verbOff.current = setTimeout(() => setVerb(null), 2_600); };
  const [slow, setSlow] = useState(false);
  const [panel, setPanel] = useState<"life" | { npc: string; near: boolean } | null>(null), [word, setWord] = useState<{ w: LifeWord; title?: string } | null>(null), [doing, setDoing] = useState<string | null>(null), [idle, setIdle] = useState<LifeAct | null>(null);
  const bodies = useRef<Bodies>(new Map()), talkTo = useRef<string | null>(null), speaking = useRef(false), lucySpeaks = useRef(false), rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const plotOf = useCallback((place: string) => (place === "PLAZA" ? null : spots.find((s) => s.id === place)?.plot ?? null), [spots]);
  const doors = useRef(new Map<string, { open: number }>()), doorOf = (id: string) => { let d = doors.current.get(id); if (!d) doors.current.set(id, (d = { open: 0 })); return d; };
  useEffect(() => { last = { ...last, from: null }; return () => { if (rest.current) clearTimeout(rest.current); if (verbOff.current) clearTimeout(verbOff.current); document.body.style.cursor = ""; }; }, []);

  const cancelTrip = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; ctl.current.onArrive = null; setGoing(null); }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // con lăn: phóng to/thu nhỏ (cần passive: false nên không gắn qua React)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); ctl.current.dist = Math.max(7, Math.min(19, ctl.current.dist + e.deltaY * 0.01)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const walk = useCallback((to: Vec2, onArrive: (() => void) | null = null) => {
    const c = ctl.current, target = clampToPlaza(to);
    c.target = target; c.onArrive = onArrive;
    c.speed = onArrive ? autoSpeed(Math.hypot(target.x - c.pos.x, target.z - c.pos.z)) : SPEED;
  }, []);
  const visit = useCallback((s: Spot) => {
    if (busy) return;
    cancelTrip();
    setNote(""); setGoing(s.name);
    setPanel(null); setIdle(null); talkTo.current = null; ctl.current.gaze = null; ctl.current.pose = null;
    let gone = false;
    const go = () => { if (gone) return; gone = true; cancelTrip(); last = { ...last, from: s.id }; router.push(s.href ?? `/zone/${s.id}`); };
    // tới cửa: cửa mở, Lucy bước hẳn vào trong rồi mới chuyển cảnh
    walk(s.plot.door, () => { ctl.current.through = { to: insideOf(s.plot), then: go }; });
    timer.current = setTimeout(go, 3_500); // tab đang ẩn (ngừng vẽ) hoặc máy quá chậm vẫn vào được
  }, [busy, cancelTrip, router, walk]);
  const jump = useCallback(() => { const c = ctl.current; if (c.y > 0 || c.vy > 0) return; c.vy = JUMP; playSfx("whoosh", sfx); }, [sfx]);

  /** Đứng yên trong một dáng vài giây rồi thôi. */
  const hold = useCallback((pose: Pose, ms: number) => { const c = ctl.current; c.pose = pose; c.idle = 0; if (rest.current) clearTimeout(rest.current); rest.current = setTimeout(() => { if (c.pose === pose) c.pose = null; setIdle(null); }, ms); }, []);
  const strike = useCallback((pose: Pose, ms: number) => { if (pose !== "sit") return hold(pose, ms); const b = BENCHES[0]!; walk({ x: b.x * 0.93, z: b.z * 0.93 }, () => { ctl.current.face = b.ry; hold("sit", ms); }); }, [hold, walk]);
  /** Chạm một vật: Lucy đi lại gần, thẻ từ hiện ra và được ghi vào lịch ôn. */
  const learn = useCallback((w: string, move = true, title?: string) => { const x = life.words.get(w); if (!x) return; setWord({ w: x, title }); life.touch("TOWN", w); ctl.current.pose = null; const to = TOWN_AT[w]; if (move && to && !going) walk(to); }, [life, walk, going]);
  const touch = useMemo<TouchApi>(() => ({ hit: () => {}, at: new Map() }), []);
  touch.hit = (w) => { if (!busy) learn(w); };
  const meet = useCallback((id: string) => {
    const b = bodies.current.get(id), c = ctl.current;
    if (busy || !b) return;
    cancelTrip(); setWord(null); setIdle(null); talkTo.current = id; setPanel({ npc: id, near: false });
    c.gaze = () => { const q = bodies.current.get(id); return q && q.where !== "in" ? q : null; };
    const open = () => setPanel((p) => (p && p !== "life" && p.npc === id ? { npc: id, near: true } : p));
    if (b.where === "in") return open();
    const dx = c.pos.x - b.x, dz = c.pos.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (d > 2.4) walk({ x: b.x + (dx / d) * 2, z: b.z + (dz / d) * 2 }, open); else open();
    setTimeout(open, 3_000); // máy chậm hoặc tab ẩn vẫn nói chuyện được
  }, [busy, cancelTrip, walk]);
  const closePanel = useCallback(() => { setPanel(null); talkTo.current = null; ctl.current.gaze = null; speaking.current = false; lucySpeaks.current = false; box.current?.focus({ preventScroll: true }); }, []);
  const doAct = useCallback(async (a: LifeAct) => {
    setDoing(a.id); setNote("");
    strike(a.id === "SIT" ? "sit" : a.id === "SING" ? "sing" : "dance", 6_000);
    const w = life.words.get(a.words[0]!);
    if (w) setWord({ w, title: t("life.doing", { act: t(`life.act.${a.id}`) }) });
    try { await life.act(a.id); } catch (e) { setNote(e instanceof ApiError ? e.message : t("common.network_error")); } finally { setDoing(null); }
  }, [life, strike]);
  const idles = useRef(0);
  const onIdle = () => { if (panel || word || busy || going || !life.on) return; const n = IDLE_ACTS[idles.current++ % IDLE_ACTS.length]!; setIdle(LIFE_ACTS.find((a) => a.id === n.act)!); strike(n.pose, 9_000); };
  const nearSpot = spots.find((s) => s.id === near);
  const enter = nearSpot && !going ? nearSpot : null;
  const tapGround = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 10 || busy) return; cancelTrip(); setNote(""); setIdle(null); ctl.current.pose = null; walk({ x: e.point.x, z: e.point.z }); };
  const onKey = (e: { key: string; target: EventTarget | null; preventDefault: () => void }) => {
    const k = e.key.toLowerCase(), el = e.target as Element | null;
    // phím đi: nhận dù tiêu điểm đang ở nút/liên kết nào (chúng không dùng WASD/mũi tên), trừ ô nhập và hộp thoại
    if (k in KEYS) {
      if (el?.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
       e.preventDefault(); if (going) cancelTrip(); setIdle(null); ctl.current.keys.add(k); return; }
    if (el !== box.current && el !== document.body) return; // Space/Enter thuộc về nút đang có tiêu điểm
    if (e.key === " ") { e.preventDefault(); jump(); }
    else if (e.key === "Enter" && enter) { e.preventDefault(); visit(enter); }
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  // nghe ở window để vừa vào game là đi được ngay, không phải bấm vào khung cảnh trước
  useEffect(() => {
    const keys = ctl.current.keys;
    const down = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keyRef.current(e); };
    const up = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); }, blur = () => keys.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);
  const drag = (e: React.PointerEvent) => {
    const c = ctl.current, d = c.drag;
    if (!d || d.id !== e.pointerId) return;
    c.yaw -= (e.clientX - d.x) * 0.006; c.pitch = Math.max(0.08, Math.min(1.1, c.pitch + (e.clientY - d.y) * 0.004));
    d.x = e.clientX; d.y = e.clientY;
  };
  const dragEnd = () => { ctl.current.drag = null; };
  const zc = (s: Spot) => ({ ["--zc" as string]: s.zone ? `var(--zone-${s.id.toLowerCase()}, var(--violet))` : "var(--warn)" });

  return (
    <section className="town" aria-labelledby="zones-h">
      <div ref={box} className="town-view" tabIndex={0} role="group" aria-label={t("world.canvas")} aria-describedby="town-hint"
        onPointerDown={(e) => { ctl.current.drag ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; }} onPointerMove={drag} onPointerUp={dragEnd} onPointerCancel={dragEnd} onPointerLeave={dragEnd}>
        <Canvas flat dpr={startDpr()} camera={{ fov: 46, near: 0.5, far: 150 }} gl={{ antialias: true, powerPreference: "high-performance" }} aria-hidden>
          <TouchCtx.Provider value={life.on ? touch : null}>
          <DaySky day={day} />
          <group dispose={null}>
            <WeatherFx weather={day.weather} />
            <DoorDriver spots={spots} doorOf={doorOf} bodies={bodies} ctl={ctl} />
            {life.on && <Folk bodies={bodies} plotOf={plotOf} talk={talkTo} lucy={ctl} speaking={speaking} weather={day.weather} onMeet={meet} />}
            <mesh geometry={GEO.DISC} scale={88} visible={false} onClick={tapGround} />
            <Plaza spots={spots} day={day} streak={streak} />
            <Nature />
            <Touch w="cloud"><Clouds night={night} /></Touch><Touch w="island"><SkyIslands night={night} /></Touch><Touch w="balloon"><Balloon /></Touch>
            <Motes n={night ? 60 : 30} color={night ? "#d8ff9a" : "#fffbe0"} />
            {spots.map((s) => (
              <group key={s.id} position={[s.plot.x, 0, s.plot.z]} rotation={[0, s.plot.ry, 0]} onClick={(e) => { if (e.delta > 10) return; e.stopPropagation(); visit(s); }}
                onPointerOver={() => { if (box.current) box.current.style.cursor = "pointer"; }} onPointerOut={() => { if (box.current) box.current.style.cursor = ""; }}>
                <DoorCtx.Provider value={doorOf(s.id)}><Building zone={s.id} state={s.state} lit={night ? Math.max(0.7, s.lit) : s.lit} /></DoorCtx.Provider>
              </group>
            ))}
            <Player ctl={ctl} equipped={equipped} spots={spots} sfx={sfx} rain={day.weather === "RAINY"} speaking={lucySpeaks} onNear={setNear} onIdle={onIdle} onDo={onDo} />
          </group>
          <LabelSync spots={spots} els={els} bodies={bodies} />
          </TouchCtx.Provider>
          <PerfGuard onSlow={() => setSlow(true)} />
          <ContextGuard onLost={markView3DFailed} />
        </Canvas>
        <div className="town-labels" aria-hidden>
          {life.on && NPCS.map((n) => <span key={n.id} ref={(el) => { if (el) els.current.set(n.id, el); else els.current.delete(n.id); }} className="town-label folk">{n.name}</span>)}
          {spots.map((s) => (
            <span key={s.id} ref={(el) => { if (el) els.current.set(s.id, el); else els.current.delete(s.id); }} className={`town-label ${s.state} ${current === s.id ? "current" : ""}`} style={zc(s)}>
              {s.name}{s.state === "locked" && <small>{t("world.need_lv", { lv: s.zone?.min_level ?? 1 })}</small>}
            </span>
          ))}
        </div>
      </div>
      {top}
      {life.on && <button type="button" className="town-life-btn" aria-expanded={!!panel} aria-controls="town-life" onClick={() => (panel ? closePanel() : setPanel("life"))}><Art emoji={life.state ? MOOD_ART[life.state.mood] : "🙂"} size={26} /><span>{t("life.title")}</span></button>}
      {life.on && <div className="town-clock"><ClockChip /></div>}
      {panel && (
        <section id="town-life" className="town-life" aria-label={panel === "life" ? t("life.title") : t("life.talk_with", { name: npcById(panel.npc)!.name })} onKeyDown={(e) => { if (e.key === "Escape") closePanel(); }}>
          <div className="flex items-center gap-2 mb-2"><h2 className="font-black text-lg flex-1">{panel === "life" ? t("life.title") : npcById(panel.npc)!.name}</h2><button type="button" className="icon-btn" aria-label={t("common.close")} onClick={closePanel}><Icon name="x" size={20} /></button></div>
          {panel === "life" ? <TownLife life={life} word={word?.w.word ?? null} busy={doing} onThing={(w) => learn(w)} onAct={(a) => void doAct(a)} onTalk={meet} />
            : panel.near ? <Talk key={panel.npc} npc={panel.npc} place="TOWN" auto onSpeaker={(who) => { speaking.current = who === "npc"; lucySpeaks.current = who === "you"; }} /> : <p role="status">{t("life.walking_to", { name: npcById(panel.npc)!.name })}</p>}
        </section>
      )}
      <div className="town-dock">
        <div className="town-status">
          {word && <WordPop w={word.w} title={word.title} onClose={() => setWord(null)} />}
          {verb && !word && !idle && !panel && <p className="life-verb" aria-hidden><Art emoji={verb.emoji ?? "✨"} size={22} /><b lang="en">{verb.word}</b> {verb.meaning_vi}</p>}
          {idle && !word && !going && <p className="town-toast" aria-hidden>{t("life.idle", { act: t(`life.act.${idle.id}`) })} · <b lang="en">{idle.words[0]}</b></p>}
          <p role="status" className={going || note ? "town-toast" : "sr-only"}>{going ? t("world.going", { zone: going }) : note}</p>
          {enter && <GameButton variant="purple" loading={busy} onClick={() => visit(enter)}>{t("world.enter", { zone: enter.name })}</GameButton>}
          {slow && <p role="status" className="town-toast text-sm">{t("world.slow")} <button className="underline min-h-[44px]" onClick={() => setViewPref("2d")}>{t("world.to_2d")}</button></p>}
        </div>
        <div className="town-pad"><Stick ctl={ctl} /><button className="town-jump" aria-label={t("world.jump")} onClick={jump}><Icon name="up" size={28} stroke={3} /></button></div>
        <div className="town-bar">
          {action}
          <div className="min-w-0 flex-1">
            <h2 id="zones-h" className="town-h">{t("home.pick_zone")}</h2>
            <ol className="town-chips" aria-label={t("home.zones")}>
              {zoneSpots.map((s) => {
                const z = s.zone!;
                return (
                  <li key={s.id}>
                    <button className={`town-chip ${s.state} ${current === s.id && s.state === "open" ? "current" : ""}`} style={zc(s)} disabled={busy} onClick={() => visit(s)}>
                      <Art emoji={s.state === "locked" ? "🔒" : ICON[s.id] ?? "🗺️"} size={30} />
                      <span className="min-w-0"><span className="block font-extrabold">{s.name}</span>
                        <span className="block text-xs muted">{s.state === "soon" ? t("home.soon") : s.state === "locked" ? t("home.unlock_at", { lv: z.min_level }) : z.played ? t("home.zone_progress", { a: z.played, b: z.lesson_count }) : t("home.lessons_n", { n: z.lesson_count })}</span></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
        <p id="town-hint" className="town-hint">{t("world.hint")}</p>
      </div>
    </section>
  );
}
