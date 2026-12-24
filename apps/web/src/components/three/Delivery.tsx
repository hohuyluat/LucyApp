"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera, RingGeometry, Vector3, type Group, type Mesh } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import { drive, STOP_R, stopsFor, townPlan, type Car, type Plan, type Vec } from "@/components/arcade/delivery";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useHeldKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { ARCADE_SPEC } from "@lucy/game-engine";
import { haptic, playSfx } from "@/lib/sfx";
import { SIGN } from "./DragonRide";
import { Clouds, Scatter } from "./Env";
import { Glow, ROCKS, Round, Sky, Sparks, type SkyLook, type SparkApi } from "./kit";
import { Owl, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, Disc, GEO, INK, Ink, Lights, mat, PerfGuard, startDpr, Tube, useSign } from "./parts";

const LOOKS: SkyLook[] = [
  { top: "#2f8be6", mid: "#bfeaff", low: "#7fd3f2", sun: "#fff0b8", sunAt: [0.4, 0.5, -1], stars: 0 },
  { top: "#4a63c8", mid: "#ffd0a3", low: "#f7a58f", sun: "#ffb36b", sunAt: [-0.4, 0.2, -1], stars: 0 },
];
const HOUSE = [["#ffd9a8", "#e2574c"], ["#bfe3ff", "#3d6fc4"], ["#ffe99a", "#d9822b"], ["#ffc9dc", "#a8478c"], ["#c9f0c2", "#3d8f5a"], ["#e3d1ff", "#6b48c0"], ["#fff3dc", "#c4553d"], ["#b9efe6", "#24807c"]];
const TINT = ["#42b8ff", "#c79bff", "#ffb52e", "#ff7ac0"];

const roofGeo = (() => { const g = new BufferGeometry(), a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5], e = [0, 1, 0.5], f = [0, 1, -0.5]; g.setAttribute("position", new Float32BufferAttribute([a, b, e, c, d, f, b, c, f, b, f, e, d, a, e, d, e, f, a, d, c, a, c, b].flat(), 3)); g.computeVertexNormals(); return g; })();
const Roof = ({ c, s, position }: { c: string; s: [number, number, number]; position: [number, number, number] }) => <mesh geometry={roofGeo} material={mat(c)} scale={s} position={position}><mesh geometry={roofGeo} material={INK} scale={[1.05, 1.08, 1.05]} position={[0, -0.03, 0]} /></mesh>;

