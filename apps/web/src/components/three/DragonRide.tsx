"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { DoubleSide, MeshBasicMaterial, Object3D, PerspectiveCamera, Vector3, type Group, type InstancedMesh, type Mesh } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useHeldKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { haptic, playSfx } from "@/lib/sfx";
import { BABIES, Dragon, MOTHER, STORM, useSpine, type Spine } from "./Dragon";
import { EGG, eggMat, Glow, ROCKS, SHELL_BOTTOM, SHELL_TOP, Sky, Sparks, Wind, type SkyLook, type SparkApi } from "./kit";
import { Owl, type OwlMotion } from "./Owl";
import { Ball, ContextGuard, Cone, GEO, INK, Ink, Lights, mat, PerfGuard, startDpr, Tube, useSign } from "./parts";

export const SIGN = ["#1c6fb8", "#6b45d6", "#a85a08", "#b0306a"];
const EGGS: [string, string, string][] = [["#bfe9ff", "#4aa8ea", "#ffffff"], ["#e6d4ff", "#9a6bea", "#ffffff"], ["#ffe3a3", "#f79a2e", "#fff6dd"], ["#ffd0e4", "#ee5f9c", "#ffffff"]];
const FAR = -25, NEAR = -9, READY = 750, SHOT = 0.34, SPEED = 26;

interface Realm extends SkyLook { sea: string; grass: string; rock: string; leaf: string; leaf2: string; cloud: string }
/** Ba miền trời: bình minh → ban ngày → đêm sao, đổi dần theo số câu. */
const REALMS: Realm[] = [
  { top: "#3f6fd0", mid: "#ffc49a", low: "#ff9f8a", sun: "#ffb36b", sunAt: [-0.35, 0.16, -1], stars: 0, sea: "#ffb7a0", grass: "#8fcf6a", rock: "#a3705c", leaf: "#ff9db8", leaf2: "#ffc3d3", cloud: "#ffe9dc" },
  { top: "#1f7fe0", mid: "#a9e4ff", low: "#5cc3ee", sun: "#fff0b8", sunAt: [0.5, 0.5, -1], stars: 0, sea: "#5fc6ee", grass: "#74cc5e", rock: "#9a7657", leaf: "#3fa75c", leaf2: "#62c26d", cloud: "#ffffff" },
  { top: "#0d1240", mid: "#5a3f9e", low: "#2a2468", sun: "#b9a6ff", sunAt: [0.3, 0.42, -1], stars: 1, sea: "#3a3488", grass: "#3f9c86", rock: "#5c4a86", leaf: "#7be0d0", leaf2: "#b48cf2", cloud: "#8f86d8" },
];
const realmOf = (i: number) => (i < 4 ? 0 : i < 8 ? 1 : 2);

