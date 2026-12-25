"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ExtrudeGeometry, Object3D, PerspectiveCamera, Shape, type Group, type InstancedMesh, type Mesh } from "three";
import { t } from "@/i18n";
import { Pop } from "@/components/arcade/fx";
import { RunnerControls, RunnerOverlay } from "@/components/arcade/RunnerHud";
import type { StageProps } from "@/components/arcade/types";
import { JUMP_MS, LANE_TINT, sceneOf, useRunner, type Item, type Runner, type Scene } from "@/components/arcade/useRunner";
import { Glow, Sky, type SkyLook } from "./kit";
import type { Kind } from "./look";
import { BOULDER, Boulders, Bushes, Cacti, Flowers, Mountains, Trees, Tufts, type TreeAt, type V3 } from "./Nature";
import { Blob, Box, GEO, Lights, mat, Tube, useSign, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Pet } from "./Wear";

const LANE_W = 2.5;
/** Quãng đường (mét) ứng với z = 1 trong luật chơi. */
const LEN = 80;
const laneX = (i: number) => (i - 1) * LANE_W;
const LOOP = 96, BACK = 12;

interface Place { sky: SkyLook; light: string; bounce: string; ground: [string, Kind, number]; road: [string, Kind, number]; hill: string }
/** Trời, đất và đường của ba vùng. Số cuối của `ground`/`road` là `rep` của chất liệu trong look.ts, để biết vân lặp lại sau bao nhiêu mét. */
const LOOK: Record<Scene, Place> = {
  meadow: { sky: { top: "#2f9dff", mid: "#c2ecff", low: "#b6ecb0", sun: "#fff0c8", sunAt: [0.5, 0.42, -1], stars: 0, cover: 0.5 }, light: "#eaf5ff", bounce: "#c2e89a", ground: ["#7ccb70", "grass", 0.27], road: ["#ffd9b0", "asphalt", 0.2], hill: "#cfe8f4" },
  desert: { sky: { top: "#5fb8ff", mid: "#ffe2c2", low: "#ffcf9a", sun: "#ffdc9a", sunAt: [-0.5, 0.36, -1], stars: 0, cover: 0.24 }, light: "#fff3df", bounce: "#ffcf9a", ground: ["#ffd08a", "dirt", 0.17], road: ["#ffb8a0", "asphalt", 0.2], hill: "#efcfa2" },
  snow: { sky: { top: "#6fb4ff", mid: "#e2f2ff", low: "#e6e9ff", sun: "#fff6e0", sunAt: [0.4, 0.26, -1], stars: 0, cover: 0.7 }, light: "#eef5ff", bounce: "#dfe4ff", ground: ["#eef3f8", "plaster", 0.16], road: ["#c2d4ff", "asphalt", 0.2], hill: "#dfe9f3" },
};
/** Mặt phẳng rộng `w` trôi về phía sau. Vân ảnh lặp lại gần như khít sau 73 ô nên khi vòng lại không thấy giật. */
function Rolling({ dist, w, y, look: [c, m, rep] }: { dist: RefObject<number>; w: number; y: number; look: Place["ground"] }) {
  const ref = useRef<Mesh>(null), P = 73 / rep, len = P + 150;
  useFrame(() => { if (ref.current) ref.current.position.z = 14 - len / 2 + (dist.current % P); });
  return <mesh ref={ref} geometry={GEO.BOX} material={mat(c, 0, 1, m)} scale={[w, 0.1, len]} position={[0, y, 0]} receiveShadow />;
}

const GATE_BG = ["#1c6fb8", "#6b45d6", "#a85a08"];
function Gate({ text, i, tone, struck, mine }: { text: string; i: number; tone: "" | "good" | "bad" | "off"; struck: boolean; mine: boolean }) {
  const bg = tone === "good" ? "#128a5c" : tone === "bad" ? "#c81e42" : tone === "off" || struck ? "#59607c" : GATE_BG[i]!;
  const tint = tone === "good" ? "#2ed99a" : tone === "bad" ? "#ff4d67" : tone === "off" || struck ? "#8d94ad" : LANE_TINT[i]!;
  const tex = useSign(text, bg, struck);
  return (
    <group position={[laneX(i), 0, 0]}>
      {[-1.08, 1.08].map((x) => <Tube key={x} c="#59616b" m="metal" s={[0.16, 3.3, 0.16]} position={[x, 1.65, 0]} />)}
      <Box c={tint} glow={mine ? 0.45 : 0.08} s={[2.36, 0.12, 0.18]} position={[0, 2.12, 0]} /><Box c={tint} glow={mine ? 0.45 : 0.08} s={[2.36, 0.12, 0.18]} position={[0, 3.3, 0]} /><Box c="#33383d" m="enamel" s={[2.3, 1.08, 0.08]} position={[0, 2.71, 0.03]} />
      <mesh position={[0, 2.72, 0.12]}><planeGeometry args={[2.42, 1.02]} /><meshBasicMaterial map={tex} transparent fog={false} /></mesh>
    </group>
  );
}