function House({ i, lit, open }: { i: number; lit: boolean; open: boolean }) {
  const [wall, roof] = HOUSE[i % 8]!, tall = i % 3 === 1, h = tall ? 3 : 2.1, glow = lit ? 0.9 : 0.15;
  const smoke = useRef<Group>(null), door = useRef<Group>(null);
  useFrame(({ clock }, raw) => {
    smoke.current?.children.forEach((m, k) => { const q = (clock.elapsedTime * 0.35 + k / 3) % 1; m.position.set(Math.sin(q * 4 + k) * 0.2, q * 1.9, 0); m.scale.setScalar(0.24 + q * 0.5); });
    if (door.current) door.current.rotation.y += ((open ? -1.9 : 0) - door.current.rotation.y) * Math.min(1, Math.min(raw, 0.1) * 6);
  });
  return (
    <group>
      <Disc c="#5fb155" s={5.6} position={[0, 0.012, 0]} />
      <Round c={wall!} s={[3, h, 2.5]} r={0.14} position={[0, h / 2, 0]} /><Roof c={roof!} s={[3.7, 1.5, 3.1]} position={[0, h - 0.05, 0]} />
      <Box c="#ffffff" s={[3.1, 0.16, 2.6]} position={[0, 0.1, 0]} />
      <Round c="#b7694a" s={[0.5, 1.1, 0.5]} r={0.06} position={[0.95, h + 1, -0.4]} /><group ref={smoke} position={[0.95, h + 1.6, -0.4]}>{[0, 1, 2].map((k) => <mesh key={k} geometry={GEO.BALL} material={mat("#ffffff", 0.3, 0.7)} />)}</group>
      <Box c="#2b1f3f" s={[0.8, 1.3, 0.05]} position={[0, 0.72, 1.26]} /><group ref={door} position={[-0.38, 0.72, 1.3]}><Round c={roof!} s={[0.76, 1.26, 0.09]} r={0.04} ink={0} position={[0.38, 0, 0]} /><Ball c="#ffd35c" s={0.1} position={[0.64, 0, 0.08]} /></group>
      <Roof c={roof!} s={[1.3, 0.42, 0.6]} position={[0, 1.44, 1.45]} />
      {[-0.98, 0.98].map((x) => <group key={x} position={[x, 1.15, 1.27]}><Round c="#ffffff" s={[0.68, 0.74, 0.08]} r={0.04} ink={0} /><Box c="#ffe08a" glow={glow} s={[0.5, 0.56, 0.1]} /><Box c="#ffffff" s={[0.05, 0.56, 0.12]} /><Box c="#ffffff" s={[0.5, 0.05, 0.12]} /><Round c="#8a5a34" s={[0.74, 0.16, 0.26]} r={0.04} ink={0} position={[0, -0.44, 0.1]} />{[-0.22, 0, 0.22].map((k) => <Ball key={k} c={k ? "#ff6f91" : "#ffd35c"} s={0.17} position={[k, -0.32, 0.12]} />)}</group>)}
      {tall && <group position={[0, 2.35, 1.27]}><Tube c="#ffffff" s={[0.66, 0.08, 0.66]} rotation={[Math.PI / 2, 0, 0]} /><Tube c="#ffe08a" glow={glow} s={[0.5, 0.1, 0.5]} rotation={[Math.PI / 2, 0, 0]} /></group>}
      <Ink w={0.05}>{[[-1.5, 1.55, 0.85], [1.55, 1.5, 0.95], [1.95, 0.6, 0.7]].map(([x, z, s]) => <Ball key={x} c="#3f9f55" s={[s!, s! * 0.85, s!]} position={[x!, 0.3, z!]} />)}</Ink>
    </group>
  );
}

/** Biển địa chỉ + cột sáng ở điểm giao. */
function Stop({ p, g, i, at, scale }: { p: StageProps; g: Quest; i: number; at: Vec; scale: number }) {
  const word = p.round.options[i]!, ok = word === p.round.answer, bad = g.done && i === g.hitIdx && !g.hit, tone = g.done ? (ok ? "#2ed99a" : bad ? "#ff4d67" : "#8d94ad") : TINT[i % 4]!;
  const tex = useSign(word, g.done ? (ok ? "#0f7f54" : bad ? "#c81e42" : "#59607c") : g.boss ? "#8a5200" : SIGN[i % 4]!);
  const ring = useRef<Group>(null), arrow = useRef<Group>(null);
  useFrame(({ clock }) => { const e = clock.elapsedTime; if (ring.current) ring.current.scale.setScalar(1 + (Math.sin(e * 4 + i) + 1) * 0.07); if (arrow.current) { arrow.current.position.y = 1.5 + Math.abs(Math.sin(e * 3 + i)) * 0.4; arrow.current.rotation.y = e * 2; } });
  return (
    <group position={[at.x, 0, at.z]} visible={!g.hidden.includes(word)}>
      <group ref={ring}><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}><ringGeometry args={[STOP_R * 0.72, STOP_R * 0.92, 40]} /><meshBasicMaterial color={tone} /></mesh></group>
      <mesh geometry={GEO.TUBE} material={mat(tone, 0.8, 0.2)} scale={[STOP_R * 1.5, 3.4, STOP_R * 1.5]} position={[0, 1.7, 0]} />
      <group ref={arrow}><Cone c={tone} glow={0.6} s={[0.5, 0.6, 0.5]} rotation={[Math.PI, 0, 0]} /></group>
      <sprite position={[0, 3.1, 0]} scale={[3.7 * scale, 1.56 * scale, 1]} renderOrder={9}><spriteMaterial map={tex} transparent depthTest={false} fog={false} /></sprite>
    </group>
  );
}