/** Đảo bay và biển mây trôi ngược về sau lưng. */
function World({ r }: { r: Realm }) {
  const isles = useRef<Group>(null), puffs = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  const list = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (19 + ((i * 7) % 5) * 5), y: -6 + ((i * 5) % 7) * 2.1, z: (i / 11) * 150, s: 1.6 + ((i * 3) % 4) * 0.9 })), []);
  useFrame(({ clock }) => {
    const e = clock.elapsedTime, d = e * SPEED;
    isles.current?.children.forEach((g, i) => { const it = list[i]!; g.position.set(it.x, it.y + Math.sin(e * 0.7 + i) * 0.4, ((it.z + d * 0.8) % 150) - 132); });
    const m = puffs.current;
    if (m) { for (let i = 0; i < 90; i++) { const s = 4 + ((i * 7) % 6) * 1.5; o.position.set(((i * 37) % 120) - 60, -11 - ((i * 3) % 4), (((i * 53) % 150) + d * 0.6) % 150 - 130); o.scale.set(s * 1.7, s * 0.75, s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; }
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -13, -60]}><planeGeometry args={[400, 300]} /><meshBasicMaterial color={r.sea} /></mesh>
      <instancedMesh ref={puffs} args={[GEO.BALL, mat(r.cloud, 0.22), 90]} frustumCulled={false} />
      <group ref={isles}>
        {list.map((it, i) => (
          <group key={i} scale={it.s} rotation={[0, i * 1.7, 0]}>
            <mesh geometry={ROCKS[i % 3]} material={mat(r.rock)} scale={[2, 3.4, 2]} position={[0, -1.7, 0]} />
            <mesh geometry={GEO.TUBE} material={mat(r.grass)} scale={[4.15, 0.42, 4.15]} position={[0, 0.06, 0]} /><mesh geometry={GEO.TUBE} material={INK} scale={[4.35, 0.5, 4.35]} position={[0, 0.04, 0]} />
            <Ball c={r.grass} s={[2.2, 0.9, 1.8]} position={[-0.6, 0.2, 0.5]} />
            {i % 3 === 0 ? <Ink w={0.08}>{[[-0.7, 1.5], [0.8, 1.15]].map(([x, h]) => <group key={x} position={[x!, 0.2, -0.3]}><Tube c="#e9dcc2" s={[0.5, h! * 2, 0.5]} position={[0, h!, 0]} /><Tube c="#cbb894" s={[0.72, 0.18, 0.72]} position={[0, h! * 2, 0]} /></group>)}</Ink>
              : <Ink w={0.09}><Tube c="#7d5238" s={[0.3, 1.5, 0.3]} position={[0.5, 0.9, 0]} /><Ball c={r.leaf} s={[1.9, 1.6, 1.8]} position={[0.5, 2.1, 0]} /><Ball c={r.leaf2} s={[1.2, 1, 1.1]} position={[1, 2.75, 0.2]} />{i % 2 === 0 && <Cone c={r.leaf2} s={[1.1, 1.9, 1.1]} position={[-0.9, 1.2, -0.4]} />}</Ink>}
          </group>
        ))}
      </group>
    </group>
  );
}

const PLATE_W = 3.5;
function Egg({ p, g, i, at, size }: { p: StageProps; g: Quest; i: number; at: [number, number]; size: number }) {
  const word = p.round.options[i]!, isAnswer = word === p.round.answer, chosen = g.done && i === g.hitIdx, good = g.done && isAnswer, bad = chosen && !g.hit;
  const tex = useSign(word, g.done ? (isAnswer ? "#0f7f54" : bad ? "#c81e42" : "#59607c") : g.boss ? "#8a5200" : SIGN[i % 4]!);
  const c = EGGS[i % 4]!, m = g.boss ? eggMat("#fff3b8", "#f5a81c", "#fffbe0", true) : eggMat(...c);
  const egg = useRef<Group>(null), top = useRef<Group>(null), bottom = useRef<Group>(null), bubble = useRef<Mesh>(null), crack = useRef(0);
  const glass = useMemo(() => new MeshBasicMaterial({ color: g.boss ? "#ffe59a" : "#e4f6ff", transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }), [g.boss]);
  useEffect(() => () => glass.dispose(), [glass]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime;
    crack.current = good && g.hit ? Math.min(1, crack.current + dt * 2.6) : 0;
    const k = crack.current;
    if (egg.current) { egg.current.rotation.y = e * 0.7 + i; egg.current.rotation.z = bad ? Math.sin(e * 40) * 0.2 : Math.sin(e * 2 + i) * 0.1; egg.current.visible = k === 0; }
    if (top.current && bottom.current) { top.current.visible = bottom.current.visible = k > 0 && k < 1; top.current.position.set(k * 1.6, k * 2.4 - k * k, 0); top.current.rotation.z = -k * 3; bottom.current.position.set(-k * 0.8, -k * k * 5, 0); bottom.current.rotation.z = k * 2; }
    if (bubble.current) { bubble.current.visible = !(chosen || good); bubble.current.scale.setScalar(3.5 + Math.sin(e * 3 + i) * 0.08); }
  });
  return (
    <group visible={!g.hidden.includes(word)} position={[at[0], at[1], 0]} scale={size}>
      <Glow c={g.boss ? "#ffcf4a" : c[1]} s={6.4} opacity={0.5} />
      <mesh ref={bubble} geometry={GEO.BALL} material={glass}><mesh geometry={GEO.BALL} material={mat("#ffffff", 0.9, 0.85)} scale={[0.16, 0.09, 0.05]} position={[-0.2, 0.28, 0.36]} rotation={[0, 0, 0.6]} /></mesh>
      <group ref={egg} scale={1.18}><mesh geometry={EGG} material={m} /><mesh geometry={EGG} material={INK} scale={1.06} /></group>
      <group ref={top} visible={false} scale={1.18}><mesh geometry={SHELL_TOP} material={m} /></group><group ref={bottom} visible={false} scale={1.18}><mesh geometry={SHELL_BOTTOM} material={m} /></group>
      <mesh position={[0, -1.75, 1.5]} renderOrder={5}><planeGeometry args={[PLATE_W, PLATE_W * 0.422]} /><meshBasicMaterial map={tex} transparent fog={false} depthTest={false} /></mesh>
    </group>
  );
}