function Thing({ item, live }: { item: Item; live: Runner["live"] }) {
  const ref = useRef<Group>(null);
  useFrame((st) => {
    const g = ref.current;
    if (!g) return;
    // luật chơi sửa trực tiếp `item`; câu mới thì danh sách cũ không còn trong `live`
    g.position.z = -item.z * LEN;
    g.visible = !(item.hit && item.kind === "star") && g.position.z < 8 && live.current.items.includes(item);
    if (item.kind === "star") { g.rotation.y = st.clock.elapsedTime * 3; g.position.y = 0.95 + Math.sin(st.clock.elapsedTime * 4 + item.id) * 0.12; }
  });
  return (
    <group ref={ref} position={[laneX(item.lane), 0, -item.z * LEN]}>
      {item.kind === "star" ? <><mesh geometry={STAR} material={mat("#e9b13a", 0.28, 1, "metal")} castShadow /><Glow c="#ffd98a" s={2} opacity={0.4} /></>
        : item.kind === "rock" ? <><Blob r={0.95} /><mesh geometry={BOULDER()} material={mat("#a8a196", 0, 1, "asphalt")} scale={[0.82, 0.78, 0.66]} position={[-0.08, 0.36, 0]} rotation={[0, item.id, 0.12]} castShadow receiveShadow /><mesh geometry={BOULDER()} material={mat("#938d83", 0, 1, "asphalt")} scale={0.36} position={[0.7, 0.18, 0.3]} rotation={[0, item.id * 2, 0]} castShadow receiveShadow /></>
          : <><Blob r={0.9} /><Tube c="#7b5a42" m="bark" s={[0.72, 1.9, 0.72]} position={[0, 0.38, 0]} rotation={[0, 0, Math.PI / 2]} />{[-0.955, 0.955].flatMap((x) => [["#d2ab78", 0.62, 0], ["#b98d5c", 0.4, 0.006], ["#cda270", 0.2, 0.012]].map(([c, d, o]) => <Tube key={`${x}${d}`} c={c as string} m="matte" s={[d as number, 0.02, d as number]} position={[x + Math.sign(x) * (o as number), 0.38, 0]} rotation={[0, 0, Math.PI / 2]} />))}<Tube c="#7b5a42" m="bark" s={[0.2, 0.5, 0.2]} position={[0.3, 0.8, 0.1]} rotation={[0.3, 0, -0.4]} /></>}
    </group>
  );
}

