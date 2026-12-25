"use client";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Sign } from "./Buildings";
import type { Vec2 } from "./layout";
import { Blob } from "./parts";
import { CAST } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, turned, type Part } from "./Solid";
import { pick, ROAD_Z, STAGES, towardCamera, type Carry, type Cast } from "./street-plan";

/* ---------- đồ vật ---------- */
const bottle = (x: number, y: number, z: number, c: string, lie = true): Part[] => { const r: [number, number, number] = lie ? [0, x * 3, Math.PI / 2] : [0, 0, 0], d = lie ? [Math.cos(x * 3), 0, -Math.sin(x * 3)] : [0, 1, 0]; return [{ g: "TUBE", c, m: "gloss", s: [0.15, 0.34, 0.15], p: [x, y, z], r }, { g: "TUBE", c: "#ffffff", s: [0.07, 0.1, 0.07], p: [x - d[0]! * 0.2, y + d[1]! * 0.2, z - d[2]! * 0.2], r }]; };
const fruit = (n: number, c: string, x: number, y: number, z: number): Part[] => Array.from({ length: n }, (_, i): Part => ({ g: "BALL", c, m: "gloss", s: 0.2, p: [x + (i % 4) * 0.19 - 0.28, y + (i > 7 ? 0.15 : 0), z + (Math.floor(i / 4) % 2) * 0.19] }));
/** Món nhân vật đang cầm; gốc = bàn tay. */
const HANDS: Record<Carry, ReactNode> = {
  wallet: <Solid id="s-wallet" parts={() => [{ c: "#8a4b2a", s: [0.24, 0.17, 0.06] }, { c: "#a9643c", s: [0.25, 0.07, 0.07], p: [0, 0.05, 0] }, { g: "BALL", c: "#ffd257", m: "metal", s: 0.04, p: [0, 0.02, 0.04] }]} />,
  card: <Solid id="s-card" parts={() => [{ c: "#ffffff", s: [0.24, 0.15, 0.015] }, { c: "#3f7fd8", s: [0.07, 0.08, 0.02], p: [-0.06, 0, 0.003] }, { c: "#8b8494", s: [0.09, 0.012, 0.02], p: [0.05, 0.03, 0.003] }, { c: "#8b8494", s: [0.09, 0.012, 0.02], p: [0.05, -0.01, 0.003] }]} />,
  map: <Solid id="s-map" rotation={[-0.5, 0, 0]} parts={() => [{ c: "#fff6dc", s: [0.52, 0.36, 0.015] }, { c: "#8fd694", s: [0.2, 0.14, 0.02], p: [-0.12, 0.07, 0.003] }, { c: "#6cc4f2", s: [0.16, 0.1, 0.02], p: [0.14, -0.08, 0.003] }, { c: "#ff7f6a", s: [0.46, 0.025, 0.022], p: [0, -0.01, 0.003], r: [0, 0, 0.3] }]} />,
  money: <Solid id="s-money" parts={() => [{ c: "#7cc08a", s: [0.28, 0.13, 0.012], r: [0, 0, 0.15] }, { c: "#a5dcae", s: [0.28, 0.13, 0.012], p: [0, 0.01, -0.02], r: [0, 0, -0.12] }, { g: "BALL", c: "#fff6dc", s: [0.08, 0.08, 0.02], p: [0, 0, 0.006] }]} />,
  fruitbag: <Solid id="s-bag" position={[0, -0.12, 0.02]} parts={() => [{ c: "#d9a566", m: "matte", s: [0.32, 0.34, 0.2] }, ...fruit(4, "#f0463c", 0, 0.2, 0)]} />,
  gloves: <Solid id="s-gloves" position={[0, -0.02, 0]} parts={() => [{ g: "BALL", c: "#ffd23c", m: "matte", s: [0.16, 0.18, 0.18] }, { g: "TUBE", c: "#ffbf1f", m: "matte", s: [0.17, 0.07, 0.17], p: [0.03, -0.07, -0.05] }]} />,
  bottle: <Solid id="s-bottle" position={[0, 0.06, 0]} parts={() => [...bottle(0, 0, 0, "#5cc8a0", false), ...bottle(0.13, -0.03, -0.03, "#6cb8f2", false)]} />,
  ticket: <Solid id="s-ticket" parts={() => [{ c: "#ffe08a", s: [0.28, 0.13, 0.015] }, { c: "#e0483f", s: [0.05, 0.13, 0.02], p: [0.1, 0, 0] }]} />,
  menu: <Solid id="s-menu" rotation={[-0.3, 0, 0]} parts={() => [{ c: "#7a3f2a", s: [0.3, 0.38, 0.03] }, { c: "#fff6dc", s: [0.25, 0.32, 0.035], p: [0, 0, 0.002] }, ...[0.1, 0.04, -0.02, -0.08].map((y): Part => ({ c: "#a08a78", s: [0.17, 0.014, 0.04], p: [0, y, 0.003] }))]} />,
};
export const carrying = (id: string, at: number): ReactNode => { const c = pick(STAGES[id]!.carry, at); return c ? HANDS[c] : null; };

