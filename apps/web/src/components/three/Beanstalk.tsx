"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CatmullRomCurve3, PerspectiveCamera, TubeGeometry, Vector3, type Group, type Sprite } from "three";
import { t } from "@/i18n";
import { StageControls, StageOverlay } from "@/components/arcade/StageHud";
import type { StageProps } from "@/components/arcade/types";
import { useChoiceKeys, useQuest, type Quest } from "@/components/arcade/useQuest";
import { haptic, playSfx } from "@/lib/sfx";
import { SIGN } from "./DragonRide";
import { Glow, Sky, Sparks, type SkyLook, type SparkApi } from "./kit";
import { BLADE, Boulders, Bushes, Cloud, Clouds, Flowers, Land, Many, Mountains, RIB, ring, Trees, Tufts, type TreeAt, type V3 } from "./Nature";
import { Blob, Lights, mat, Tube, useSign, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, type Part } from "./Solid";
import { Mushroom } from "./Street";
import { Pet } from "./Wear";

const STEP = 0.46, RISE = 2.35, MID = 11.5, JUMP_S = 0.62;
/** Trời theo độ cao: đồng cỏ → trên mây → hoàng hôn → vũ trụ. */
const HEIGHTS: SkyLook[] = [
  { top: "#2f9dff", mid: "#c2ecff", low: "#b6ecb0", sun: "#fff0c8", sunAt: [0.7, 0.35, -0.6], stars: 0 },
  { top: "#3f9dff", mid: "#c9ecff", low: "#eef6ff", sun: "#fff6d8", sunAt: [0.7, 0.3, -0.6], stars: 0 },
  { top: "#8a7bea", mid: "#ffb59f", low: "#ffd9b8", sun: "#ffb36b", sunAt: [0.8, 0.1, -0.6], stars: 0.3 },
  { top: "#2a2478", mid: "#6a58c8", low: "#8a78d8", sun: "#cdd3ff", sunAt: [0.6, 0.3, -0.7], stars: 1, cover: 0.2 },
];
const skyFor = (level: number) => HEIGHTS[level < 3 ? 0 : level < 5 ? 1 : level < 8 ? 2 : 3]!;
const cyl = (r: number, a: number, y: number, v = new Vector3()) => v.set(Math.sin(a) * r, y, Math.cos(a) * r);
/** Bệ thứ i ở tầng `lv`: i nhỏ nằm phía thân cây (bên trái màn hình), i lớn ở phía ngoài. */
const padAt = (lv: number, i: number, gap: number, v?: Vector3) => cyl(MID + (i - 1) * gap, lv * STEP + (i === 1 ? 0.04 : 0), lv * RISE + (i === 1 ? 0.35 : 0), v);

class Helix extends CatmullRomCurve3 {}
/** Ba thân dây đậu xoắn vào nhau + tua cuốn + lá to mọc dần theo chiều cao. */
function Stalk() {
  const vines = useMemo(() => [0, 1, 2].map((k) => new TubeGeometry(new Helix(Array.from({ length: 60 }, (_, i) => cyl(1.75 + Math.sin(i * 0.7 + k) * 0.25, i * 0.42 + k * 2.09, i * 1.35 - 12))), 240, 1.45, 16)), []);
  const curl = useMemo(() => new TubeGeometry(new Helix(Array.from({ length: 26 }, (_, i) => new Vector3(i * 0.16, Math.sin(i * 0.75) * (0.75 - i * 0.022), Math.cos(i * 0.75) * (0.75 - i * 0.022)))), 90, 0.1, 6), []);
  useEffect(() => () => { vines.forEach((v) => v.dispose()); curl.dispose(); }, [vines, curl]);
  const leaves = useMemo(() => Array.from({ length: 60 }, (_, i) => { const a = i * 2.39996, p = cyl(2.5, a, i * 0.95 - 6), l = 4.4 + (i % 4) * 0.7; return { p: p.toArray() as V3, r: a, s: [l * 1.15, l, l] as V3, c: ["#ffffff", "#e9f2d2", "#dfeccb"][i % 3]! }; }), []);
  return (
    <group>
      {vines.map((v, k) => <mesh key={k} geometry={v} material={mat(["#6b8f45", "#587f3a", "#7a9c50"][k]!, 0, 1, "bark")} castShadow receiveShadow />)}
      <Many geo={BLADE()} m={mat("#7fa850", 0, 1, "petal")} at={leaves} /><Many geo={RIB()} m={mat("#c3d392", 0, 1, "matte")} at={leaves} cast={false} />
      {[1, 4, 7.5, 11, 15, 19, 23].map((y, i) => <mesh key={y} geometry={curl} material={mat("#8fae5c", 0, 1, "matte")} position={cyl(3.2, i * 1.9, y).toArray()} rotation={[0, i * 1.9 - 1.57, 0.3]} castShadow />)}
    </group>
  );
}

