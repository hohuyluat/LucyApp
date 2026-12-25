"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color, CylinderGeometry, PerspectiveCamera, ShaderMaterial, TorusGeometry, Vector3, type Group, type Mesh } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useHeldKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { haptic, playSfx } from "@/lib/sfx";
import { BABIES, Dragon, MOTHER, STORM, useSpine, type Spine } from "./Dragon";
import { EGG, eggMat, Glow, SHELL_BOTTOM, SHELL_TOP, Sky, Sparks, Wind, type SkyLook, type SparkApi } from "./kit";
import { BOULDER, Bushes, CloudSea, Mountains, seeded, Trees, type TreeAt, type V3 } from "./Nature";
import { Ball, GEO, Lights, mat, useSign, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, type Part } from "./Solid";

export const SIGN = ["#1c6fb8", "#6b45d6", "#a85a08", "#b0306a"];
const EGGS: [string, string, string][] = [["#bfe9ff", "#4aa8ea", "#ffffff"], ["#e6d4ff", "#9a6bea", "#ffffff"], ["#ffe3a3", "#f79a2e", "#fff6dd"], ["#ffd0e4", "#ee5f9c", "#ffffff"]];
const FAR = -25, NEAR = -9, READY = 750, SHOT = 0.34, SPEED = 26;

interface Realm extends SkyLook { sea: string; grass: string; rock: string; leaf?: string; cloud: string }
/** Ba buổi: bình minh → ban ngày → đêm trăng, đổi dần theo số câu. */
const REALMS: Realm[] = [
  { top: "#7fa0ff", mid: "#ffd0b8", low: "#ffb8b0", sun: "#ffb873", sunAt: [-0.35, 0.16, -1], stars: 0, cover: 0.42, sea: "#ffd0c4", grass: "#7ccb70", rock: "#e8a9b8", cloud: "#fff0ea" },
  { top: "#2f9dff", mid: "#c2ecff", low: "#b8e8ff", sun: "#fff0c8", sunAt: [0.5, 0.5, -1], stars: 0, cover: 0.42, sea: "#d0f0ff", grass: "#7ccb70", rock: "#d8b8e8", cloud: "#ffffff" },
  { top: "#2a2a86", mid: "#6a62cf", low: "#4b4aa6", sun: "#cdd3ff", sunAt: [0.3, 0.42, -1], stars: 1, cover: 0.2, sea: "#5a54b8", grass: "#4fb88a", rock: "#8f86d8", leaf: "#5fa8a0", cloud: "#b4aef0" },
];
const realmOf = (i: number) => (i < 4 ? 0 : i < 8 ? 1 : 2);

/** Cột núi đá dựng đứng, thân nứt dọc và phân tầng; cao 1, đỉnh ở y = 0, chân rộng hơn đỉnh. */
const peak = (seed: number) => {
  const g = new CylinderGeometry(0.74, 1.2, 1, 40, 34), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) - 0.5, z = p.getZ(i); if (Math.hypot(x, z) < 0.01) { p.setXYZ(i, x, y, z); continue; }
    const a = Math.atan2(z, x), crack = Math.abs(Math.sin(a * 3.5 + seed + Math.sin(y * 7 + seed) * 0.5)), n = 1 - 0.2 * (1 - crack) ** 4 + 0.09 * Math.sin(a * 2 + seed * 1.7 + y * 4) + 0.05 * Math.sin(a * 5 - y * 9 + seed) + 0.03 * Math.sin(y * 52 + seed + 1.3 * Math.sin(a * 2)) + 0.02 * Math.sin(a * 13 + y * 31);
    p.setXYZ(i, x * n, y, z * n);
  }
  g.computeVertexNormals(); return g;
};
const PEAKS = [peak(1), peak(4), peak(8)];
const LEN = 150;
/** Núi đá nhô lên khỏi biển mây, trôi ngược về sau lưng. */
function World({ r }: { r: Realm }) {
  const peaks = useRef<Group>(null);
  const list = useMemo(() => Array.from({ length: 13 }, (_, i) => {
    const R = seeded(i + 5), w = 3.4 + ((i * 3) % 4) * 1.1, on = Array.from({ length: 9 }, () => { const a = R() * 6.283, q = Math.sqrt(R()) * w * 0.62; return { x: Math.sin(a) * q, z: Math.cos(a) * q, i }; });
    return { x: (i % 2 ? 1 : -1) * (19 + ((i * 7) % 5) * 5.5), y: -6.5 + ((i * 5) % 7) * 2.1, z: (i / 13) * LEN, w, trees: on.slice(0, 5 + (i % 3)).map(({ x, z }, k): TreeAt => ({ x, z, y: 0.1, s: 0.8 + R() * 0.55, k: k % 3 === 1 ? i % 3 : 3, c: r.leaf })), bush: [...on.map(({ x, z }) => ({ p: [x * 1.1, 0.1, z * 1.1] as V3, s: 0.9 })), ...Array.from({ length: 8 }, () => { const a = R() * 6.283, y = -1.5 - R() * 7, q = w * (0.76 + -y * 0.013); return { p: [Math.sin(a) * q, y, Math.cos(a) * q] as V3, s: 0.8 + R() * 0.7 }; })] };
  }), [r.leaf]);
  useFrame(({ clock }) => { const d = clock.elapsedTime * SPEED * 0.8; peaks.current?.children.forEach((g, i) => { g.position.z = ((list[i]!.z + d) % LEN) - 134; }); });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -24, -60]}><planeGeometry args={[420, 320]} /><meshBasicMaterial color={r.sea} toneMapped={false} /></mesh><Mountains c={r.mid} r={158} h={34} y={-20} />
      <CloudSea c={r.cloud} speed={SPEED * 0.6} />
      <group ref={peaks}>
        {list.map((it, i) => (
          <group key={i} position={[it.x, it.y, 0]}>
            <mesh geometry={PEAKS[i % 3]} material={mat(r.rock, 0, 1, "cliff")} scale={[it.w, 28, it.w]} rotation={[0, i * 1.7, 0]} receiveShadow />
            <mesh geometry={BOULDER()} material={mat(r.grass, 0, 1, "grass")} scale={[it.w * 0.86, 0.8, it.w * 0.86]} position={[0, -0.28, 0]} rotation={[0, i, 0]} receiveShadow />
            <Trees at={it.trees} cast={false} /><Bushes at={it.bush} c={r.leaf ? "#4f9f78" : undefined} />
          </group>
        ))}
      </group>
    </group>
  );
}
/** Yên cương da đặt trên lưng rồng: chăn lót, yên, dây đai. */
const SADDLE = (): Part[] => [
  { g: new CylinderGeometry(0.5, 0.6, 0.86, 28, 1, true, -1.75, 3.5).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateZ(-Math.PI / 2), c: "#8a3b34", m: "fabric", s: 1, p: [0, -0.02, 0] },
  ...[-0.42, 0.42].map((z): Part => ({ g: new TorusGeometry(z < 0 ? 0.5 : 0.6, 0.022, 8, 40, 3.5).rotateZ(-0.18), c: "#d9a63a", m: "metal", s: 1, p: [0, -0.02, z] })),
  { g: "BALL", c: "#6b4630", m: "fabric", s: [0.62, 0.2, 0.74], p: [0, 0.51, 0] }, { g: "BALL", c: "#5a3826", m: "fabric", s: [0.56, 0.32, 0.16], p: [0, 0.6, 0.36] }, { g: "BALL", c: "#5a3826", m: "fabric", s: [0.2, 0.3, 0.14], p: [0, 0.6, -0.36] },
];