/** Đàn rồng con đã nở, bay thành hình chữ V sau rồng mẹ. Con mới nở bay từ chỗ quả trứng về hàng. */
function Flock({ n, born, lead, spine }: { n: number; born: RefObject<Vector3>; lead: RefObject<Vector3>; spine: Spine }) {
  const ref = useRef<Group>(null), seen = useRef(0), flap = useRef(0);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime, gs = ref.current?.children;
    flap.current = e * 13;
    if (!gs) return;
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i]!, side = i % 2 ? 1 : -1, row = Math.floor(i / 2) + 1, L = lead.current;
      if (i >= seen.current) g.position.copy(born.current);
      const x = L.x + side * (1.9 + row * 0.95), y = L.y + 0.5 + row * 0.28 + Math.sin(e * 2.6 + i * 1.3) * 0.22, z = 0.6 + row * 0.75, k = 1 - Math.exp(-dt * (2.2 + i * 0.15));
      g.position.x += (x - g.position.x) * k; g.position.y += (y - g.position.y) * k; g.position.z += (z - g.position.z) * k; g.rotation.z = (g.position.x - x) * 0.12;
    }
    seen.current = gs.length;
  });
  return <group ref={ref}>{Array.from({ length: Math.min(8, n) }, (_, i) => <group key={i} scale={0.34}><Dragon baby look={BABIES[i % BABIES.length]!} spine={spine} flap={flap} /></group>)}</group>;
}

interface Live { ax: number; ay: number; shot: { t: number; i: number; from: Vector3; to: Vector3 } | null; wantFire: number | null; free: boolean }
interface SceneProps { p: StageProps; g: Quest; live: RefObject<Live>; land: (i: number) => void }