const STAR = (() => { const s = new Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.24 : 0.52; if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(0, r); } s.closePath(); return new ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 }).translate(0, 0, -0.05); })();
/** Cây cỏ hai bên và vạch kẻ đường. Cảnh lặp lại sau `LOOP` mét: cả cụm trôi đi một vòng rồi về chỗ cũ, mắt không nhận ra. */
function Scenery({ dist, scene }: { dist: RefObject<number>; scene: Scene }) {
  const root = useRef<Group>(null), dash = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  const at = useMemo(() => {
    const row = <T,>(n: number, f: (x: number, z: number, i: number) => T, near = 6.4, wide = 13) => Array.from({ length: n }, (_, i) => [0, 1].map((k) => f((i % 2 ? 1 : -1) * (near + ((i * 7.3) % wide)), BACK - (i / n) * LOOP - k * LOOP, i))).flat();
    return {
      trees: row(46, (x, z, i): TreeAt => ({ x, z, s: 1.05 + ((i * 13) % 10) / 14, ...(scene === "snow" ? { k: 3, c: i % 3 ? "#8fa8a4" : "#dfe8ec" } : i % 9 === 4 ? { k: 0, c: "#c9a04a" } : {}) }), 7.6, 14),
      bushes: row(scene === "meadow" ? 26 : 0, (x, z, i) => ({ p: [x, 0, z] as V3, s: 0.8 + (i % 4) * 0.2 }), 6),
      tufts: row(scene === "snow" ? 0 : scene === "desert" ? 60 : 190, (x, z, i) => ({ p: [x, 0, z] as V3, s: 0.8 + (i % 5) * 0.14 }), 4.8, 12),
      flowers: row(scene === "meadow" ? 60 : 0, (x, z): V3 => [x, 0, z], 5, 8), rocks: row(scene === "meadow" ? 6 : 16, (x, z, i) => ({ p: [x, 0.05, z] as V3, s: [0.5 + (i % 3) * 0.3, 0.5 + (i % 4) * 0.25, 0.5 + (i % 5) * 0.15] as V3 }), 6),
    };
  }, [scene]);
  useFrame(() => {
    if (root.current) root.current.position.z = dist.current % LOOP;
    const D = dash.current; if (!D) return;
    for (let i = 0; i < 32; i++) { o.position.set(i % 2 ? LANE_W / 2 : -LANE_W / 2, 0.045, ((Math.floor(i / 2) * 6 + dist.current) % LOOP) - LOOP + BACK); o.scale.set(0.13, 0.012, 2.2); o.updateMatrix(); D.setMatrixAt(i, o.matrix); }
    D.instanceMatrix.needsUpdate = true;
  });
  return (
    <group key={scene}>
      <group ref={root}>{scene === "desert" ? <Cacti at={at.trees} /> : <Trees at={at.trees} />}<Bushes at={at.bushes} /><Tufts at={at.tufts} c={scene === "desert" ? "#c9b57a" : undefined} /><Flowers at={at.flowers} /><Boulders at={at.rocks} c={scene === "desert" ? "#b98f66" : scene === "snow" ? "#a9b0b6" : undefined} /></group>
      <instancedMesh ref={dash} args={[GEO.BOX, mat("#f1ede2", 0, 1, "matte"), 32]} frustumCulled={false} receiveShadow />
    </group>
  );
}