const Parcel = ({ s = 1, gold }: { s?: number; gold: boolean }) => <group scale={s}><Round c={gold ? "#ffcf4a" : "#d59a5b"} s={[0.92, 0.74, 0.86]} r={0.06} glow={gold ? 0.3 : 0} /><Box c={gold ? "#d9234a" : "#ff5a7a"} s={[0.94, 0.76, 0.17]} /><Box c={gold ? "#d9234a" : "#ff5a7a"} s={[0.17, 0.77, 0.88]} /><Ball c="#ff86a4" s={[0.36, 0.2, 0.2]} position={[-0.17, 0.44, 0]} rotation={[0, 0, 0.5]} /><Ball c="#ff86a4" s={[0.36, 0.2, 0.2]} position={[0.17, 0.44, 0]} rotation={[0, 0, -0.5]} /></group>;

function Truck({ wheels, motion, p }: { wheels: RefObject<Group | null>; motion: RefObject<OwlMotion>; p: StageProps }) {
  return (
    <group>
      <Round c="#ff5a4e" s={[1.5, 0.5, 3.3]} r={0.16} position={[0, 0.62, 0]} /><Round c="#ff6f61" s={[1.46, 0.62, 0.95]} r={0.2} position={[0, 0.98, 1.12]} />
      <Round c="#c93d38" s={[1.62, 0.2, 0.3]} r={0.08} position={[0, 0.48, 1.7]} /><Round c="#ffffff" s={[1.62, 0.16, 0.22]} r={0.07} position={[0, 0.48, -1.68]} />
      {[-0.5, 0.5].map((x) => <group key={x}><Tube c="#fff6c8" glow={0.9} s={[0.32, 0.1, 0.32]} rotation={[Math.PI / 2, 0, 0]} position={[x, 0.98, 1.61]} /><Box c="#ff4d4d" glow={0.6} s={[0.22, 0.16, 0.06]} position={[x * 1.2, 0.72, -1.67]} /></group>)}
      <mesh position={[0, 1.55, 0.72]} rotation={[-0.25, 0, 0]}><boxGeometry args={[1.32, 0.56, 0.05]} /><meshBasicMaterial color="#c9f1ff" transparent opacity={0.5} /></mesh>
      <group position={[0, 0.62, 0.22]} scale={0.8}><Owl motion={motion} items={p.equipped} /></group>
      <Round c="#ffe3b0" s={[1.42, 0.12, 1.5]} r={0.04} position={[0, 0.92, -0.86]} />{[-0.69, 0.69].map((x) => <Round key={x} c="#d98a3d" s={[0.1, 0.36, 1.5]} r={0.04} ink={0.03} position={[x, 1.1, -0.86]} />)}<Round c="#d98a3d" s={[1.46, 0.36, 0.1]} r={0.04} ink={0.03} position={[0, 1.1, -1.6]} />
      <group ref={wheels}>{[[-0.78, 1.02], [0.78, 1.02], [-0.78, -1.02], [0.78, -1.02]].map(([x, z]) => <group key={`${x}${z}`} position={[x!, 0.38, z!]}><Ink w={0.05}><Tube c="#2c2740" s={[0.78, 0.32, 0.78]} rotation={[0, 0, Math.PI / 2]} /></Ink><Tube c="#ffe08a" s={[0.4, 0.34, 0.4]} rotation={[0, 0, Math.PI / 2]} />{[0, 1].map((k) => <Box key={k} c="#c98b2b" s={[0.35, 0.36, 0.07]} rotation={[k * 1.57, 0, 0]} />)}</group>)}</group>
    </group>
  );
}

const Duck = () => <Ink w={0.04}><Ball c="#ffe25c" s={[0.5, 0.42, 0.66]} position={[0, 0.3, 0]} /><Ball c="#ffe25c" s={0.38} position={[0, 0.66, 0.22]} /><Cone c="#ff8a2e" s={[0.18, 0.24, 0.12]} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.62, 0.48]} />{[-0.12, 0.12].map((x) => <Ball key={x} c="#141a36" s={0.08} position={[x, 0.72, 0.37]} />)}<Cone c="#ffd23a" s={[0.24, 0.3, 0.12]} rotation={[-1.2, 0, 0]} position={[0, 0.4, -0.36]} /></Ink>;