const Road = () => <Solid id="s-road" position={[0, 0, ROAD_Z]} parts={() => [{ c: "#6d7280", m: "asphalt", s: [13, 0.05, 2.8], p: [0, 0.02, 0] }, ...[-1, 1].map((d): Part => ({ c: "#fff3df", m: "slab", s: [13, 0.1, 0.16], p: [0, 0.04, d * 1.46] })), ...[-5.4, -3.8, 2.6, 4.2, 5.6].map((x): Part => ({ c: "#ffffff", s: [0.8, 0.02, 0.1], p: [x, 0.05, 0] }))]} />;
const Zebra = () => <Solid id="s-zebra" position={[-0.4, 0, ROAD_Z]} parts={() => Array.from({ length: 6 }, (_, i): Part => ({ c: "#ffffff", s: [2.4, 0.02, 0.26], p: [0, 0.056, -1.15 + i * 0.46] }))} />;
function TrafficLight({ green }: { green: boolean }) {
  const lamp = (on: boolean, c: string, off: string): Pick<Part, "c" | "glow"> => (on ? { c, glow: 1.2 } : { c: off });
  return <group position={[1.35, 0, 4.7]}><Blob r={0.4} /><Solid key={String(green)} id={`s-light${green}`} parts={() => [{ g: "TUBE", c: "#5a6478", s: [0.11, 2.3, 0.11], p: [0, 1.15, 0] }, { c: "#3a4254", s: [0.44, 1.05, 0.3], p: [0, 2.55, 0] }, { g: "BALL", ...lamp(!green, "#ff4a3d", "#5c2a2a"), s: [0.3, 0.3, 0.14], p: [0, 2.82, 0.16] }, { g: "BALL", ...lamp(green, "#3fe07a", "#23482f"), s: [0.3, 0.3, 0.14], p: [0, 2.3, 0.16] }]} /></group>;
}
const wheels = (xs: number[], z: number, r: number): Part[] => xs.flatMap((x) => [-1, 1].flatMap((d): Part[] => [{ g: "TUBE", c: "#2b2d36", m: "matte", s: [r * 2, 0.2, r * 2], p: [x, r, d * z], r: [Math.PI / 2, 0, 0] }, { g: "TUBE", c: "#dfe5ee", m: "metal", s: [r, 0.22, r], p: [x, r, d * z], r: [Math.PI / 2, 0, 0] }]));
const car = (): Part[] => [{ c: "#ff8a4c", m: "enamel", s: [2, 0.5, 1.05], p: [0, 0.5, 0] }, { c: "#ff8a4c", m: "enamel", s: [1.1, 0.46, 0.95], p: [-0.1, 0.92, 0] }, { c: "#bfe6fa", m: "gloss", s: [0.9, 0.32, 0.99], p: [-0.1, 0.94, 0] }, { c: "#bfe6fa", m: "gloss", s: [1.14, 0.32, 0.8], p: [-0.1, 0.94, 0] }, { g: "BALL", c: "#fff3c4", glow: 0.6, s: 0.16, p: [1, 0.55, 0.34] }, { g: "BALL", c: "#fff3c4", glow: 0.6, s: 0.16, p: [1, 0.55, -0.34] }, ...wheels([-0.62, 0.62], 0.46, 0.22)];
const bus = (): Part[] => [{ c: "#ffc233", m: "enamel", s: [4.8, 1.75, 1.7], p: [0, 1.25, 0] }, { c: "#fff6e0", m: "enamel", s: [4.7, 0.16, 1.6], p: [0, 2.18, 0] }, { c: "#e0483f", m: "enamel", s: [4.84, 0.14, 1.74], p: [0, 0.82, 0] },
  ...[-1.9, -0.95, 1.05, 1.9].flatMap((x) => [-1, 1].map((d): Part => ({ c: "#a9dcf5", m: "gloss", s: [0.76, 0.66, 0.06], p: [x, 1.55, d * 0.85] }))), { c: "#a9dcf5", m: "gloss", s: [0.06, 0.8, 1.4], p: [2.39, 1.5, 0] }, { c: "#7a5a2a", s: [0.82, 1.5, 0.05], p: [0.05, 1.2, 0.85] }, { c: "#a9dcf5", m: "gloss", s: [0.32, 1.1, 0.08], p: [-0.14, 1.28, 0.85] }, { c: "#a9dcf5", m: "gloss", s: [0.32, 1.1, 0.08], p: [0.24, 1.28, 0.85] },
  { g: "BALL", c: "#fff3c4", glow: 0.6, s: 0.22, p: [2.4, 0.75, 0.55] }, { g: "BALL", c: "#fff3c4", glow: 0.6, s: 0.22, p: [2.4, 0.75, -0.55] }, ...wheels([-1.5, 1.5], 0.76, 0.34)];
