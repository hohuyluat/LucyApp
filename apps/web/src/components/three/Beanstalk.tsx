"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CatmullRomCurve3, Object3D, PerspectiveCamera, TubeGeometry, Vector3, type Group, type InstancedMesh } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { haptic, playSfx } from "@/lib/sfx";
import { SIGN } from "./DragonRide";
import { Clouds } from "./Env";
import { Glow, ROCKS, Sky, Sparks, type SkyLook, type SparkApi } from "./kit";
import { Owl, Pet, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, GEO, INK, Ink, Lights, mat, PerfGuard, startDpr, Tube, useSign } from "./parts";

const STEP = 0.46, RISE = 2.35, MID = 11.5, JUMP_S = 0.62;
/** Trời theo độ cao: đồng cỏ → trên mây → hoàng hôn → vũ trụ. */
const HEIGHTS: SkyLook[] = [
  { top: "#2f8be6", mid: "#c6eeff", low: "#8fd6a0", sun: "#fff0b8", sunAt: [0.7, 0.35, -0.6], stars: 0 },
  { top: "#2a6fe0", mid: "#a8dcff", low: "#eaf7ff", sun: "#fff6d8", sunAt: [0.7, 0.3, -0.6], stars: 0 },
  { top: "#4b3fae", mid: "#ff9f9a", low: "#ffd7a6", sun: "#ffb36b", sunAt: [0.8, 0.1, -0.6], stars: 0.3 },
  { top: "#0a0f38", mid: "#4a3a9c", low: "#8f6ad0", sun: "#cdbcff", sunAt: [0.6, 0.3, -0.7], stars: 1 },
];
const skyFor = (level: number) => HEIGHTS[level < 3 ? 0 : level < 5 ? 1 : level < 8 ? 2 : 3]!;
const cyl = (r: number, a: number, y: number, v = new Vector3()) => v.set(Math.sin(a) * r, y, Math.cos(a) * r);
/** Bệ thứ i ở tầng `lv`: i nhỏ nằm phía thân cây (bên trái màn hình), i lớn ở phía ngoài. */
const padAt = (lv: number, i: number, gap: number, v?: Vector3) => cyl(MID + (i - 1) * gap, lv * STEP + (i === 1 ? 0.04 : 0), lv * RISE + (i === 1 ? 0.35 : 0), v);

class Helix extends CatmullRomCurve3 {}
/** Ba thân dây đậu xoắn vào nhau + tua cuốn + lá to mọc dần theo chiều cao. */
function Stalk() {
  const vines = useMemo(() => [0, 1, 2].map((k) => new TubeGeometry(new Helix(Array.from({ length: 60 }, (_, i) => cyl(1.75 + Math.sin(i * 0.7 + k) * 0.25, i * 0.42 + k * 2.09, i * 1.35 - 12))), 240, 1.45, 10)), []);
  const curl = useMemo(() => new TubeGeometry(new Helix(Array.from({ length: 26 }, (_, i) => new Vector3(i * 0.16, Math.sin(i * 0.75) * (0.75 - i * 0.022), Math.cos(i * 0.75) * (0.75 - i * 0.022)))), 90, 0.1, 6), []);
  useEffect(() => () => { vines.forEach((v) => v.dispose()); curl.dispose(); }, [vines, curl]);
  const leaf = useRef<InstancedMesh>(null), rib = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    for (let i = 0; i < 60; i++) { const a = i * 2.39996, y = i * 0.95 - 6; cyl(4.6, a, y, o.position); o.rotation.set(0.35, a, 0, "YXZ"); o.scale.set(2.1 + (i % 3) * 0.5, 0.26, 4 + (i % 4) * 0.6); o.updateMatrix(); leaf.current!.setMatrixAt(i, o.matrix); o.position.y += 0.1; o.scale.set(0.16, 0.22, o.scale.z * 0.92); o.updateMatrix(); rib.current!.setMatrixAt(i, o.matrix); }
    leaf.current!.instanceMatrix.needsUpdate = rib.current!.instanceMatrix.needsUpdate = true; leaf.current!.computeBoundingSphere(); rib.current!.computeBoundingSphere();
  }, []);
  return (
    <group>
      {vines.map((v, k) => <mesh key={k} geometry={v} material={mat(["#4fb355", "#3b9a49", "#66c45c"][k]!)} />)}
      <instancedMesh ref={leaf} args={[GEO.BALL, mat("#6fd35f"), 60]} /><instancedMesh ref={rib} args={[GEO.BALL, mat("#b9f08a"), 60]} />
      {[1, 4, 7.5, 11, 15, 19, 23].map((y, i) => <mesh key={y} geometry={curl} material={mat("#8fe06a")} position={cyl(3.2, i * 1.9, y).toArray()} rotation={[0, i * 1.9 - 1.57, 0.3]} />)}
    </group>
  );
}