const Island = ({ plan }: { plan: Plan }) => {
  const { rx, rz } = plan, road = useMemo(() => new RingGeometry(0.8, 1.14, 72), []), curb = useMemo(() => new RingGeometry(0.77, 1.17, 72), []);
  useEffect(() => () => { road.dispose(); curb.dispose(); }, [road, curb]);
  const dash = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ a: (i / 40) * Math.PI * 2 })), []);
  const { trunks, crowns, crowns2, flowers } = useMemo(() => {
    const spots = Array.from({ length: 46 }, (_, i) => { const a = i * 2.39996, q = 1.86 + ((i * 7) % 10) / 34; return { x: Math.sin(a) * (rx * q + 0.6), z: Math.cos(a) * (rz * q + 0.6), s: 0.8 + ((i * 13) % 10) / 14 }; }).filter((q) => q.z < rz * 1.5);
    return {
      trunks: spots.map((q) => ({ p: [q.x, 0.7 * q.s, q.z] as [number, number, number], s: [0.34, 1.5 * q.s, 0.34] as [number, number, number] })),
      crowns: spots.map((q) => ({ p: [q.x, 2.1 * q.s, q.z] as [number, number, number], s: [1.9 * q.s, 1.8 * q.s, 1.9 * q.s] as [number, number, number] })),
      crowns2: spots.map((q) => ({ p: [q.x + 0.3, 2.95 * q.s, q.z + 0.1] as [number, number, number], s: [1.25 * q.s, 1.15 * q.s, 1.25 * q.s] as [number, number, number] })),
      flowers: Array.from({ length: 70 }, (_, i) => { const a = i * 2.4, q = i % 2 ? 0.42 + ((i * 3) % 8) / 40 : 1.7 + ((i * 3) % 9) / 40; return { p: [Math.sin(a) * rx * q, 0.1, Math.cos(a) * rz * q] as [number, number, number], s: [0.2, 0.14, 0.2] as [number, number, number] }; }),
    };
  }, [rx, rz]);
  const ex = rx * 2.25 + 2, ez = rz * 2.25 + 2, inner = Math.min(rx, rz) * 0.77;
  return (
    <group>
      <mesh geometry={GEO.TUBE} material={mat("#7fd069")} scale={[ex * 2, 1, ez * 2]} position={[0, -0.5, 0]} /><mesh geometry={GEO.TUBE} material={mat("#e9d49a")} scale={[ex * 2.07, 0.7, ez * 2.07]} position={[0, -0.75, 0]} /><mesh geometry={ROCKS[0]} material={mat("#a3775a")} scale={[ex * 0.76, 12, ez * 0.76]} position={[0, -6.6, 0]} />
      <mesh geometry={curb} material={mat("#f4ead2")} rotation={[-Math.PI / 2, 0, 0]} scale={[rx, rz, 1]} position={[0, 0.02, 0]} /><mesh geometry={road} material={mat("#6d7391")} rotation={[-Math.PI / 2, 0, 0]} scale={[rx, rz, 1]} position={[0, 0.035, 0]} />
      {dash.map(({ a }, i) => i % 2 === 0 && <mesh key={i} geometry={GEO.BOX} material={mat("#fff6dc")} scale={[0.13, 0.02, 0.75]} position={[Math.sin(a) * rx * 0.97, 0.05, Math.cos(a) * rz * 0.97]} rotation={[0, Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz), 0]} />)}
      <Scatter geo="TUBE" color="#8a5a3c" items={trunks} /><Scatter geo="BALL" color="#45ad5b" items={crowns} /><Scatter geo="BALL" color="#6cc96a" items={crowns2} /><Scatter geo="BALL" color="#ff8fb4" items={flowers} />
      <group scale={inner / 5}>
        <Tube c="#f2e7cf" s={[4.6, 0.36, 4.6]} position={[0, 0.18, 0]} /><Ink w={0.07}><Tube c="#cfd6e6" s={[3.6, 0.7, 3.6]} position={[0, 0.5, 0]} /></Ink><Tube c="#4fc3f2" glow={0.3} s={[3.2, 0.06, 3.2]} position={[0, 0.88, 0]} />
        <Ink w={0.06}><Tube c="#e4e9f5" s={[0.6, 2, 0.6]} position={[0, 1.6, 0]} /><Tube c="#cfd6e6" s={[1.8, 0.26, 1.8]} position={[0, 2.6, 0]} /><Ball c="#ffcf4a" s={0.7} position={[0, 3.1, 0]} /></Ink>
      </group>
    </group>
  );
};