type PadKind = 0 | 1 | 2;
const FLAT_LEAVES = Array.from({ length: 8 }, (_, i) => ({ p: [Math.sin(i * 0.785) * 0.1, -0.3, Math.cos(i * 0.785) * 0.1] as V3, r: i * 0.785, s: [2.6, 1.5, 2] as V3 }));
const PETALS = [0, 1].flatMap((k) => Array.from({ length: 8 }, (_, i) => { const a = i * 0.785 + k * 0.39; return { p: [Math.sin(a) * 0.28, -0.06 - k * 0.05, Math.cos(a) * 0.28] as V3, r: a, s: [1.35 + k * 0.3, 1 - k * 0.5, 0.95 + k * 0.32] as V3 }; }));
/** Bệ nhảy: nấm, hoa trên lá to, hoặc mây tùy độ cao. */
function PadBody({ kind, c }: { kind: PadKind; c: [cap: string, petal: string] }) {
  if (kind === 0) return <group position={[0, -1.5, 0]} scale={1.36}><Mushroom c={c[0]} /></group>;
  if (kind === 1) return <group dispose={null}><Many geo={BLADE()} m={mat("#6f9a48", 0, 1, "petal")} at={FLAT_LEAVES} /><Many geo={RIB()} m={mat("#c3d392", 0, 1, "matte")} at={FLAT_LEAVES} cast={false} /><Many geo={BLADE()} m={mat(c[1], 0, 1, "matte")} at={PETALS} /><Tube c="#d9a83a" m="petal" s={[0.8, 0.16, 0.8]} position={[0, -0.02, 0]} /></group>;
  return <group><Cloud s={5.6} k={0} position={[0, -0.75, -0.3]} /><Cloud s={4.4} k={1} position={[0.7, -0.7, 0.5]} /><Cloud s={4.2} k={2} position={[-0.8, -0.8, 0.4]} /><Tube c="#eef2f7" m="matte" s={[2, 0.12, 2]} position={[0, -0.05, 0]} /></group>;
}
const PADS: [string, string][] = [["#a8402f", "#e9b8c4"], ["#8a5c3a", "#f3efe4"], ["#c9862f", "#e6c766"]];
/** Gốc cây cưa ngang: chỗ đứng đầu tiên. */
const STUMP = (): Part[] => [{ g: "TUBE", c: "#7b5a42", m: "bark", s: [3.1, 1.8, 3.1], p: [0, -0.94, 0] }, ...[["#d2ab78", 2.86, 0], ["#b98d5c", 2.2, 0.006], ["#cda270", 1.9, 0.012], ["#b98d5c", 1.2, 0.018], ["#cda270", 0.9, 0.024]].map(([c, d, y]): Part => ({ g: "TUBE", c: c as string, m: "matte", s: [d as number, 0.06, d as number], p: [0, -0.045 + (y as number), 0] }))];
const kindOf = (level: number): PadKind => (level < 3 ? 0 : level < 6 ? 1 : 2);

function Pad({ p, g, i, lv, gap, sel, onTap }: { p: StageProps; g: Quest; i: number; lv: number; gap: number; sel: boolean; onTap: (i: number) => void }) {
  const word = p.round.options[i]!, ok = word === p.round.answer, bad = g.done && i === g.hitIdx && !g.hit;
  const tex = useSign(word, g.done ? (ok ? "#0f7f54" : bad ? "#c81e42" : "#59607c") : g.boss ? "#8a5200" : SIGN[i % 4]!);
  const ref = useRef<Group>(null), born = useRef(0), drop = useRef(0), pos = useMemo(() => padAt(lv, i, gap), [lv, i, gap]), c: [string, string] = g.boss ? ["#d9a63a", "#e6c766"] : PADS[i % 3]!;
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), e = clock.elapsedTime, G = ref.current; if (!G) return;
    born.current = Math.min(1, born.current + dt * 2.6); if (bad) drop.current += dt;
    const k = Math.max(0, born.current - i * 0.1) / (1 - i * 0.1), pop = k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, D = Math.max(0, drop.current - 0.12);
    G.position.set(pos.x, pos.y + Math.sin(e * 1.5 + i * 2) * 0.09 - D * D * 16, pos.z); G.rotation.set(bad ? D * 2.4 : 0, lv * STEP, bad ? Math.sin(e * 44) * 0.09 : 0); G.scale.setScalar(Math.max(0.001, pop) * (sel && !g.done ? 1.06 : 1) * (gap < 3 ? 0.78 : 1));
  });
  return (
    <group ref={ref} visible={!g.hidden.includes(word)} onPointerDown={(e) => { e.stopPropagation(); onTap(i); }}>
      <PadBody kind={kindOf(lv)} c={c} />
      {sel && !g.done && <Glow c="#fff3a8" s={6.2} opacity={0.6} />}
      <sprite position={[0, gap < 3 && i === 1 ? 4.3 : 2.35, 0]} scale={gap < 3 ? [3.7, 1.56, 1] : [3.5, 1.48, 1]} renderOrder={9}><spriteMaterial map={tex} transparent depthTest={false} fog={false} /></sprite>
    </group>
  );
}