type PadKind = 0 | 1 | 2;
/** Bệ nhảy: nấm, lá sen có hoa, hoặc mây bông tùy độ cao. */
function PadBody({ kind, c, soft }: { kind: PadKind; c: string; soft: string }) {
  if (kind === 0) return <Ink w={0.07}><Tube c="#fff1d6" s={[0.9, 1.7, 0.9]} position={[0, -1.15, 0]} /><Ball c={c} s={[3, 1.25, 3]} position={[0, -0.36, 0]} />{[[0.8, 0.5], [-0.75, 0.65], [-0.45, -0.85], [0.85, -0.6]].map(([x, z]) => <Ball key={x} c="#fff6e4" s={[0.55, 0.22, 0.55]} position={[x!, 0.02, z!]} />)}</Ink>;
  if (kind === 1) return <Ink w={0.07}><Ball c={c} s={[3.1, 0.5, 3.1]} position={[0, -0.22, 0]} /><Ball c={soft} s={[2.3, 0.3, 2.3]} position={[0, -0.1, 0]} />{Array.from({ length: 9 }, (_, i) => <Ball key={i} c={i % 2 ? c : soft} s={[0.95, 0.24, 0.62]} position={[Math.cos(i * 0.698) * 1.62, -0.12, Math.sin(i * 0.698) * 1.62]} rotation={[0, -i * 0.698, 0.35]} />)}</Ink>;
  return <Ink w={0.08}><Ball c="#ffffff" s={[2.9, 1, 2.6]} position={[0, -0.45, 0]} />{[[1.05, 0.3], [-1.05, 0.25], [0.2, 1], [-0.3, -0.95]].map(([x, z]) => <Ball key={x} c="#f4f0ff" s={[1.5, 0.95, 1.4]} position={[x!, -0.55, z!]} />)}<Tube c={c} glow={0.35} s={[1.7, 0.1, 1.7]} position={[0, 0.04, 0]} /></Ink>;
}
const PADS: [string, string][] = [["#3f9fe8", "#a8dcff"], ["#9a6bea", "#dcc8ff"], ["#f79a2e", "#ffdc9a"]];
const kindOf = (level: number): PadKind => (level < 3 ? 0 : level < 6 ? 1 : 2);