function Scene({ p, g, live, land }: SceneProps) {
  const { camera, size } = useThree(), aspect = size.width / size.height, tall = aspect < 1, n = p.round.options.length;
  const at = useMemo<[number, number][]>(() => (tall ? [[-2.75, 7.5], [2.75, 7.1], [-2.75, 2.2], [2.75, 1.8]] : [[-7.1, 3.1], [-2.4, 4.7], [2.4, 3.9], [7.1, 4.9]]).slice(0, n) as [number, number][], [tall, n]);
  const eggs = useRef<Group>(null), hero = useRef<Group>(null), ball = useRef<Group>(null), aim = useRef<Group>(null), foe = useRef<Group>(null);
  const spark = useRef<SparkApi | null>(null), lead = useRef(new Vector3(0, 0.4, 0)), born = useRef(new Vector3(0, 4, NEAR)), flap = useRef(0), foeFlap = useRef(0), shake = useRef(0), out = useRef(0);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" }), v = useMemo(() => new Vector3(), []);
  const spine = useSpine(), small = useSpine(1.8), held = useHeldKeys();
  const r = REALMS[realmOf(p.index)]!;
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = tall ? 66 : Math.max(42, Math.min(60, 80 / aspect)); camera.updateProjectionMatrix();
  }, [camera, aspect, tall]);
  useEffect(() => {
    if (!g.done) { out.current = 0; return; }
    motion.current.mood = g.hit ? "cheer" : "sad";
    const wait = setTimeout(() => { motion.current.mood = "idle"; }, 1200);
    const i = g.hit ? g.hitIdx : g.hitIdx >= 0 ? g.hitIdx : 0, a = at[i]!, z = eggs.current?.position.z ?? NEAR;
    if (g.hit) { born.current.set(a[0], a[1], z); spark.current?.emit(a[0], a[1], z + 1, { n: 46, v: 9, size: 0.34, life: 1, g: 6, c: ["#ffffff", "#ffd35c", EGGS[i % 4]![1], "#7dffc9"] }); }
    else { shake.current = 1; if (g.hitIdx >= 0) spark.current?.emit(a[0], a[1], z + 1, { n: 30, v: 7, size: 0.5, life: 1.1, g: -1, c: ["#3b2a5c", "#6a4a9c", "#1c1433"] }); }
    return () => clearTimeout(wait);
  }, [g.done]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime, L = live.current, H = lead.current;
    const k = held(); if (k.x || k.y) { L.ax = Math.max(-0.95, Math.min(0.95, L.ax + k.x * dt * 1.5)); L.ay = Math.max(-0.5, Math.min(0.85, L.ay + k.y * dt * 1.5)); }
    flap.current += dt * (6 + Math.sin(e * 0.8) * 1.6); foeFlap.current += dt * 5;
    const hx = L.ax * (tall ? 1.7 : 4.6), hy = 0.1 + L.ay * 1.3 + Math.sin(e * 1.7) * 0.16;
    H.x += (hx - H.x) * Math.min(1, dt * 4.5); H.y += (hy - H.y) * Math.min(1, dt * 4.5);
    if (hero.current) { hero.current.position.set(H.x, H.y, 0); hero.current.rotation.set(-0.08 + L.ay * 0.18, -(hx - H.x) * 0.1 - L.ax * 0.16, -(hx - H.x) * 0.22); }
    // cụm trứng: lao vào từ xa, tiến dần tới gần; trả lời xong thì vụt qua
    if (g.done) out.current += dt;
    const enter = Math.min(1, Math.max(0, 1 - (g.readyAt.current - performance.now()) / READY)), ease = 1 - (1 - enter) ** 3;
    if (eggs.current) {
      const base = FAR + (NEAR - FAR) * (p.unlimited ? 0.75 : 0.35 + g.progress.current * 0.65), leave = Math.max(0, out.current - (g.hit ? 0.55 : 1.9));
      eggs.current.position.set(0, 0, base - (1 - ease) * 90 + leave * leave * 130); eggs.current.visible = eggs.current.position.z < 9;
      eggs.current.children.forEach((c, i) => { const s = (base - 9.5) / (NEAR - 9.5); c.position.set(at[i]![0] * s - at[i]![0], (at[i]![1] - 3.2) * s - (at[i]![1] - 3.2) + (p.reduced ? 0 : Math.sin(e * 1.6 + i * 1.8) * 0.25), 0); });
    }
    if (foe.current) { const gone = g.done && g.hit ? out.current : 0; foe.current.position.set(Math.sin(e * 0.7) * (tall ? 2 : 5), (tall ? 11 : 9.6) + Math.sin(e * 1.3) * 0.6 + gone * gone * 26, -27 - gone * 20); }
    if (aim.current) { aim.current.visible = !g.done; v.set(L.ax, L.ay, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(21).add(camera.position); aim.current.position.copy(v); aim.current.rotation.z = e * 1.4; aim.current.scale.setScalar(1 + Math.sin(e * 6) * 0.06); }
    if (L.free && enter >= 1 && eggs.current) { // bắn theo tâm ngắm: quả gần tâm nhất trên màn hình
      L.free = false; let best = -1, bd = tall ? 0.3 : 0.2;
      eggs.current.children.forEach((c, i) => { if (g.hidden.includes(p.round.options[i]!)) return; c.children[0]!.getWorldPosition(v).project(camera); const d = Math.hypot((v.x - L.ax) * (tall ? 0.6 : 1), (v.y - L.ay) / Math.max(1, aspect)); if (d < bd) { bd = d; best = i; } });
      L.wantFire = best;
    }
    if (!L.shot && L.wantFire !== null && enter >= 1 && !g.done) {
      const i = L.wantFire; L.wantFire = null;
      const from = new Vector3(H.x, H.y + 0.8, -2.6), to = new Vector3();
      if (i >= 0) { eggs.current!.children[i]!.children[0]!.getWorldPosition(to); const q = v.copy(to).project(camera); L.ax = q.x; L.ay = q.y; } else to.set(L.ax, L.ay, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(52).add(camera.position);
      L.shot = { t: 0, i, from, to }; playSfx("whoosh", p.sfx); haptic(12, !p.reduced);
      spark.current?.emit(from.x, from.y, from.z, { n: 12, v: 3, size: 0.3, life: 0.35, g: 0, c: ["#ffd35c", "#ff7a2e"], dir: [0, 0, -9] });
    }
    const s = L.shot, b = ball.current;
    if (b) b.visible = !!s;
    if (s && b) {
      s.t += dt; const q = Math.min(1, s.t / (p.reduced ? 0.05 : SHOT));
      b.position.lerpVectors(s.from, s.to, q); b.position.y += Math.sin(q * Math.PI) * 0.8;
      spark.current?.emit(b.position.x, b.position.y, b.position.z, { n: 5, v: 1.6, size: 0.42, life: 0.4, g: -2, c: ["#fff0b0", "#ffb52e", "#ff5a1f"] });
      if (q >= 1) { L.shot = null; land(s.i); }
    }
    shake.current = Math.max(0, shake.current - dt * 2.2);
    const sh = p.reduced ? 0 : shake.current * 0.35;
    camera.position.set(H.x * 0.3 + Math.sin(e * 47) * sh, 3.7 + H.y * 0.2 + Math.cos(e * 53) * sh, 9.5); camera.lookAt(H.x * 0.16, tall ? 3.4 : 3.1, -14); camera.rotation.z += L.ax * -0.025;
  });
  const flame = p.state.combo >= 6 ? "#ff5ad0" : p.state.combo >= 3 ? "#ff6a1f" : "#ffb52e";
  return (
    <>
      <Sky look={r} near={60} far={150} /><Lights sky={r.stars ? "#b9b0ff" : "#fdfbff"} ground={r.sea} sun={r.sun} power={r.stars ? 0.85 : 1} />
      <group dispose={null}>
        <World r={r} />{!p.reduced && <Wind />}
        <group ref={eggs}>{p.round.options.map((o, i) => <group key={`${p.round.rid}-${o}`}><Egg p={p} g={g} i={i} at={at[i]!} size={tall ? 1.3 : 1.12} /></group>)}</group>
        {g.boss && <group ref={foe} rotation={[0.25, Math.PI, 0]} scale={g.finale ? 2.3 : 1.6}><Dragon look={STORM} spine={spine} flap={foeFlap} open={0.8} /></group>}
        <group ref={hero}>
          {p.hopeArmed && <Glow c="#ffd35c" s={9} opacity={0.55} />}
          <Dragon look={MOTHER} spine={spine} flap={flap} open={0.3}>
            <group position={[0, 0.5, -0.15]} rotation={[0, Math.PI, 0]} scale={0.66}><Owl motion={motion} items={p.equipped} /></group>
          </Dragon>
        </group>
        <Flock n={p.state.correct} born={born} lead={lead} spine={small} />
        <group ref={aim}><mesh><torusGeometry args={[0.85, 0.07, 8, 40]} /><meshBasicMaterial color="#ffffff" fog={false} depthTest={false} transparent opacity={0.95} /></mesh>{[0, 1, 2, 3].map((q) => <mesh key={q} geometry={GEO.BOX} position={[Math.cos(q * 1.5708) * 0.85, Math.sin(q * 1.5708) * 0.85, 0]} rotation={[0, 0, q * 1.5708]} scale={[0.5, 0.09, 0.05]}><meshBasicMaterial color="#ffd35c" fog={false} depthTest={false} transparent /></mesh>)}</group>
        <group ref={ball} visible={false}><Glow c={flame} s={3.4} /><Ball c="#fff3c0" glow={1} s={0.6} /></group>
        <Sparks api={spark} max={260} />
      </group>
    </>
  );
}