interface Live { auto: number; goal: Vec | null; press: boolean; car: Car }
function Scene({ p, g, live, arrive }: { p: StageProps; g: Quest; live: RefObject<Live>; arrive: (i: number) => void }) {
  const { camera, size } = useThree(), aspect = size.width / size.height, tall = aspect < 1, plan = useMemo(() => townPlan(tall), [tall]);
  const stops = useMemo(() => stopsFor(plan, p.index, p.round.options.length), [plan, p.index, p.round.options.length]);
  const truck = useRef<Group>(null), wheels = useRef<Group>(null), box = useRef<Group>(null), ducks = useRef<Group>(null), spark = useRef<SparkApi | null>(null), shade = useRef<Group>(null);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" }), held = useHeldKeys(), armed = useRef<boolean[]>([]), spin = useRef(0), after = useRef(0), look = useRef(new Vector3()), dust = useRef(0), flock = useRef([0.6, 2.5, 4.4].map((a) => ({ a, up: 0, vy: 0 })));
  const inkless = useRef<Mesh>(null);
  useLayoutEffect(() => { if (camera instanceof PerspectiveCamera) { camera.fov = tall ? 52 : 40; camera.updateProjectionMatrix(); } }, [camera, tall]);
  useEffect(() => { armed.current = stops.map((s) => Math.hypot(s.stop.x - live.current.car.x, s.stop.z - live.current.car.z) > STOP_R + 0.4); after.current = 0; }, [stops]);
  useEffect(() => {
    if (!g.done) return;
    motion.current.mood = g.hit ? "cheer" : "sad";
    if (g.hit) { const s = stops[g.hitIdx]!; setTimeout(() => spark.current?.emit(s.house.x, 3.6, s.house.z, { n: 60, v: 8, size: 0.36, life: 1.3, g: 7, c: ["#ffd35c", "#ff6aa8", "#42b8ff", "#2ed99a", "#ffffff"] }), 420); }
    const w = setTimeout(() => { motion.current.mood = "idle"; }, 1400); return () => clearTimeout(w);
  }, [g.done]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.06), e = clock.elapsedTime, L = live.current, c = L.car, k = held();
    let want: Vec | null = null;
    if (!g.done) {
      if (k.x || k.y) { L.auto = -1; L.goal = null; want = { x: c.x + k.x * 6, z: c.z - k.y * 6 }; }
      else if (L.auto >= 0) want = stops[L.auto]!.stop;
      else if (L.goal) want = L.goal;
    }
    drive(c, want, dt, plan, k.x || k.y ? "push" : "goto");
    if (L.goal && !L.press && Math.hypot(L.goal.x - c.x, L.goal.z - c.z) < 0.7) L.goal = null;
    spin.current += c.v * dt * 2.6;
    if (!g.done) stops.forEach((s, i) => {
      if (g.hidden.includes(p.round.options[i]!)) return;
      const d = Math.hypot(s.stop.x - c.x, s.stop.z - c.z);
      if (d > STOP_R + 0.4) armed.current[i] = true; else if (d < STOP_R * 0.8 && (armed.current[i] || L.auto === i) && (L.auto < 0 || L.auto === i)) arrive(i);
    });
    if (truck.current) { truck.current.position.set(c.x, Math.abs(Math.sin(spin.current * 1.3)) * 0.05 * Math.min(1, c.v / 4), c.z); truck.current.rotation.set(c.v > 1 ? -0.02 : 0, c.h, c.turn * 0.07); }
    shade.current?.position.set(c.x, 0, c.z);
    wheels.current?.children.forEach((w, i) => { w.rotation.set(spin.current, i < 2 ? c.turn * 0.4 : 0, 0, "YXZ"); });
    dust.current += dt * c.v;
    if (dust.current > 1.1 && !p.reduced) { dust.current = 0; spark.current?.emit(c.x - Math.sin(c.h) * 1.7, 0.3, c.z - Math.cos(c.h) * 1.7, { n: 2, v: 0.8, size: 0.42, life: 0.7, g: -0.8, c: "#f3ead6" }); }
    // kiện hàng: trên thùng xe → bay vào nhà (đúng) hoặc nảy ngược lại (sai)
    const b = box.current;
    if (b) {
      if (g.done) after.current += dt;
      const s = g.done && g.hitIdx >= 0 ? stops[g.hitIdx]! : null, q = Math.min(1, after.current / 0.45), sx = c.x - Math.sin(c.h) * 0.86, sz = c.z - Math.cos(c.h) * 0.86;
      if (s) { const back = g.hit ? q : q * 0.75 * (after.current > 0.45 ? Math.max(0, 1 - (after.current - 0.45) * 2.4) : 1); b.position.set(sx + (s.house.x - sx) * back, 1.38 + Math.sin(q * Math.PI) * 2.6, sz + (s.house.z - sz) * back); b.visible = !(g.hit && q >= 1); b.rotation.set(q * 6.28, c.h, 0); }
      else { b.position.set(sx, 1.38 + (p.reduced ? 0 : Math.abs(Math.sin(spin.current * 1.3)) * 0.09), sz); b.rotation.set(0, c.h, 0); b.visible = true; }
    }
    ducks.current?.children.forEach((d, i) => {
      const f = flock.current[i]!; f.a += dt * 0.16 * (i % 2 ? -1 : 1);
      const q = 0.97 + Math.sin(e * 0.5 + i * 2) * 0.13, x = Math.sin(f.a) * plan.rx * q, z = Math.cos(f.a) * plan.rz * q;
      if (f.up <= 0 && Math.hypot(x - c.x, z - c.z) < 1.35 && c.v > 1) { f.vy = 9; f.a += (i % 2 ? -1 : 1) * 0.3; c.v *= 0.25; playSfx("crash", p.sfx); haptic(20, !p.reduced); spark.current?.emit(x, 1, z, { n: 10, v: 4, size: 0.22, life: 0.8, g: 3, c: ["#ffffff", "#ffe25c"] }); }
      f.vy -= dt * 24; f.up = Math.max(0, f.up + f.vy * dt); if (f.up === 0) f.vy = Math.max(0, f.vy);
      d.position.set(x, f.up + Math.abs(Math.sin(e * 9 + i)) * 0.08, z); d.rotation.set(0, Math.atan2(Math.cos(f.a) * plan.rx, -Math.sin(f.a) * plan.rz) + (i % 2 ? Math.PI : 0), Math.sin(e * 9 + i) * 0.1);
    });
    const lx = c.x * (tall ? 0.35 : 0.3), lz = c.z * 0.3;
    look.current.x += (lx - look.current.x) * Math.min(1, dt * 3); look.current.z += (lz - look.current.z) * Math.min(1, dt * 3);
    camera.position.set(look.current.x * 1.15, tall ? 34 : 23, look.current.z + (tall ? 25 : 23.5)); camera.lookAt(look.current.x, 0.6, look.current.z + (tall ? -3.4 : -3));
  });
  const press = (e: ThreeEvent<PointerEvent>) => { const L = live.current; if (g.done || !L.press) return; L.auto = -1; L.goal = { x: e.point.x, z: e.point.z }; };
  const sky = LOOKS[Math.floor(p.index / 4) % 2]!, active = new Map(stops.map((s, i) => [s.k, i]));
  return (
    <>
      <Sky look={sky} near={60} far={170} /><Lights sky="#ffffff" ground="#a5d79a" sun={sky.sun} />
      <group dispose={null}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -5, 0]}><planeGeometry args={[500, 500]} /><meshBasicMaterial color={sky.low} /></mesh>
        <group onPointerDown={(e) => { live.current.press = true; press(e); }} onPointerMove={press}><mesh ref={inkless} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} visible={false}><planeGeometry args={[90, 90]} /><meshBasicMaterial /></mesh></group>
        <Island plan={plan} /><Clouds n={8} r={52} y={6} />
        {plan.lots.map((l, k) => { const i = active.get(k); return <group key={k} position={[l.house.x, 0, l.house.z]} rotation={[0, l.face, 0]} scale={plan.size}><House i={k} lit={i !== undefined && g.done && g.hit && i === g.hitIdx} open={i !== undefined && g.done && g.hit && i === g.hitIdx} /></group>; })}
        {stops.map((s, i) => <Stop key={`${p.round.rid}-${i}`} p={p} g={g} i={i} at={s.stop} scale={tall ? 1.35 : 1.1} />)}
        <group ref={shade}><Blob r={1.5} />{p.hopeArmed && <Glow c="#ffd35c" s={6} opacity={0.6} position={[0, 1, 0]} />}</group>
        <group ref={truck}><Truck wheels={wheels} motion={motion} p={p} /></group><group ref={box}><Parcel gold={g.boss} s={1.05} /></group>
        <group ref={ducks}>{[0, 1, 2].map((i) => <group key={i}><Duck /></group>)}</group>
        <Sparks api={spark} max={200} />
      </group>
    </>
  );
}