function Pad({ p, g, i, lv, gap, sel, onTap }: { p: StageProps; g: Quest; i: number; lv: number; gap: number; sel: boolean; onTap: (i: number) => void }) {
  const word = p.round.options[i]!, ok = word === p.round.answer, bad = g.done && i === g.hitIdx && !g.hit;
  const tex = useSign(word, g.done ? (ok ? "#0f7f54" : bad ? "#c81e42" : "#59607c") : g.boss ? "#8a5200" : SIGN[i % 4]!);
  const ref = useRef<Group>(null), born = useRef(0), drop = useRef(0), pos = useMemo(() => padAt(lv, i, gap), [lv, i, gap]), c = g.boss ? ["#ffc93a", "#fff0a8"] : PADS[i % 3]!;
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime, G = ref.current; if (!G) return;
    born.current = Math.min(1, born.current + dt * 2.6); if (bad) drop.current += dt;
    const k = Math.max(0, born.current - i * 0.1) / (1 - i * 0.1), pop = k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, D = Math.max(0, drop.current - 0.12);
    G.position.set(pos.x, pos.y + Math.sin(e * 1.5 + i * 2) * 0.09 - D * D * 16, pos.z); G.rotation.set(bad ? D * 2.4 : 0, lv * STEP, bad ? Math.sin(e * 44) * 0.09 : 0); G.scale.setScalar(Math.max(0.001, pop) * (sel && !g.done ? 1.06 : 1) * (gap < 3 ? 0.78 : 1));
  });
  return (
    <group ref={ref} visible={!g.hidden.includes(word)} onPointerDown={(e) => { e.stopPropagation(); onTap(i); }}>
      <PadBody kind={kindOf(lv)} c={c[0]!} soft={c[1]!} />
      {sel && !g.done && <Glow c="#fff3a8" s={6.2} opacity={0.6} />}
      <sprite position={[0, gap < 3 && i === 1 ? 4.3 : 2.35, 0]} scale={gap < 3 ? [3.7, 1.56, 1] : [3.5, 1.48, 1]} renderOrder={9}><spriteMaterial map={tex} transparent depthTest={false} fog={false} /></sprite>
    </group>
  );
}

/** Giông tím dâng dần theo đồng hồ. */
function Storm({ y }: { y: RefObject<number> }) {
  const m = useRef<InstancedMesh>(null), root = useRef<Group>(null), bolt = useRef<Group>(null), o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const e = clock.elapsedTime; if (root.current) root.current.position.y = y.current;
    if (m.current) { for (let i = 0; i < 80; i++) { const a = i * 2.4 + e * 0.07, r = 3 + Math.sqrt(i / 80) * 27, s = 4 + ((i * 7) % 5); cyl(r, a, Math.sin(e * 1.2 + i) * 0.4, o.position); o.scale.set(s, s * 0.5, s); o.updateMatrix(); m.current.setMatrixAt(i, o.matrix); } m.current.instanceMatrix.needsUpdate = true; }
    if (bolt.current) bolt.current.visible = Math.sin(e * 2.3) + Math.sin(e * 5.1) > 1.45;
  });
  return <group ref={root}><instancedMesh ref={m} args={[GEO.BALL, mat("#6b52b8", 0.16), 80]} frustumCulled={false} /><group ref={bolt}>{[0.6, 2.4, 4.3].map((a) => <Glow key={a} c="#d9c4ff" s={16} opacity={0.85} position={cyl(15, a, 1.5).toArray()} />)}</group></group>;
}

const Ground = () => <group><mesh geometry={GEO.TUBE} material={mat("#7fd069")} scale={[60, 1, 60]} position={[0, -1.95, 0]} /><mesh geometry={ROCKS[1]} material={mat("#a3775a")} scale={[29, 16, 29]} position={[0, -10.3, 0]} />{Array.from({ length: 16 }, (_, i) => { const p = cyl(16 + (i % 4) * 3, i * 0.42 + 0.2, -1.4); return <group key={i} position={[p.x, p.y, p.z]}><Tube c="#8a5a3c" s={[0.5, 1.6, 0.5]} position={[0, 0.7, 0]} /><Ball c={i % 3 ? "#45ad5b" : "#ff9fc0"} s={[2.8, 2.6, 2.8]} position={[0, 2.4, 0]} /></group>; })}</group>;
/** Lâu đài mây ở đỉnh. */
const Castle = ({ y }: { y: number }) => <group position={[0, y, 0]}><Ink w={0.12}>{[[0, 0, 13], [5, 2, 7], [-5, 1, 7.5], [1, -5, 7], [-1, 5, 7]].map(([x, z, s]) => <Ball key={`${x}${z}`} c="#ffffff" s={[s!, s! * 0.36, s! * 0.9]} position={[x!, -0.6, z!]} />)}{[[0, 0, 5.4, 1.7], [2.6, 0.6, 3.6, 1.1], [-2.6, 0.6, 3.8, 1.1], [0.4, 2.6, 2.8, 1.1]].map(([x, z, h, w]) => <group key={`${x}${z}`} position={[x!, 0, z!]}><Tube c="#fdf0ff" s={[w! * 2, h!, w! * 2]} position={[0, h! / 2, 0]} /><Tube c="#e6cffa" s={[w! * 2.3, 0.4, w! * 2.3]} position={[0, h!, 0]} /><Cone c="#7a5aff" s={[w! * 2.5, w! * 2.3, w! * 2.5]} position={[0, h! + w! * 1.3, 0]} /><Box c="#ffe08a" glow={1} s={[0.4, 0.8, w! * 2.06]} position={[0, h! * 0.62, 0]} /></group>)}</Ink><Glow c="#ffe6a8" s={26} opacity={0.4} position={[0, 4, 0]} /></group>;

