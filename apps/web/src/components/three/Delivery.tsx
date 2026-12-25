"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerspectiveCamera, RingGeometry, TorusGeometry, Vector3, type Group, type Mesh } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import { drive, STOP_R, stopsFor, townPlan, type Car, type Plan, type Vec } from "@/components/arcade/delivery";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useHeldKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { ARCADE_SPEC } from "@lucy/game-engine";
import { haptic, playSfx } from "@/lib/sfx";
import { Cottage } from "./Buildings";
import { SIGN } from "./DragonRide";
import { Glow, Round, Sky, Sparks, type SkyLook, type SparkApi } from "./kit";
import { Boulders, Bushes, Flowers, Jets, Pool, seeded, Trees, Tufts, type TreeAt, type V3 } from "./Nature";
import { Ball, Blob, Box, Cone, GEO, Lights, mat, Tube, useSign, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, turned, type Part } from "./Solid";
import { Basin, BasinWater } from "./Street";

const SKIES: SkyLook[] = [
  { top: "#2f9dff", mid: "#c2ecff", low: "#a6e2f2", sun: "#fff0c8", sunAt: [0.4, 0.5, -1], stars: 0 },
  { top: "#8a9cff", mid: "#ffcfb0", low: "#ffb0a4", sun: "#ffb873", sunAt: [-0.4, 0.2, -1], stars: 0 },
];
const TINT = ["#42b8ff", "#c79bff", "#ffb52e", "#ff7ac0"];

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

const Parcel = ({ s = 1, gold }: { s?: number; gold: boolean }) => { const r = gold ? "#a8323a" : "#b5483a"; return <group scale={s}><Round c={gold ? "#e2b04a" : "#c58f57"} m={gold ? "metal" : "card"} s={[0.92, 0.74, 0.86]} r={0.03} /><Box c={r} m="fabric" s={[0.935, 0.755, 0.15]} /><Box c={r} m="fabric" s={[0.15, 0.76, 0.875]} /><Ball c={r} m="fabric" s={[0.36, 0.17, 0.2]} position={[-0.17, 0.44, 0]} rotation={[0, 0, 0.5]} /><Ball c={r} m="fabric" s={[0.36, 0.17, 0.2]} position={[0.17, 0.44, 0]} rotation={[0, 0, -0.5]} /></group>; };