/** Xe chạy tới chỗ đỗ rồi dừng. */
function Drive({ from, to, z, children }: { from: number; to: number; z: number; children: ReactNode }) {
  const g = useRef<Group>(null), x = useRef(from);
  useFrame((_, dt) => { x.current += (to - x.current) * Math.min(1, dt * 1.6); if (g.current) g.current.position.x = x.current; });
  return <group ref={g} position={[from, 0, z]}><Blob r={1.2} />{children}</group>;
}
const Stall = () => <group position={[-2.1, 0, 5]}><Blob r={1.5} /><Solid id="s-stall" parts={() => [{ c: "#c98650", m: "wood", s: [2.5, 0.72, 0.8], p: [0, 0.36, 0] }, { c: "#e0a86a", m: "wood", s: [2.6, 0.08, 0.95], p: [0, 0.75, 0.03] },
  ...[-1.2, 1.2].map((x): Part => ({ g: "TUBE", c: "#ffffff", s: [0.08, 2.35, 0.08], p: [x, 1.2, -0.42] })), ...Array.from({ length: 8 }, (_, i): Part => ({ c: i % 2 ? "#ffffff" : "#ff6a5a", m: "fabric", s: [0.33, 0.05, 1.25], p: [-1.155 + i * 0.33, 2.32, 0], r: [0.28, 0, 0] })),
  ...[-0.8, 0, 0.8].map((x): Part => ({ c: "#a86f3a", m: "wood", s: [0.74, 0.14, 0.5], p: [x, 0.85, 0.1] })), ...fruit(10, "#f0463c", -0.8, 0.98, 0.02), ...fruit(10, "#ff9d2e", 0, 0.98, 0.02), ...fruit(10, "#8fd04f", 0.8, 0.98, 0.02)]} /></group>;