const DARK = Array.from({ length: 34 }, (_, i) => { const p = cyl(4 + Math.sqrt(i / 34) * 25, i * 2.4, ((i * 5) % 4) * 0.35 - 0.6); return { p: p.toArray() as V3, s: 11 + ((i * 7) % 5) * 1.6 }; });
/** Mây giông dâng dần theo đồng hồ. Ở tầng thấp mây nằm trên mặt cỏ và đặc dần, không chìm một nửa xuống đất. */
function Storm({ y }: { y: RefObject<number> }) {
  const root = useRef<Group>(null), bolt = useRef<Group>(null);
  useFrame(({ clock }) => {
    const e = clock.elapsedTime, seen = Math.min(1, Math.max(0, (y.current + 5.6) / 3.6));
    if (root.current) {
      root.current.position.y = y.current; root.current.rotation.y = e * 0.06; root.current.visible = seen > 0;
      DARK.forEach((q, i) => { const s = root.current!.children[i] as Sprite; s.position.y = Math.max(q.p[1], q.s * 0.2 - 1.45 - y.current); s.material.opacity = 0.95 * seen; });
    } if (bolt.current) bolt.current.visible = Math.sin(e * 2.3) + Math.sin(e * 5.1) > 1.45; });
  return <group ref={root}>{DARK.map((q, i) => <Cloud key={i} s={q.s} k={i} c={["#565b74", "#6b7088", "#484c66"][i % 3]!} opacity={0.95} position={q.p} />)}<group ref={bolt}>{[0.6, 2.4, 4.3].map((a) => <Glow key={a} c="#dfe6ff" s={16} opacity={0.85} position={cyl(15, a, 1.5).toArray()} />)}</group></group>;
}

/** Đồng cỏ quanh gốc cây đậu. */
function Ground() {
  const g = useMemo(() => ({
    trees: ring(40, 19, 46, 4).map(({ x, z, i }): TreeAt => ({ x, z, s: 1.1 + ((i * 7) % 5) * 0.14, ...(i % 7 === 3 ? { k: 0, c: "#d9a3b4" } : {}) })), bushes: ring(18, 5, 30, 6).map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.9 + (i % 3) * 0.3 })), tufts: ring(330, 4, 32, 9).map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.8 + (i % 4) * 0.16 })), flowers: ring(110, 4, 26, 12).map(({ x, z }): V3 => [x, 0, z]), rocks: ring(9, 6, 28, 15).map(({ x, z, i }) => ({ p: [x, 0.1, z] as V3, s: [0.6 + (i % 3) * 0.35, 0.55, 0.6 + (i % 2) * 0.3] as V3 })),
  }), []);
  return <group position={[0, -1.45, 0]}><Land flat={34} amp={8} /><Mountains c="#cfe8f4" r={150} h={24} /><Trees at={g.trees} cast={false} /><Bushes at={g.bushes} /><Tufts at={g.tufts} /><Flowers at={g.flowers} /><Boulders at={g.rocks} /></group>;
}
/** Lâu đài mây ở đỉnh. */
const CASTLE = (): Part[] => [[0, 0, 5.4, 1.7], [2.6, 0.6, 3.6, 1.1], [-2.6, 0.6, 3.8, 1.1], [0.4, 2.6, 2.8, 1.1]].flatMap(([x, z, h, w]): Part[] => [{ g: "TUBE", c: "#ffe3ee", m: "blocks", s: [w! * 2, h!, w! * 2], p: [x!, h! / 2, z!] }, { g: "TUBE", c: "#ffc2d6", m: "slab", s: [w! * 2.3, 0.34, w! * 2.3], p: [x!, h!, z!] }, { g: "CONE", c: "#5a6b8f", m: "roof", s: [w! * 2.5, w! * 2.3, w! * 2.5], p: [x!, h! + w! * 1.3, z!] }, { c: "#ffdf9e", glow: 0.9, s: [0.34, 0.8, w! * 2.04], p: [x!, h! * 0.62, z!] }]);
const Castle = ({ y }: { y: number }) => <group position={[0, y, 0]}><Solid id="castle" parts={CASTLE} />{[[0, 0, 22], [5, 2, 13], [-5, 1, 14], [1, -5, 13], [-1, 5, 14]].map(([x, z, s], i) => <Cloud key={`${x}${z}`} s={s!} k={i} position={[x!, -1, z!]} />)}<Glow c="#ffe6b8" s={22} opacity={0.3} position={[0, 4, 0]} /></group>;