interface Live { jump: { t: number; i: number } | null; want: number | null }
function Scene({ p, g, live, sel, land, onTap }: { p: StageProps; g: Quest; live: RefObject<Live>; sel: number; land: (i: number) => void; onTap: (i: number) => void }) {
  const { camera, size } = useThree(), tall = size.width / size.height < 1, gap = tall ? 2.9 : 3.9;
  const climbs = useRef<{ lv: number; i: number }[]>([{ lv: 0, i: 1 }]), [trail, setTrail] = useState(climbs.current), here = trail[trail.length - 1]!, next = here.lv + 1;
  const hero = useRef<Group>(null), lift = useRef<Group>(null), storm = useRef(-5), spark = useRef<SparkApi | null>(null), motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" }), fall = useRef(-1), turn = useRef(here.lv * STEP), high = useRef(0), a = useMemo(() => new Vector3(), []), b = useMemo(() => new Vector3(), []), feet = useRef(padAt(0, 1, gap));
  useLayoutEffect(() => { if (camera instanceof PerspectiveCamera) { camera.fov = tall ? 68 : 50; camera.updateProjectionMatrix(); } }, [camera, tall]);
  // sang câu mới: nếu vừa nhảy đúng thì bệ đó thành chỗ đứng, tầng kế mọc lên
  const last = useRef<{ rid: string; i: number } | null>(null);
  if (g.done && g.hit) last.current = { rid: p.round.rid, i: g.hitIdx };
  useEffect(() => {
    fall.current = -1; motion.current.mood = "idle"; motion.current.air = false;
    const L = last.current; if (!L || L.rid === p.round.rid) return;
    last.current = null; const top = climbs.current[climbs.current.length - 1]!; climbs.current = [...climbs.current.slice(-3), { lv: top.lv + 1, i: L.i }]; setTrail(climbs.current);
  }, [p.round.rid]);
  useEffect(() => { if (!g.done) return; if (g.hitIdx < 0) { fall.current = 0; motion.current.mood = "sad"; } }, [g.done]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime, L = live.current, H = hero.current, M = motion.current;
    if (!H) return;
    padAt(here.lv, here.i, gap, a);
    if (!L.jump && L.want !== null && !g.done) { L.jump = { t: 0, i: L.want }; L.want = null; M.air = true; playSfx("whoosh", p.sfx); haptic(10, !p.reduced); spark.current?.emit(a.x, a.y + 0.2, a.z, { n: 10, v: 2.6, size: 0.35, life: 0.5, g: 1, c: "#ffffff" }); }
    let face = here.lv * STEP + Math.PI / 2;
    if (L.jump) {
      L.jump.t += dt / (p.reduced ? 0.15 : JUMP_S); const k = Math.min(1, L.jump.t); padAt(next, L.jump.i, gap, b); face = Math.atan2(b.x - a.x, b.z - a.z);
      feet.current.lerpVectors(a, b, k); feet.current.y += Math.sin(k * Math.PI) * 1.9;
      if (k >= 1) { const i = L.jump.i; L.jump = null; M.air = false; const good = p.round.options[i] === p.round.answer; M.mood = good ? "cheer" : "sad"; if (!good) fall.current = 0; spark.current?.emit(b.x, b.y + 0.3, b.z, good ? { n: 44, v: 8, size: 0.32, life: 1, g: 7, c: ["#ffd35c", "#ff6aa8", "#7dffc9", "#ffffff"] } : { n: 22, v: 5, size: 0.45, life: 0.8, g: 8, c: ["#8a7bd1", "#5a4a8c"] }); land(i); }
    } else if (g.done && g.hit) padAt(next, g.hitIdx, gap, feet.current);
    else if (fall.current >= 0) { // rơi xuống, rồi đám mây đỡ về chỗ cũ
      fall.current += dt; const f = fall.current;
      if (g.hitIdx >= 0) { padAt(next, g.hitIdx, gap, b); if (f < 0.9) { feet.current.copy(b); feet.current.y -= Math.max(0, f - 0.12) ** 2 * 16; } else { const k = Math.min(1, (f - 0.9) / 0.9), s = k * k * (3 - 2 * k); b.y -= 9; feet.current.lerpVectors(b, a, s); feet.current.y += Math.sin(s * Math.PI) * 1.2; } }
      else feet.current.copy(a);
    } else { feet.current.copy(a); if (sel >= 0) { padAt(next, sel, gap, b); face = Math.atan2(b.x - a.x, b.z - a.z); } }
    if (g.done && g.hit) face = Math.atan2(camera.position.x - feet.current.x, camera.position.z - feet.current.z);
    H.position.copy(feet.current); H.rotation.y += Math.atan2(Math.sin(face - H.rotation.y), Math.cos(face - H.rotation.y)) * Math.min(1, dt * 11);
    H.rotation.z = fall.current > 0.12 && fall.current < 0.9 && g.hitIdx >= 0 ? Math.sin(e * 16) * 0.5 : 0;
    if (lift.current) { lift.current.visible = fall.current > 0.8 && g.hitIdx >= 0; lift.current.position.copy(feet.current); }
    // giông: dưới chân 5 m lúc đầu câu, chạm chân khi hết giờ
    const to = here.lv * RISE - (p.unlimited ? 7 : 6 - g.progress.current * 5.4); storm.current += (to - storm.current) * Math.min(1, dt * 2.4);
    // camera bám phía sau, vòng quanh thân cây theo mỗi tầng
    const lvl = here.lv + (g.done && g.hit ? 1 : 0); turn.current += (lvl * STEP - turn.current) * Math.min(1, dt * 2.6); high.current += (lvl * RISE - high.current) * Math.min(1, dt * 2.6);
    const back = tall ? 0.74 : 0.8, mid = MID + (tall ? 0.6 : 0);
    cyl(mid + (tall ? 1.4 : 2.2), turn.current - back, high.current + (tall ? 5.6 : 5), camera.position); cyl(mid - 0.2, turn.current + STEP * 1.15, high.current + (tall ? 1.5 : 2), a); camera.lookAt(a);
  });
  return (
    <>
      <Sky look={skyFor(here.lv)} near={36} far={120} speed={0.9} /><Lights sky="#ffffff" ground="#a5d79a" />
      <group dispose={null}>
        {here.lv < 6 && <Ground />}<Stalk /><group position={[0, RISE * 3.4, 0]}><Clouds n={9} r={26} y={2} /></group><group position={[0, RISE * 7, 0]}><Clouds n={9} r={30} y={3} /></group>
        <Castle y={RISE * (p.total + 2.6)} /><Storm y={storm} />
        {trail.map((s) => { const q = padAt(s.lv, s.i, gap); return <group key={s.lv} position={[q.x, q.y, q.z]} rotation={[0, s.lv * STEP, 0]} scale={gap < 3 ? 0.78 : 1}>{s.lv === 0 ? <Ink w={0.07}><Tube c="#b98a5a" s={[3.2, 1.8, 3.2]} position={[0, -0.92, 0]} /><Tube c="#e8c48e" s={[2.7, 0.1, 2.7]} position={[0, 0, 0]} /></Ink> : <PadBody kind={kindOf(s.lv)} c={PADS[s.i % 3]![0]} soft={PADS[s.i % 3]![1]} />}</group>; })}
        {p.round.options.map((o, i) => <Pad key={`${p.round.rid}-${o}-${next}`} p={p} g={g} i={i} lv={next} gap={gap} sel={sel === i} onTap={onTap} />)}
        <group ref={hero}><Blob r={0.7} />{p.hopeArmed && <Glow c="#ffd35c" s={5} opacity={0.6} position={[0, 0.9, 0]} />}<Owl motion={motion} items={p.equipped} /><group position={[0.95, 0, -0.35]}><Pet items={p.equipped} /></group></group>
        <group ref={lift} visible={false}><Ball c="#ffffff" s={[2.6, 0.9, 2]} position={[0, -0.4, 0]} /><Ball c="#f0eaff" s={[1.4, 0.9, 1.3]} position={[1, -0.35, 0.2]} /><Ball c="#f0eaff" s={[1.4, 0.9, 1.3]} position={[-1, -0.35, 0]} /></group>
        <Sparks api={spark} max={200} />
      </group>
    </>
  );
}