const Bin = ({ full }: { full: boolean }) => <group position={[-1.9, 0, 5.2]}><Blob r={0.6} /><Solid key={String(full)} id={`s-bin${full}`} parts={() => [{ g: turned("sbin", [[0, 0.02], [0.3, 0.02], [0.38, 0.85], [0.42, 0.87], [0.42, 0.95], [0.34, 0.95], [0.3, 0.5], [0, 0.5]]), c: "#3fae78", m: "enamel", s: 1 }, { c: "#ffffff", s: [0.26, 0.26, 0.02], p: [0, 0.52, 0.355], r: [-0.09, 0, Math.PI / 4] }, ...(full ? [...bottle(-0.08, 0.9, 0.05, "#5cc8a0", false), ...bottle(0.1, 0.88, -0.05, "#6cb8f2", false), ...bottle(0, 0.86, -0.14, "#ff9d6a", false)] : [])]} /></group>;
const Cafe = ({ at }: { at: number }) => <group position={[-0.75, 0, 6.95]}><Blob r={0.9} /><Solid id="s-table" parts={() => [{ g: "TUBE", c: "#ffffff", m: "enamel", s: [0.95, 0.06, 0.95], p: [0, 0.68, 0] }, { g: "TUBE", c: "#8d94ad", m: "metal", s: [0.09, 0.66, 0.09], p: [0, 0.34, 0] }, { g: "TUBE", c: "#8d94ad", m: "metal", s: [0.5, 0.05, 0.5], p: [0, 0.03, 0] }]} />
  {at >= 3 && <Solid id="s-coffee" position={[0.12, 0.71, 0.05]} parts={() => [{ g: "TUBE", c: "#6b3f22", m: "gloss", s: [0.17, 0.24, 0.17], p: [0, 0.12, 0] }, { g: "TUBE", c: "#f3e2c8", m: "gloss", s: [0.18, 0.05, 0.18], p: [0, 0.26, 0] }, { c: "#e6f6ff", m: "gloss", s: [0.08, 0.08, 0.08], p: [0.02, 0.3, 0], r: [0.4, 0.5, 0] }, { g: "TUBE", c: "#ff6a5a", s: [0.025, 0.4, 0.025], p: [0.04, 0.3, 0], r: [0, 0, -0.2] }]} />}
  {at >= 4 && <Solid id="s-bill" position={[-0.2, 0.72, 0.12]} parts={() => [{ c: "#ffffff", s: [0.2, 0.012, 0.3] }, ...[-0.08, -0.03, 0.02, 0.07].map((z): Part => ({ c: "#8b8494", s: [0.12, 0.014, 0.014], p: [0, 0.002, z] }))]} />}</group>;
function Props({ id, at, night }: { id: string; at: number; night: boolean }) {
  if (id === "CROSS") return <><Road /><Zebra /><TrafficLight green={at >= 2} /><Drive from={-9} to={-3.4} z={ROAD_Z}><Solid id="s-car" parts={car} /></Drive></>;
  if (id === "TOURIST") return <><Solid id="s-case" position={[-2.35, 0, 5.75]} parts={() => [{ c: "#3fa3f0", m: "enamel", s: [0.5, 0.66, 0.26], p: [0, 0.42, 0] }, { c: "#2b7fc8", s: [0.52, 0.05, 0.28], p: [0, 0.5, 0] }, { g: "TUBE", c: "#8d94ad", s: [0.04, 0.4, 0.04], p: [-0.12, 0.9, 0] }, { g: "TUBE", c: "#8d94ad", s: [0.04, 0.4, 0.04], p: [0.12, 0.9, 0] }, { c: "#4a4d5a", s: [0.32, 0.06, 0.07], p: [0, 1.1, 0] }]} />{at >= 4 && <group position={[-3.2, 0, 4.9]}><Solid id="s-post" parts={() => [{ g: "TUBE", c: "#6b7694", s: [0.09, 2.2, 0.09], p: [0, 1.1, 0] }]} /><Sign text="← HOTEL" w={1.5} h={0.4} bg="#24694a" position={[0, 2.1, 0.08]} night={night} /></group>}</>;
  if (id === "WALLET") return at < 1 ? <group position={[-1.2, 0.05, 5.8]} rotation={[-Math.PI / 2, 0, 0.5]} scale={1.5}>{HANDS.wallet}</group> : null;
  if (id === "FRUIT") return <Stall />;
  if (id === "TRASH") return <><Bin full={at >= 3} />{at < 2 && <Solid id="s-litter" parts={() => [...bottle(-1.2, 0.09, 6.3, "#5cc8a0"), ...bottle(-0.75, 0.09, 5.5, "#6cb8f2"), ...bottle(-1.6, 0.09, 6.7, "#ff9d6a")]} />}</>;
  if (id === "BUS") return <><Road /><Drive from={-12} to={-1.3} z={ROAD_Z}><Solid id="s-bus" parts={bus} /><Sign text="AIRPORT" w={1.5} h={0.26} bg="#2b3138" fg="#ffd257" position={[1.3, 1.98, 0.87]} night={night} /></Drive><group position={[-3.1, 0, 8]}><Blob r={0.4} /><Solid id="s-stop" parts={() => [{ g: "TUBE", c: "#5a6478", s: [0.09, 2.3, 0.09], p: [0, 1.15, 0] }]} /><Sign text="BUS STOP" w={1.1} h={0.36} bg="#2467ae" position={[0, 2.2, 0.08]} night={night} /></group></>;
  if (id === "CAFE") return <><Cafe at={at} /><group position={[-3.1, 0, 4.9]}><Solid id="s-cafe" parts={() => [{ g: "TUBE", c: "#8a5a34", s: [0.1, 1.5, 0.1], p: [0, 0.75, 0] }]} /><Sign text="CAFE" w={1.2} h={0.44} bg="#7a3f2a" position={[0, 1.5, 0.08]} night={night} /></group></>;
  return null;
}