/**
 * Bắn trứng rồng (3D): Lucy cưỡi rồng mẹ bay qua các đảo trời; trứng nằm trong bong bóng phép bay tới gần dần. Khè lửa trúng quả đúng →
 * rồng con nở ra và nhập đàn bay theo; trúng quả sai → khói đen. Để trứng bay qua mất là hết giờ. Câu ngữ pháp: trứng vàng có rồng giông canh.
 */
export default function DragonRide({ onLost, ...p }: StageProps & { onLost: () => void }) {
  const live = useRef<Live>({ ax: 0, ay: 0, shot: null, wantFire: null, free: false }), box = useRef<HTMLDivElement>(null);
  const g = useQuest(p, {
    ms: (boss, index) => (boss ? 22_000 : Math.max(9_000, 15_000 - index * 600)), ready: READY,
    tick: () => { const el = box.current; if (el) { el.style.setProperty("--p", p.unlimited ? "0" : String(g.progress.current)); el.classList.toggle("danger", g.progress.current > 0.75 && !p.unlimited); } },
  });
  useEffect(() => { live.current.shot = null; live.current.wantFire = null; live.current.free = false; }, [p.round.rid]);
  const shoot = (i: number) => { if (!g.done && !live.current.shot && !g.hidden.includes(p.round.options[i]!)) live.current.wantFire = i; };
  /** Bắn theo tâm ngắm: quả gần tâm nhất, không quả nào thì trượt. */
  const free = () => { if (!g.done && !live.current.shot) { live.current.free = true; } };
  useChoiceKeys(p, g, shoot, (k) => { if (k !== " ") return false; free(); return true; });
  const land = (i: number) => {
    if (i >= 0) { playSfx("crack", p.sfx); p.onPick(p.round.options[i]!); return; }
    playSfx("miss", p.sfx); g.progress.current = Math.min(0.98, g.progress.current + 0.05);
  };
  const point = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); live.current.ax = ((e.clientX - b.left) / b.width) * 2 - 1; live.current.ay = Math.max(-0.5, 1 - ((e.clientY - b.top) / b.height) * 2); };
  return (
    <div className="egs">
      <div ref={box} className={`eg-field eg3d ${g.done && g.hit ? "flash" : ""} ${g.frozen ? "frozen" : ""}`} onPointerMove={(e) => { if (!g.done && (e.pointerType === "mouse" || e.buttons)) point(e); }} onPointerDown={(e) => { if (g.done) return; point(e); free(); }}>
        <Canvas flat dpr={startDpr()} camera={{ fov: 50, near: 0.3, far: 220, position: [0, 3.7, 9.5] }} gl={{ antialias: true }} aria-hidden>
          <Scene p={p} g={g} live={live} land={land} />
          <PerfGuard /><ContextGuard onLost={onLost} />
        </Canvas>
        <StageOverlay p={p} g={g} bossKey="arcade.boss_nest" finaleKey="arcade.final_boss" />
      </div>
      <StageControls p={p} g={g} choose={shoot} label={t("arcade.spells")} hint={t("arcade.ride_hint")} />
    </div>
  );
}