interface Live { jump: { t: number; i: number } | null; want: number | null }
function Scene({ p, g, live, sel, land, onTap }: { p: StageProps; g: Quest; live: RefObject<Live>; sel: number; land: (i: number) => void; onTap: (i: number) => void }) {
  const { camera, size } = useThree(), tall = size.width / size.height < 1, gap = tall ? 2.9 : 3.9;
  const climbs = useRef<{ lv: number; i: number }[]>([{ lv: 0, i: 1 }]), [trail, setTrail] = useState(climbs.current), here = trail[trail.length - 1]!, next = here.lv + 1;
  const hero = useRef<Group>(null), lift = useRef<Group>(null), storm = useRef(-5), spark = useRef<SparkApi | null>(null), motion = useRef<Motion>({ run: 0, air: false, mood: "idle" }), fall = useRef(-1), turn = useRef(here.lv * STEP), high = useRef(0), a = useMemo(() => new Vector3(), []), b = useMemo(() => new Vector3(), []), feet = useRef(padAt(0, 1, gap));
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
      <Sky look={skyFor(here.lv)} near={36} far={120} speed={0.9} /><Lights sky="#f2f7ff" ground={here.lv < 6 ? "#c2e89a" : "#c4b8f5"} area={16} />
      <group dispose={null}>
        {here.lv < 6 && <Ground />}<Stalk /><group position={[0, RISE * 3.4, 0]}><Clouds n={9} r={34} y={2} spread={5} /></group><group position={[0, RISE * 7, 0]}><Clouds n={9} r={36} y={3} spread={5} night={here.lv >= 8} /></group>
        <Castle y={RISE * (p.total + 2.6)} /><Storm y={storm} />
        {trail.map((s) => { const q = padAt(s.lv, s.i, gap); return <group key={s.lv} position={[q.x, q.y, q.z]} rotation={[0, s.lv * STEP, 0]} scale={gap < 3 ? 0.78 : 1}>{s.lv === 0 ? <Solid id="stump" parts={STUMP} /> : <PadBody kind={kindOf(s.lv)} c={PADS[s.i % 3]!} />}</group>; })}
        {p.round.options.map((o, i) => <Pad key={`${p.round.rid}-${o}-${next}`} p={p} g={g} i={i} lv={next} gap={gap} sel={sel === i} onTap={onTap} />)}
        <group ref={hero}><Blob r={0.55} />{p.hopeArmed && <Glow c="#ffd35c" s={5} opacity={0.6} position={[0, 0.9, 0]} />}<Person motion={motion} look={hero3d()} items={p.equipped} /><group position={[0.85, 0, -0.2]}><Pet items={p.equipped} /></group></group>
        <group ref={lift} visible={false}><Cloud s={4.6} k={0} position={[0, -0.5, 0]} /><Cloud s={3.6} k={1} position={[0.4, -0.5, 0.5]} /></group>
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
        <View camera={{ fov: 50, near: 0.3, far: 220, position: [0, 6, 20] }} onLost={onLost} aria-hidden>
          <Scene p={p} g={g} live={live} sel={sel} land={land} onTap={choose} />
        </View>
        <StageOverlay p={p} g={g} bossKey="arcade.climb_boss" />
      </div>
      <StageControls p={p} g={g} choose={choose} label={t("arcade.climb_pick")} hint={t("arcade.climb_hint")} on={sel} />
    </div>
  );
}