/* ---------- người ---------- */
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function Actor({ who, at, me, eye, hold }: { who: Cast; at: number; me: RefObject<{ pos: Vec2 }>; /** ghi chỗ đang đứng để người chơi nhìn theo */ eye?: RefObject<Vec2 | null>; hold?: ReactNode }) {
  const g = useRef<Group>(null), to = pick(who.at, at), pos = useRef<Vec2>({ ...(who.enter ?? to) }), m = useRef<Motion>({ run: 0, air: false, mood: "idle", feel: "OK" }), since = useRef(-1), step = useRef(-1);
  useEffect(() => () => { if (eye) eye.current = null; }, [eye]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), t = clock.elapsedTime, p = pos.current, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), go = d > 0.04, o = m.current;
    if (step.current !== at) { step.current = at; since.current = t; }
    if (go) { const k = Math.min(1, (1.5 * dt) / d); p.x += dx * k; p.z += dz * k; }
    // người chơi nói xong một nhịp thì người kia mới đáp
    const e = t - since.current, talks = !!who.speaks && e > (at ? 1.4 : 0.3) && e < (at ? 4 : 3);
    o.run += ((go ? 0.6 : 0) - o.run) * Math.min(1, dt * 8); o.talk = talks; o.act = talks ? "talk" : at >= 4 ? "wave" : who.mood === "cry" && at < 1 ? "cry" : null; o.feel = at >= 4 ? "HAPPY" : who.mood === "cry" && at < 3 ? "SAD" : "OK";
    if (eye) eye.current = p;
    if (!g.current) return;
    const f = go ? Math.atan2(dx, dz) : towardCamera(Math.atan2(me.current.pos.x - p.x, me.current.pos.z - p.z));
    g.current.position.set(p.x, 0, p.z); g.current.rotation.y += turn(f - g.current.rotation.y) * Math.min(1, dt * 7);
  });
  return <group ref={g} position={[pos.current.x, 0, pos.current.z]}><Blob r={0.5} /><Person motion={m} look={CAST[who.look]!} hold={hold} /></group>;
}
const CANE = <Solid id="s-cane" parts={() => [{ g: "TUBE", c: "#8a5a34", m: "wood", s: [0.045, 0.7, 0.045], p: [0, -0.3, 0] }, { g: "BALL", c: "#6b4026", m: "wood", s: [0.08, 0.07, 0.14], p: [0, 0.06, 0] }]} />;
const held = (id: string, who: string, at: number): ReactNode => (who === "GRANNY" ? CANE : id === "TOURIST" && at !== 1 && at < 4 ? HANDS.map : id === "WALLET" && at >= 4 ? HANDS.wallet : undefined);

/** Cảnh của tình huống đang chơi: người, xe, đồ vật đổi theo số bước đã xong (`at`). */
export function StreetSet({ id, at, me, eye, night }: { id: string; at: number; me: RefObject<{ pos: Vec2 }>; eye: RefObject<Vec2 | null>; night: boolean }) {
  const s = STAGES[id]; if (!s) return null;
  return <group dispose={null}><Props id={id} at={at} night={night} />{s.cast.map((c, i) => (at >= (c.from ?? 0) && at <= (c.until ?? 9) ? <Actor key={`${id}${c.look}`} who={c} at={at} me={me} eye={i === 0 ? eye : undefined} hold={held(id, c.look, at)} /> : null))}</group>;
}
