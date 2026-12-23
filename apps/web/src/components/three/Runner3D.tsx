"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CanvasTexture, Object3D, PerspectiveCamera, SRGBColorSpace, type Group, type InstancedMesh, type Mesh } from "three";
import { t } from "@/i18n";
import { Pop } from "@/components/arcade/fx";
import { RunnerControls, RunnerOverlay } from "@/components/arcade/RunnerHud";
import type { StageProps } from "@/components/arcade/types";
import { JUMP_MS, LANE_TINT, sceneOf, useRunner, type Item, type Runner, type Scene } from "@/components/arcade/useRunner";
import { Owl, Pet, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, Disc, GEO, Lights, mat, PerfGuard, startDpr, Tube } from "./parts";

const LANE_W = 2.5;
/** Quãng đường (mét) ứng với z = 1 trong luật chơi. */
const LEN = 80;
const laneX = (i: number) => (i - 1) * LANE_W;
const LOOP = 96, BACK = 12;

const LOOK: Record<Scene, { sky: string; ground: string; road: string; hill: string; leaf: string; dash: string }> = {
  meadow: { sky: "#8fd8ff", ground: "#7ccb70", road: "#c9b28a", hill: "#5fb488", leaf: "#3f9f5c", dash: "#fff6dc" },
  desert: { sky: "#ffd9a0", ground: "#ecc985", road: "#c89a5e", hill: "#dba45f", leaf: "#7d9a3a", dash: "#fff0cf" },
  snow: { sky: "#cfe4ff", ground: "#f2f8ff", road: "#a9bfdc", hill: "#bfd6ef", leaf: "#4a8f8a", dash: "#ffffff" },
};

/** Biển chữ trên cổng (vẽ bằng canvas 2D). Người dùng trình đọc màn hình dùng các nút HTML bên dưới. */
function useSign(text: string, bg: string, struck: boolean) {
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 216;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(4, 4, 504, 208, 44); g.fill();
    g.fillStyle = bg; g.beginPath(); g.roundRect(18, 18, 476, 180, 34); g.fill();
    let px = 104;
    const font = () => { g.font = `900 ${px}px "Nunito Variable", ui-rounded, system-ui, sans-serif`; };
    font();
    while (px > 30 && g.measureText(text).width > 440) { px -= 4; font(); }
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffffff"; g.strokeStyle = "#0009"; g.lineWidth = 8; g.lineJoin = "round";
    g.strokeText(text, 256, 112); g.fillText(text, 256, 112);
    if (struck) { g.strokeStyle = "#ff4d67"; g.lineWidth = 16; g.beginPath(); g.moveTo(40, 112); g.lineTo(472, 112); g.stroke(); }
    const tx = new CanvasTexture(cv);
    tx.colorSpace = SRGBColorSpace; tx.anisotropy = 4;
    return tx;
  }, [text, bg, struck]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

const GATE_BG = ["#1c6fb8", "#6b45d6", "#a85a08"];
function Gate({ text, i, tone, struck, mine }: { text: string; i: number; tone: "" | "good" | "bad" | "off"; struck: boolean; mine: boolean }) {
  const bg = tone === "good" ? "#128a5c" : tone === "bad" ? "#c81e42" : tone === "off" || struck ? "#59607c" : GATE_BG[i]!;
  const tint = tone === "good" ? "#2ed99a" : tone === "bad" ? "#ff4d67" : tone === "off" || struck ? "#8d94ad" : LANE_TINT[i]!;
  const tex = useSign(text, bg, struck);
  return (
    <group position={[laneX(i), 0, 0]}>
      {[-1.08, 1.08].map((x) => <Tube key={x} c={tint} glow={mine ? 0.5 : 0.1} s={[0.2, 3.1, 0.2]} position={[x, 1.55, 0]} />)}
      <Box c={tint} glow={mine ? 0.5 : 0.1} s={[2.36, 0.16, 0.2]} position={[0, 2.1, 0]} />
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
      {item.kind === "star" ? <>{[0, 1, 2, 3, 4].map((k) => <Cone key={k} c="#ffd35c" glow={0.7} s={[0.3, 0.44, 0.16]} position={[Math.sin(k * 1.2566) * 0.26, Math.cos(k * 1.2566) * 0.26, 0]} rotation={[0, 0, -k * 1.2566]} />)}<Ball c="#ffd35c" glow={0.7} s={[0.42, 0.42, 0.18]} /></>
        : item.kind === "rock" ? <><Blob r={0.9} /><Ball c="#8d867e" s={[1.5, 1.1, 1.1]} position={[0, 0.4, 0]} /><Ball c="#a8a097" s={[0.8, 0.7, 0.7]} position={[0.4, 0.55, 0.25]} /></>
          : <><Blob r={0.9} /><Tube c="#8a5527" s={[0.72, 1.9, 0.72]} position={[0, 0.38, 0]} rotation={[0, 0, Math.PI / 2]} />{[-0.96, 0.96].map((x) => <Tube key={x} c="#d9a46a" s={[0.6, 0.02, 0.6]} position={[x, 0.38, 0]} rotation={[0, 0, Math.PI / 2]} />)}</>}
    </group>
  );
}