function World({ p, run }: { p: StageProps; run: Runner }) {
  const { round, index, picked, equipped, hopeArmed } = p;
  const { live, lane, items, hint, done, ok, hurt } = run;
  const scene = sceneOf(index), L = LOOK[scene];
  const dist = useRef(0), shown = useRef(1), rid = useRef(round.rid), coast = useRef(0);
  const gates = useRef<Group>(null), hero = useRef<Group>(null), pet = useRef<Group>(null), glow = useRef<Group>(null);
  const motion = useRef<Motion>({ run: 1, air: false, mood: "idle" });
  const camera = useThree((s) => s.camera), size = useThree((s) => s.size);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = size.width / size.height < 0.95 ? 68 : 52; // màn hình dọc: mở rộng góc nhìn để thấy đủ 3 làn
    camera.updateProjectionMatrix();
  }, [camera, size]);
  const st = useRef({ done, ok, lane, hurt, calm: p.unlimited });
  st.current = { done, ok, lane, hurt, calm: p.unlimited };
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), R = live.current, s = st.current;
    if (rid.current !== round.rid) { rid.current = round.rid; shown.current = 1; }
    const before = shown.current;
    if (!s.done) shown.current += (R.z - shown.current) * Math.min(1, dt * 14);
    // đúng: chạy xuyên qua cổng; sai: khựng lại trước cổng để đọc đáp án
    else if (s.ok) shown.current -= Math.max(0.16, (shown.current + 0.12) * 2.2) * dt;
    else shown.current += (0.075 - shown.current) * Math.min(1, dt * 5);
    const v = Math.max(0, (before - shown.current) * LEN);
    dist.current += v;
    coast.current = dt > 0 ? v / dt : 0;
    const moving = coast.current > 0.8 ? 1 : 0;
    if (gates.current) { gates.current.position.z = -shown.current * LEN; gates.current.visible = shown.current > -0.1; }
    const left = R.jumpUntil - performance.now();
    const air = left > 0 && !s.done;
    const m = motion.current;
    m.air = air; m.mood = s.done ? (s.ok ? "cheer" : "sad") : s.hurt ? "sad" : "idle";
    m.run += (moving - m.run) * Math.min(1, dt * 10);
    const x = laneX(s.lane), h = hero.current;
    if (h) {
      const dx = x - h.position.x;
      h.position.x += dx * Math.min(1, dt * 13);
      h.position.y = air ? Math.sin(Math.PI * (1 - left / JUMP_MS)) * 1.9 : h.position.y * Math.max(0, 1 - dt * 14);
      h.rotation.z = -dx * 0.12;
      h.rotation.x = s.hurt ? 0.5 : 0;
      camera.position.x += (h.position.x * 0.55 - camera.position.x) * Math.min(1, dt * 6);
      if (pet.current) { pet.current.position.x += (h.position.x + 0.95 - pet.current.position.x) * Math.min(1, dt * 5); }
    }
    camera.position.y = 4.5; camera.position.z = 7.2;
    camera.lookAt(camera.position.x * 0.75, 1.5, -9);
    if (glow.current) glow.current.position.x = h?.position.x ?? 0;
  });
  return (
    <>
      <Sky look={L.sky} near={34} far={88} /><Lights sky={L.light} ground={L.bounce} area={16} />
      <group dispose={null}>
        <Rolling dist={dist} w={300} y={-0.06} look={L.ground} /><Rolling dist={dist} w={LANE_W * 3 + 1.5} y={-0.015} look={L.road} />
        {[-1, 1].map((d) => <Box key={d} c="#f1ede2" m="matte" s={[0.14, 0.02, 130]} position={[d * (LANE_W * 1.5 + 0.1), 0.035, -45]} />)}
        {!done && <Box c={LANE_TINT[lane]!} glow={0.2} opacity={0.2} s={[LANE_W - 0.25, 0.012, 100]} position={[laneX(lane), 0.055, -40]} />}
        <Mountains key={scene} c={L.hill} r={130} h={24} />
        <Scenery dist={dist} scene={scene} />
        {items.map((it) => <Thing key={it.id} item={it} live={live} />)}
        <group ref={hero}><group rotation={[0, Math.PI, 0]}><Person motion={motion} look={hero3d()} items={equipped} /></group></group>
        <group ref={pet} position={[0.95, 0, 0.7]} rotation={[0, Math.PI, 0]}><Pet items={equipped} /></group>
        <group ref={glow} position={[0, 0.04, 0]}><Blob r={0.75} />{hopeArmed && <Glow c="#ffd35c" s={4.6} opacity={0.6} position={[0, 0.8, 0]} />}</group>
      </group>
      <group ref={gates} position={[0, 0, -LEN]}>
        {round.options.map((o, i) => <Gate key={`${round.rid}-${o}`} i={i} text={o} struck={hint === o && !done} mine={lane === i && !done} tone={done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : ""} />)}
      </group>
    </>
  );
}

/** Vượt chướng ngại 3D: camera sau lưng Lucy, 3 làn chạy về phía trước. Luật chơi, HUD và nút bấm dùng chung với bản 2D (useRunner, RunnerHud). */
export default function Runner3D({ onLost, ...p }: StageProps & { onLost: () => void }) {
  const track = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const run = useRunner(p, "x", (L) => { if (track.current) track.current.style.transform = `scaleX(${Math.max(0.001, 1 - L.z)})`; });
  const { done, ok, boosting, bumped, pops, go, jump, choose } = run;
  return (
    <div className="rn">
      <div className={`rn-view rn3d ${bumped % 2 === 1 ? "shake" : ""} ${done && ok ? "flash" : ""} ${boosting && !done ? "boost3d" : ""}`}
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const s0 = swipe.current; swipe.current = null;
          if (done || !s0) return;
          const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
          if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? -1 : 1); return; }
          if (p.unlimited) { const r = e.currentTarget.getBoundingClientRect(); choose(Math.min(2, Math.floor(((e.clientX - r.left) / r.width) * 3))); }
          else jump();
        }}
      >
        <View camera={{ fov: 52, near: 0.3, far: 190, position: [0, 4.5, 7.2] }} onLost={onLost} aria-hidden>
          <World p={p} run={run} />
        </View>
        <RunnerOverlay p={p} run={run} track={track} />
        <span className="rn3d-pops" aria-hidden>{pops.map((x) => <Pop key={x.id} tone={x.kind === "star" ? "cyan" : "bad"}>{x.kind === "star" ? t("arcade.star_got") : t("arcade.stumble")}</Pop>)}</span>
      </div>
      <RunnerControls p={p} run={run} hint={t("world.runner_hint")} />
    </div>
  );
}