/** Xe tải nhỏ thùng gỗ: ca-bin mở nóc để thấy Lucy lái. */
const CAB = (): Part[] => [
  { c: "#b8402f", m: "enamel", s: [1.5, 0.46, 3.3], p: [0, 0.66, 0] }, { c: "#b8402f", m: "enamel", s: [1.46, 0.5, 0.95], p: [0, 1.02, 1.12] }, { c: "#26282b", m: "matte", s: [1.3, 0.2, 3.1], p: [0, 0.42, 0] }, { c: "#c3cad3", m: "metal", s: [1.6, 0.16, 0.14], p: [0, 0.5, 1.7] }, { c: "#c3cad3", m: "metal", s: [1.6, 0.14, 0.12], p: [0, 0.5, -1.68] },
  ...[0.84, 0.94, 1.04].map((y): Part => ({ c: "#33383d", m: "metal", s: [0.62, 0.05, 0.05], p: [0, y, 1.6] })), ...[-0.66, 0.66].flatMap((x): Part[] => [{ c: "#b8402f", m: "enamel", s: [0.1, 0.5, 0.1], p: [x, 1.45, 0.74], r: [-0.25, 0, 0] }, { c: "#26282b", m: "matte", s: [0.08, 0.2, 0.05], p: [x * 1.28, 1.36, 0.86] }]), { c: "#b8402f", m: "enamel", s: [1.42, 0.08, 0.1], p: [0, 1.72, 0.66] },
  ...[0, 1, 2, 3, 4].map((i): Part => ({ c: "#b9824f", m: "wood", s: [0.27, 0.08, 1.5], p: [-0.56 + i * 0.28, 0.93, -0.86] })), ...[-0.69, 0.69].flatMap((x) => [1.05, 1.24].map((y): Part => ({ c: "#a8693c", m: "wood", s: [0.07, 0.15, 1.5], p: [x, y, -0.86] }))), ...[1.05, 1.24].map((y): Part => ({ c: "#a8693c", m: "wood", s: [1.44, 0.15, 0.07], p: [0, y, -1.6] })), ...[-0.69, 0.69].flatMap((x) => [-0.2, -1.55].map((z): Part => ({ c: "#33383d", m: "metal", s: [0.09, 0.5, 0.09], p: [x, 1.12, z] }))),
];
const WHEEL = (): Part[] => [{ g: "TUBE", c: "#26282b", m: "matte", s: [0.78, 0.3, 0.78], r: [0, 0, Math.PI / 2] }, { g: "TUBE", c: "#c3cad3", m: "metal", s: [0.44, 0.32, 0.44], r: [0, 0, Math.PI / 2] }, ...[0, 1, 2].map((k): Part => ({ c: "#7d858d", m: "metal", s: [0.33, 0.38, 0.06], r: [k * 1.047, 0, 0] })), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k): Part => ({ c: "#1c1e20", m: "matte", s: [0.31, 0.05, 0.1], p: [0, Math.cos(k * 0.785) * 0.38, Math.sin(k * 0.785) * 0.38], r: [k * 0.785, 0, 0] }))];
const RIM = new TorusGeometry(0.3, 0.028, 10, 32);
function Truck({ wheels, motion, p }: { wheels: RefObject<Group | null>; motion: RefObject<Motion>; p: StageProps }) {
  return (
    <group>
      <Solid id="cab" parts={CAB} />
      {[-0.5, 0.5].map((x) => <group key={x}><Tube c="#fff1c4" glow={0.7} s={[0.3, 0.08, 0.3]} rotation={[Math.PI / 2, 0, 0]} position={[x, 0.98, 1.6]} /><Box c="#c8342b" glow={0.4} s={[0.2, 0.14, 0.05]} position={[x * 1.2, 0.72, -1.67]} /></group>)}
      <Box c="#cfe6ee" opacity={0.3} s={[1.3, 0.54, 0.03]} position={[0, 1.46, 0.74]} rotation={[-0.25, 0, 0]} />
      <Box c="#3b4148" m="fabric" s={[0.92, 0.5, 0.1]} position={[0, 1.12, -0.17]} rotation={[-0.08, 0, 0]} />
      <group position={[0, 0.9, 0.05]} scale={0.8}><Person motion={motion} look={hero3d()} items={p.equipped} hold={<></>} /><group position={[0, 0.3, 0.56]} rotation={[1.07, 0, 0]}><mesh geometry={RIM} material={mat("#26282b", 0, 1, "gloss")} castShadow /><Box c="#33383d" m="metal" s={[0.56, 0.05, 0.03]} /><Tube c="#33383d" m="metal" s={[0.13, 0.05, 0.13]} rotation={[Math.PI / 2, 0, 0]} /></group></group>
      <group ref={wheels}>{[[-0.78, 1.02], [0.78, 1.02], [-0.78, -1.02], [0.78, -1.02]].map(([x, z]) => <group key={`${x}${z}`} position={[x!, 0.38, z!]}><Solid id="wheel" parts={WHEEL} /></group>)}</group>
    </group>
  );
}

const Duck = () => <Solid id="duck" parts={() => [{ g: "BALL", c: "#efcb55", m: "fabric", s: [0.46, 0.4, 0.66], p: [0, 0.3, 0] }, { g: "BALL", c: "#efcb55", m: "fabric", s: 0.34, p: [0, 0.64, 0.22] }, ...[-1, 1].map((d): Part => ({ g: "BALL", c: "#e2b63f", m: "fabric", s: [0.1, 0.24, 0.42], p: [d * 0.22, 0.33, -0.03], r: [0.2, 0, 0] })), { g: "CONE", c: "#d9802b", m: "matte", s: [0.16, 0.22, 0.09], p: [0, 0.6, 0.44], r: [Math.PI / 2, 0, 0] }, ...[-1, 1].flatMap((d): Part[] => [{ g: "BALL", c: "#17181c", m: "gloss", s: 0.06, p: [d * 0.12, 0.69, 0.34] }, { c: "#d9802b", m: "matte", s: [0.12, 0.03, 0.18], p: [d * 0.1, 0.05, 0.06] }]), { g: "CONE", c: "#e2b63f", m: "fabric", s: [0.24, 0.26, 0.12], p: [0, 0.4, -0.34], r: [-1.2, 0, 0] }]} />;