/**
 * Leo cây đậu thần (3D): mỗi câu là một tầng có 3 bệ ghi từ. Nhảy đúng thì leo lên và vòng quanh thân cây, từ đồng cỏ tới các vì sao;
 * nhảy sai thì bệ sập, đám mây đỡ Lucy về chỗ cũ. Giông dâng dần là đồng hồ.
 */
export default function Beanstalk({ onLost, ...p }: StageProps & { onLost: () => void }) {
  const live = useRef<Live>({ jump: null, want: null }), box = useRef<HTMLDivElement>(null), [sel, setSel] = useState(1);
  const g = useQuest(p, {
    ms: (boss, index) => (boss ? 22_000 : Math.max(8_000, 14_000 - index * 600)), ready: 350,
    tick: () => { const el = box.current; if (el) { el.style.setProperty("--p", p.unlimited ? "0" : String(g.progress.current)); el.classList.toggle("danger", g.progress.current > 0.75 && !p.unlimited); } },
  });
  useEffect(() => { live.current.jump = null; live.current.want = null; setSel(1); }, [p.round.rid]);
  const choose = (i: number) => { if (g.done || live.current.jump || g.hidden.includes(p.round.options[i]!)) return; setSel(i); live.current.want = i; };
  const land = (i: number) => p.onPick(p.round.options[i]!);
  useChoiceKeys(p, g, choose, (k) => {
    const n = p.round.options.length - 1;
    if (k === "arrowleft" || k === "a") setSel((s) => Math.max(0, s - 1)); else if (k === "arrowright" || k === "d") setSel((s) => Math.min(n, s + 1));
    else if (k === " " || k === "arrowup" || k === "w") choose(sel); else return false;
    return true;
  });
  return (
    <div className="egs">
      <div ref={box} className={`eg-field eg3d ${g.done && !g.hit ? "shake" : ""} ${g.done && g.hit ? "flash" : ""} ${g.frozen ? "frozen" : ""}`}>
        <Canvas flat dpr={startDpr()} camera={{ fov: 50, near: 0.3, far: 220, position: [0, 6, 20] }} gl={{ antialias: true }} aria-hidden>
          <Scene p={p} g={g} live={live} sel={sel} land={land} onTap={choose} />
          <PerfGuard /><ContextGuard onLost={onLost} />
        </Canvas>
        <StageOverlay p={p} g={g} bossKey="arcade.climb_boss" />
      </div>
      <StageControls p={p} g={g} choose={choose} label={t("arcade.climb_pick")} hint={t("arcade.climb_hint")} on={sel} />
    </div>
  );
}