/** Bong bóng xà phòng: gần như trong suốt ở giữa, viền óng nhiều màu. */
const film = (c: string) => new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tint: { value: new Color(c) } },
  vertexShader: "varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
  fragmentShader: "uniform vec3 tint; varying vec3 vN, vV; void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.4); vec3 rainbow = .55 + .45 * cos(6.283 * (f * 1.3 + vN.y * .4 + vec3(0., .33, .67))); gl_FragColor = vec4(mix(tint, rainbow, .4), .06 + .6 * f);\n#include <colorspace_fragment>\n}" });
const PLATE_W = 3.5;
function Egg({ p, g, i, at, size }: { p: StageProps; g: Quest; i: number; at: [number, number]; size: number }) {
  const word = p.round.options[i]!, isAnswer = word === p.round.answer, chosen = g.done && i === g.hitIdx, good = g.done && isAnswer, bad = chosen && !g.hit;
  const tex = useSign(word, g.done ? (isAnswer ? "#0f7f54" : bad ? "#c81e42" : "#59607c") : g.boss ? "#8a5200" : SIGN[i % 4]!);
  const c = EGGS[i % 4]!, m = g.boss ? eggMat("#fff3b8", "#f5a81c", "#fffbe0", true) : eggMat(...c);
  const egg = useRef<Group>(null), top = useRef<Group>(null), bottom = useRef<Group>(null), bubble = useRef<Mesh>(null), crack = useRef(0);
  const glass = useMemo(() => film(g.boss ? "#ffe0a0" : "#dcefff"), [g.boss]);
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
      <group ref={egg} scale={1.18}><mesh geometry={EGG} material={m} /></group>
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
  const motion = useRef<Motion>({ run: 0, air: false, mood: "idle", posture: "SIT" }), v = useMemo(() => new Vector3(), []);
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
    const hx = L.ax * (tall ? 1.7 : 4.6), hy = (tall ? 0.1 : 0.75) + L.ay * 1.3 + Math.sin(e * 1.7) * 0.16;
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
      <Sky look={r} near={52} far={134} /><Lights sky={r.stars ? "#d3ccff" : "#f4fbff"} ground={r.sea} sun={r.sun} power={r.stars ? 0.8 : 1} area={14} />
      <group dispose={null}>
        <World r={r} />{!p.reduced && <Wind />}
        <group ref={eggs}>{p.round.options.map((o, i) => <group key={`${p.round.rid}-${o}`}><Egg p={p} g={g} i={i} at={at[i]!} size={tall ? 1.3 : 1.12} /></group>)}</group>
        {g.boss && <group ref={foe} rotation={[0.25, Math.PI, 0]} scale={g.finale ? 2.3 : 1.6}><Dragon look={STORM} spine={spine} flap={foeFlap} open={0.8} /></group>}
        <group ref={hero}>
          {p.hopeArmed && <Glow c="#ffd35c" s={9} opacity={0.55} />}
          <Dragon look={MOTHER} spine={spine} flap={flap} open={0.3}>
            <group position={[0, 0, -0.12]}><Solid id="saddle" parts={SADDLE} /></group><group position={[0, 0.56, -0.12]} rotation={[0, Math.PI, 0]} scale={0.66}><Person motion={motion} look={hero3d()} items={p.equipped} /></group>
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
        <View camera={{ fov: 50, near: 0.3, far: 220, position: [0, 3.7, 9.5] }} onLost={onLost} aria-hidden>
          <Scene p={p} g={g} live={live} land={land} />
        </View>
        <StageOverlay p={p} g={g} bossKey="arcade.boss_nest" finaleKey="arcade.final_boss" />
      </div>
      <StageControls p={p} g={g} choose={shoot} label={t("arcade.spells")} hint={t("arcade.ride_hint")} />
    </div>
  );
}