/** Hòn đảo giữa biển: bãi cát thoải xuống nước, đường nhựa vòng quanh đài phun nước. */
const Island = ({ plan }: { plan: Plan }) => {
  const { rx, rz } = plan, road = useMemo(() => new RingGeometry(0.8, 1.14, 90), []), curb = useMemo(() => new RingGeometry(0.775, 1.165, 90), []);
  useEffect(() => () => { road.dispose(); curb.dispose(); }, [road, curb]);
  const dash = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ a: (i / 40) * Math.PI * 2 })), []);
  const green = useMemo(() => {
    const on = (n: number, q0: number, q1: number, seed: number) => { const R = seeded(seed + 21); return Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + seed + R() * 0.5, q = q0 + (q1 - q0) * R(); return { x: Math.sin(a) * (rx * q + 0.5), z: Math.cos(a) * (rz * q + 0.5), i }; }); };
    // chừa trống chỗ các ngôi nhà
    const free = (r: number) => ({ x, z }: { x: number; z: number }) => plan.lots.every((l) => Math.hypot(l.house.x - x, l.house.z - z) > r);
    return {
      trees: on(54, 1.72, 2.12, 0).filter((q) => q.z < rz * 1.5).filter(free(3.2)).map(({ x, z, i }): TreeAt => ({ x, z, s: 0.85 + ((i * 13) % 10) / 20, k: i % 7 === 3 ? 3 : i % 3, ...(i % 8 === 5 ? { k: 0, c: "#d9a3b4" } : {}) })),
      bushes: on(26, 1.32, 2.1, 1).filter(free(2.9)).map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.7 + (i % 3) * 0.2 })), tufts: [...on(56, 1.26, 2.12, 2).filter(free(2.2)), ...on(14, 0.5, 0.74, 4)].map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.7 + (i % 4) * 0.12 })),
      flowers: [...on(46, 1.28, 2, 3).filter(free(2.2)), ...on(34, 0.48, 0.72, 5)].map(({ x, z }): V3 => [x, 0, z]), rocks: on(12, 2.2, 2.32, 6).map(({ x, z, i }) => ({ p: [x, -0.2, z] as V3, s: [0.7 + (i % 3) * 0.3, 0.6 + (i % 4) * 0.2, 0.6] as V3 })),
    };
  }, [rx, rz, plan]);
  const ex = rx * 2.25 + 2, ez = rz * 2.25 + 2, inner = Math.min(rx, rz) * 0.77;
  return (
    <group>
      <Pool s={460} c="#35c4d8" sky="#d8f6ff" f={0.42} k={0.14} position={[0, -1.1, 0]} />
      <mesh geometry={GEO.DISC} material={mat("#7ccb70", 0, 1, "grass")} scale={[ex * 2, 1, ez * 2]} position={[0, 0, 0]} receiveShadow /><mesh geometry={turned("shore", [[1.24, -2.4], [1.12, -0.95], [1.04, -0.3], [0.99, -0.03]], 72)} material={mat("#dcc89a", 0, 1, "dirt")} scale={[ex, 1, ez]} receiveShadow dispose={null} /><mesh geometry={GEO.DISC} material={mat("#eef6f6", 0, 0.34, "matte")} scale={[ex * 2.34, 1, ez * 2.34]} position={[0, -1.07, 0]} />
      <mesh geometry={curb} material={mat("#fff0e0", 0, 1, "slab")} rotation={[-Math.PI / 2, 0, 0]} scale={[rx, rz, 1]} position={[0, 0.02, 0]} receiveShadow /><mesh geometry={road} material={mat("#a9a6cc", 0, 1, "asphalt")} rotation={[-Math.PI / 2, 0, 0]} scale={[rx, rz, 1]} position={[0, 0.035, 0]} receiveShadow />
      {dash.map(({ a }, i) => i % 2 === 0 && <mesh key={i} geometry={GEO.BOX} material={mat("#f1ede2", 0, 1, "matte")} scale={[0.12, 0.012, 0.75]} position={[Math.sin(a) * rx * 0.97, 0.045, Math.cos(a) * rz * 0.97]} rotation={[0, Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz), 0]} />)}
      <Trees at={green.trees} /><Bushes at={green.bushes} /><Tufts at={green.tufts} /><Flowers at={green.flowers} /><Boulders at={green.rocks} />
      <group scale={(inner / 5) * 0.86}><Basin /><BasinWater /><Jets /></group>
    </group>
  );
};