/**
 * Giao hàng tốc hành (3D): Lucy lái xe tải quanh thị trấn đảo, đọc đề trên phiếu rồi giao kiện hàng tới ngôi nhà có biển ghi đúng từ.
 * Giữ/chạm mặt đất để xe chạy theo, phím mũi tên/WASD, hoặc bấm nút đáp án để xe tự chạy tới. Luật lái và vị trí nhà ở arcade/delivery.ts.
 */
export default function Delivery({ onLost, ...p }: StageProps & { onLost: () => void }) {
  const live = useRef<Live>({ auto: -1, goal: null, press: false, car: { x: 0, z: 0, h: Math.PI / 2, v: 0, turn: 0 } }), box = useRef<HTMLDivElement>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), started = useRef(false);
  if (!started.current) { started.current = true; const tall = typeof window !== "undefined" && window.innerWidth < window.innerHeight; live.current.car.z = townPlan(tall).rz * 0.97; }
  const g = useQuest(p, {
    ms: (boss, index) => (boss ? 30_000 : Math.max(15_000, 22_000 - index * 700)), pace: ARCADE_SPEC.DELIVERY.pace,
    tick: () => { const el = box.current; if (el) { el.style.setProperty("--p", p.unlimited ? "0" : String(g.progress.current)); el.classList.toggle("danger", g.progress.current > 0.75 && !p.unlimited); } },
  });
  const done = useRef(false); done.current = g.done;
  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => { live.current.auto = -1; live.current.goal = null; live.current.press = false; return stop; }, [p.round.rid]);
  const arrive = (i: number) => { if (done.current) return; done.current = true; stop(); playSfx("coin", p.sfx); p.onPick(p.round.options[i]!); };
  /** Bấm nút: xe tự chạy tới nhà i. Máy quá chậm/không vẽ được thì vẫn giao sau vài giây. */
  const choose = (i: number) => { if (g.done || g.hidden.includes(p.round.options[i]!)) return; live.current.auto = i; live.current.goal = null; stop(); timer.current = setTimeout(() => arrive(i), 6_000); };
  useChoiceKeys(p, g, choose);
  return (
    <div className="egs">
      <div ref={box} className={`eg-field eg3d ${g.done && !g.hit ? "shake" : ""} ${g.done && g.hit ? "flash" : ""} ${g.frozen ? "frozen" : ""}`} onPointerDown={() => stop()} onPointerUp={() => { live.current.press = false; }} onPointerLeave={() => { live.current.press = false; }}>
        <Canvas flat dpr={startDpr()} camera={{ fov: 40, near: 1, far: 260, position: [0, 21, 23] }} gl={{ antialias: true }} aria-hidden>
          <Scene p={p} g={g} live={live} arrive={arrive} />
          <PerfGuard /><ContextGuard onLost={onLost} />
        </Canvas>
        <StageOverlay p={p} g={g} bossKey="arcade.ship_boss" />
      </div>
      <StageControls p={p} g={g} choose={choose} label={t("arcade.ship_pick")} hint={t("arcade.ship_hint")} />
    </div>
  );
}