/** Cây/xương rồng và vạch kẻ đường trôi về phía sau theo quãng đường đã chạy (InstancedMesh, 3 lệnh vẽ). */
function Scenery({ dist, scene }: { dist: RefObject<number>; scene: Scene }) {
  const trunk = useRef<InstancedMesh>(null), leaf = useRef<InstancedMesh>(null), dash = useRef<InstancedMesh>(null);
  const L = LOOK[scene];
  const o = useMemo(() => new Object3D(), []);
  const trees = useMemo(() => Array.from({ length: 44 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (6.2 + ((i * 7) % 11)), z: (i / 44) * LOOP, s: 0.8 + ((i * 13) % 10) / 11 })), []);
  const shape = scene === "snow" ? GEO.CONE : GEO.BALL;
  useFrame(() => {
    const T = trunk.current, F = leaf.current, D = dash.current;
    if (!T || !F || !D) return;
    trees.forEach((p, i) => {
      const z = ((p.z + dist.current) % LOOP) - LOOP + BACK, s = p.s;
      const cactus = scene === "desert";
      o.position.set(p.x, 0.6 * s, z); o.scale.set(cactus ? 1.3 * s : 0.4 * s, 1.2 * s, cactus ? 0.35 * s : 0.4 * s); o.updateMatrix(); T.setMatrixAt(i, o.matrix);
      o.position.set(p.x, (cactus ? 1.3 : 2.3) * s, z); o.scale.set((cactus ? 0.75 : 2.1) * s, (scene === "snow" ? 3.4 : 2.6) * s, (cactus ? 0.75 : 2.1) * s); o.updateMatrix(); F.setMatrixAt(i, o.matrix);
    });
    for (let i = 0; i < 32; i++) { o.position.set(i % 2 ? LANE_W / 2 : -LANE_W / 2, 0.02, ((Math.floor(i / 2) * 6 + dist.current) % LOOP) - LOOP + BACK); o.scale.set(0.14, 0.02, 2.2); o.updateMatrix(); D.setMatrixAt(i, o.matrix); }
    T.instanceMatrix.needsUpdate = F.instanceMatrix.needsUpdate = D.instanceMatrix.needsUpdate = true;
  });
  return (
    <group key={scene}>
      <instancedMesh ref={trunk} args={[GEO.TUBE, mat(scene === "desert" ? L.leaf : "#8a5a34"), 44]} frustumCulled={false} />
      <instancedMesh ref={leaf} args={[shape, mat(L.leaf), 44]} frustumCulled={false} />
      <instancedMesh ref={dash} args={[GEO.BOX, mat(L.dash), 32]} frustumCulled={false} />
    </group>
  );
}

function World({ p, run }: { p: StageProps; run: Runner }) {
  const { round, index, picked, equipped, hopeArmed } = p;
  const { live, lane, items, hint, done, ok, hurt } = run;
  const scene = sceneOf(index), L = LOOK[scene];
  const dist = useRef(0), shown = useRef(1), rid = useRef(round.rid), coast = useRef(0);
  const gates = useRef<Group>(null), hero = useRef<Group>(null), pet = useRef<Group>(null), glow = useRef<Mesh>(null);
  const motion = useRef<OwlMotion>({ run: 1, air: false, mood: "idle" });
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
      <color attach="background" args={[L.sky]} />
      <fog attach="fog" args={[L.sky, 38, 84]} />
      <Lights sky="#f2faff" ground={L.ground} />
      <group dispose={null}>
        <Disc c={L.ground} s={260} position={[0, -0.05, -40]} />
        <Box c={L.road} s={[LANE_W * 3 + 0.7, 0.05, 130]} position={[0, -0.02, -45]} />
        {[-1, 1].map((d) => <Box key={d} c="#ffffff" s={[0.18, 0.1, 130]} position={[d * (LANE_W * 1.5 + 0.35), 0.02, -45]} />)}
        {!done && <Box c={LANE_TINT[lane]!} glow={0.25} opacity={0.35} s={[LANE_W - 0.25, 0.02, 100]} position={[laneX(lane), 0.02, -40]} />}
        {[[-34, 22], [-14, 14], [16, 16], [38, 26]].map(([x, s]) => <mesh key={x} geometry={GEO.BALL} scale={[s! * 1.7, s!, 8]} position={[x!, 0, -74]}><meshBasicMaterial color={L.hill} fog={false} /></mesh>)}
        <mesh geometry={GEO.BALL} scale={8} position={[17, 25, -80]}><meshBasicMaterial color="#fff3b8" fog={false} /></mesh>
        <Scenery dist={dist} scene={scene} />
        {items.map((it) => <Thing key={it.id} item={it} live={live} />)}
        <group ref={hero}><group rotation={[0, Math.PI, 0]}><Owl motion={motion} items={equipped} /></group></group>
        <group ref={pet} position={[0.95, 0, 0.7]} rotation={[0, Math.PI, 0]}><Pet items={equipped} /></group>
        <mesh ref={glow} geometry={GEO.DISC} material={mat(hopeArmed ? "#ffd35c" : "#0b1024", hopeArmed ? 0.8 : 0, hopeArmed ? 0.6 : 0.22)} scale={hopeArmed ? 2.2 : 1.5} position={[0, 0.045, 0]} />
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
        <Canvas flat dpr={startDpr()} camera={{ fov: 52, near: 0.3, far: 140, position: [0, 4.5, 7.2] }} gl={{ antialias: true }} aria-hidden>
          <World p={p} run={run} />
          <PerfGuard />
          <ContextGuard onLost={onLost} />
        </Canvas>
        <RunnerOverlay p={p} run={run} track={track} />
        <span className="rn3d-pops" aria-hidden>{pops.map((x) => <Pop key={x.id} tone={x.kind === "star" ? "cyan" : "bad"}>{x.kind === "star" ? t("arcade.star_got") : t("arcade.stumble")}</Pop>)}</span>
      </div>
      <RunnerControls p={p} run={run} hint={t("world.runner_hint")} />
    </div>
  );
}