interface Live { auto: number; goal: Vec | null; press: boolean; car: Car }
function Scene({ p, g, live, arrive }: { p: StageProps; g: Quest; live: RefObject<Live>; arrive: (i: number) => void }) {
  const { camera, size } = useThree(), aspect = size.width / size.height, tall = aspect < 1, plan = useMemo(() => townPlan(tall), [tall]);
  const stops = useMemo(() => stopsFor(plan, p.index, p.round.options.length), [plan, p.index, p.round.options.length]);
  const truck = useRef<Group>(null), wheels = useRef<Group>(null), box = useRef<Group>(null), ducks = useRef<Group>(null), spark = useRef<SparkApi | null>(null), shade = useRef<Group>(null);
  const motion = useRef<Motion>({ run: 0, air: false, mood: "idle", posture: "SIT", act: "watch" }), held = useHeldKeys(), armed = useRef<boolean[]>([]), spin = useRef(0), after = useRef(0), look = useRef(new Vector3()), dust = useRef(0), flock = useRef([0.6, 2.5, 4.4].map((a) => ({ a, up: 0, vy: 0 })));
  const inkless = useRef<Mesh>(null);
  useLayoutEffect(() => { if (camera instanceof PerspectiveCamera) { camera.fov = tall ? 52 : 40; camera.updateProjectionMatrix(); } }, [camera, tall]);
  useEffect(() => { armed.current = stops.map((s) => Math.hypot(s.stop.x - live.current.car.x, s.stop.z - live.current.car.z) > STOP_R + 0.4); after.current = 0; }, [stops]);
  useEffect(() => {
    if (!g.done) return;
    motion.current.mood = g.hit ? "cheer" : "sad"; motion.current.act = null;
    if (g.hit) { const s = stops[g.hitIdx]!; setTimeout(() => spark.current?.emit(s.house.x, 3.6, s.house.z, { n: 60, v: 8, size: 0.36, life: 1.3, g: 7, c: ["#ffd35c", "#ff6aa8", "#42b8ff", "#2ed99a", "#ffffff"] }), 420); }
    const w = setTimeout(() => { motion.current.mood = "idle"; motion.current.act = "watch"; }, 1400); return () => clearTimeout(w);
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
  const sky = SKIES[Math.floor(p.index / 4) % 2]!, active = new Map(stops.map((s, i) => [s.k, i]));
  return (
    <>
      <Sky look={sky} near={60} far={170} /><Lights sky="#f2f7ff" ground="#c2e89a" sun={sky.sun} area={24} />
      <group dispose={null}>
        <group onPointerDown={(e) => { live.current.press = true; press(e); }} onPointerMove={press}><mesh ref={inkless} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} visible={false}><planeGeometry args={[90, 90]} /><meshBasicMaterial /></mesh></group>
        <Island plan={plan} />
        {plan.lots.map((l, k) => { const i = active.get(k); return <group key={k} position={[l.house.x, 0, l.house.z]} rotation={[0, l.face, 0]} scale={plan.size}><Cottage i={k} lit={i !== undefined && g.done && g.hit && i === g.hitIdx} open={i !== undefined && g.done && g.hit && i === g.hitIdx} /></group>; })}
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
        <View camera={{ fov: 40, near: 1, far: 260, position: [0, 21, 23] }} onLost={onLost} aria-hidden>
          <Scene p={p} g={g} live={live} arrive={arrive} />
        </View>
        <StageOverlay p={p} g={g} bossKey="arcade.ship_boss" />
      </div>
      <StageControls p={p} g={g} choose={choose} label={t("arcade.ship_pick")} hint={t("arcade.ship_hint")} />
    </div>
  );
}
