"use client";
import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, Vector3, type Group } from "three";
import type { WornItem } from "@/components/ui/Mascot";
import { stage } from "@/lib/stage3d";
import { Blocks } from "./Blocks";
import { Building } from "./Buildings";
import { Clouds, Motes, Party, Scatter } from "./Env";
import { skyAt } from "./layout";
import { Owl, Pet, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Ink, Lights, PerfGuard, startDpr, Tube } from "./parts";

/** Khoảng cách giữa hai cổng; mỗi câu hỏi là một cổng. Cảnh hai bên lặp lại sau mỗi `LOOP` mét. */
const GAP = 11, GATE_AHEAD = 5.2, LOOP = GAP * 6;
const ZONE_GROUND: Record<string, string> = { AIRPORT: "#a9c7b8", LOGISTICS: "#c9d18a", HOTEL: "#a8d99a", HEALTH: "#9edcc0" };

function Gate({ i, heroZ }: { i: number; heroZ: React.RefObject<number> }) {
  const root = useRef<Group>(null), l = useRef<Group>(null), r = useRef<Group>(null);
  const st = useRef({ at: -99, open: 0 });
  useFrame(({ clock }, raw) => {
    const s = st.current, dt = Math.min(raw, 0.1), base = Math.floor(stage.q / 4) * 4;
    // 4 cổng dùng lại xoay vòng: cổng nào đã ở sau lưng thì chuyển lên phía trước
    let at = base + i;
    if (at < stage.q - 1) at += 4;
    if (at !== s.at) { s.at = at; s.open = at < stage.q ? 1 : 0; }
    const want = at < stage.q || (at === stage.q && stage.result === "ok") ? 1 : 0;
    s.open += (want - s.open) * Math.min(1, dt * 7);
    if (!root.current) return;
    root.current.visible = (stage.phase === "quiz" || stage.phase === "done") && at < stage.total && -at * GAP - GATE_AHEAD < heroZ.current - 0.8; // cổng đã qua thì ẩn, kẻo chắn giữa camera và Lucy
    root.current.position.set(at === stage.q && stage.result === "bad" ? Math.sin(clock.elapsedTime * 40) * 0.05 : 0, 0, -at * GAP - GATE_AHEAD);
    if (l.current) l.current.rotation.y = s.open * 1.9;
    if (r.current) r.current.rotation.y = -s.open * 1.9;
  });
  const c = ["#42b8ff", "#c79bff", "#ffb52e", "#ff7ac0"][i]!;
  return (
    <group ref={root}><Ink w={0.07}>
      {[-1, 1].map((d) => <group key={d} position={[d * 2.3, 0, 0]}><Tube c="#f1e6ff" s={[0.7, 3.6, 0.7]} position={[0, 1.8, 0]} /><Ball c={c} glow={0.3} s={0.95} position={[0, 3.9, 0]} /></group>)}
      <Box c={c} s={[4.6, 0.5, 0.5]} position={[0, 3.35, 0]} />
      <group ref={l} position={[-1.95, 0, 0]}><Box c="#7a5236" s={[1.92, 2.7, 0.2]} position={[0.97, 1.4, 0]} /><Ball c="#ffd45c" s={0.3} position={[1.65, 1.4, 0.16]} /></group>
      <group ref={r} position={[1.95, 0, 0]}><Box c="#7a5236" s={[1.92, 2.7, 0.2]} position={[-0.97, 1.4, 0]} /><Ball c="#ffd45c" s={0.3} position={[-1.65, 1.4, 0.16]} /></group>
    </Ink></group>
  );
}

/** Rương báu cuối bài: rung khi chờ, bật nắp khi server trả thưởng. */
function Chest({ party }: { party: React.RefObject<number> }) {
  const root = useRef<Group>(null), lid = useRef<Group>(null), shine = useRef<Group>(null), was = useRef(false);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), g = root.current, e = clock.elapsedTime;
    if (!g) return;
    g.visible = stage.phase === "chest" || stage.phase === "final";
    const open = stage.open || stage.phase === "final";
    if (open && !was.current) party.current++;
    was.current = open;
    g.rotation.z = open ? 0 : Math.sin(e * 16) * 0.05 * Math.max(0, Math.sin(e * 2.2));
    if (lid.current) lid.current.rotation.x += ((open ? -1.9 : 0) - lid.current.rotation.x) * Math.min(1, dt * 8);
    if (shine.current) { shine.current.visible = open; shine.current.rotation.y = e * 0.8; shine.current.position.y = 1.9 + Math.sin(e * 2) * 0.12; }
  });
  return (
    <group ref={root} visible={false} position={[1.7, 0, -0.6]} rotation={[0, -0.35, 0]}>
      <Blob r={1.5} />
      <Ink w={0.08}>
        <Box c="#a8602a" s={[2.3, 1.1, 1.5]} position={[0, 0.55, 0]} />
        {[-0.8, 0.8].map((x) => <Box key={x} c="#ffc933" s={[0.22, 1.16, 1.58]} position={[x, 0.56, 0]} />)}
        <group ref={lid} position={[0, 1.1, -0.75]}><Box c="#c47634" s={[2.36, 0.55, 1.56]} position={[0, 0.28, 0.75]} />{[-0.8, 0.8].map((x) => <Box key={x} c="#ffc933" s={[0.24, 0.6, 1.62]} position={[x, 0.29, 0.75]} />)}<Box c="#ffe27a" glow={0.3} s={[0.42, 0.5, 0.16]} position={[0, 0, 1.56]} /></group>
      </Ink>
      <group ref={shine} visible={false}>{[0, 1, 2, 3, 4, 5].map((i) => <Tube key={i} c="#ffc933" glow={0.4} s={[0.42, 0.08, 0.42]} rotation={[Math.PI / 2, 0, i]} position={[Math.sin(i * 1.05) * 0.75, (i % 3) * 0.25, Math.cos(i * 1.05) * 0.5]} />)}</group>
    </group>
  );
}

function World({ zone, equipped, onReady }: { zone: string; equipped: WornItem[]; onReady: () => void }) {
  const hero = useRef<Group>(null), pet = useRef<Group>(null), side = useRef<Group>(null), sky = useRef<Group>(null);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" });
  const heroZ = useRef(0), party = useRef(0), seen = useRef({ hop: stage.hop, result: stage.result, jump: 0, cheer: 0, ready: false });
  const { camera, size } = useThree(), look = useMemo(() => new Vector3(), []);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    // Bảng câu hỏi nằm giữa (máy tính) hoặc nửa dưới (điện thoại): dời khung hình để Lucy đứng ở phần trống
    const wide = size.width >= 1024;
    camera.fov = 46;
    camera.setViewOffset(size.width, size.height, wide ? size.width * 0.33 : 0, wide ? 0 : size.height * 0.24, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), s = seen.current, h = hero.current, m = motion.current;
    if (!s.ready) { s.ready = true; onReady(); }
    if (!h) return;
    const goal = -(stage.phase === "quiz" ? stage.q : stage.phase === "cards" ? 0 : stage.total) * GAP;
    const d = goal - h.position.z, v = Math.min(Math.abs(d), Math.max(9, Math.abs(d) * 2.6) * dt);
    if (d > GAP * 1.5) h.position.z = goal; else h.position.z += Math.sign(d) * v; // sang chặng mới: về vạch xuất phát
    m.run += ((v > 0.01 ? 1 : 0) - m.run) * Math.min(1, dt * 10);
    if (s.hop !== stage.hop) { s.hop = stage.hop; s.jump = 1; }
    if (s.result !== stage.result) { s.result = stage.result; if (stage.result === "ok") { party.current++; s.jump = 1; } }
    s.jump = Math.max(0, s.jump - dt * 2);
    h.position.y = Math.sin(Math.PI * (1 - s.jump)) * (s.jump > 0 ? 1.1 : 0);
    m.air = s.jump > 0.05;
    m.mood = stage.result === "ok" || stage.phase === "done" || stage.phase === "final" ? "cheer" : stage.result === "bad" ? "sad" : "idle";
    // lúc nghỉ (xem thẻ, nhận thưởng) quay mặt về người chơi; khi chạy thì quay về phía cổng
    const face = stage.phase === "quiz" && (v > 0.01 || stage.result === null) ? Math.PI * 0.86 : 0.3;
    h.rotation.y += (face - h.rotation.y) * Math.min(1, dt * 6);
    if (pet.current) { pet.current.position.x = 1.15; pet.current.position.z += (h.position.z + 0.5 - pet.current.position.z) * Math.min(1, dt * 5); pet.current.rotation.y = h.rotation.y; }
    const z = h.position.z;
    heroZ.current = z;
    if (side.current) side.current.position.z = Math.ceil(z / LOOP) * LOOP;
    if (sky.current) sky.current.position.z = z;
    camera.position.set(0, 3.5 + Math.sin(clock.elapsedTime * 0.6) * 0.06, z + (size.width >= 1024 ? 8.2 : 13));
    camera.lookAt(look.set(0, 1.5, z - 2));
  });
  const { trunks, crowns, stones } = useMemo(() => {
    const spots = Array.from({ length: 78 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (8.5 + ((i * 7) % 15)), z: LOOP * 0.5 - (i / 78) * LOOP * 3, s: 0.9 + ((i * 13) % 10) / 12 }));
    type V = [number, number, number];
    return {
      trunks: spots.map((p) => ({ p: [p.x, 0.7 * p.s, p.z] as V, s: [0.45 * p.s, 1.4 * p.s, 0.45 * p.s] as V })),
      crowns: spots.map((p) => ({ p: [p.x, 2.5 * p.s, p.z] as V, s: [2.5 * p.s, 2.8 * p.s, 2.5 * p.s] as V })),
      stones: Array.from({ length: 90 }, (_, i) => ({ p: [((i * 5) % 3 - 1) * 0.9, 0.02, LOOP * 0.5 - (i / 90) * LOOP * 3] as V, s: [1.1, 0.1, 0.8] as V })),
    };
  }, []);
  const ground = ZONE_GROUND[zone] ?? "#7ccb70";
  return (
    <group dispose={null}>
      <group ref={side}>
        <Box c={ground} s={[90, 0.4, LOOP * 3]} position={[0, -0.22, -LOOP]} />
        <Box c="#ead9ae" s={[4.4, 0.06, LOOP * 3]} position={[0, -0.02, -LOOP]} />
        <Scatter geo="TUBE" color="#d8c28e" items={stones} /><Scatter geo="TUBE" color="#8a5a34" items={trunks} /><Scatter geo="BALL" color="#4fae63" items={crowns} />
        {[0, 1, 2, 3, 4, 5].map((i) => <group key={i} position={[(i % 2 ? 1 : -1) * 7.4, 0, -4 - i * (LOOP / 2)]} rotation={[0, (i % 2 ? -1 : 1) * 0.7, 0]}><Building zone={zone} state="open" lit={1} /></group>)}
      </group>
      <group ref={sky}><Clouds n={8} r={44} y={14} /><group position={[0, 0, -4]}><Motes n={26} r={6} /></group></group>
      {[0, 1, 2, 3].map((i) => <Gate key={i} i={i} heroZ={heroZ} />)}
      <group ref={hero}><Blob r={0.75} /><Owl motion={motion} items={equipped} /><group position={[0, 1, 0]}><Party fire={party} /></group><Chest party={party} /></group>
      <group ref={pet}><Pet items={equipped} /></group>
    </group>
  );
}

/** Đường học 3D phủ sau bài học: mỗi câu là một cổng; trả lời đúng thì cổng mở và Lucy chạy tiếp, cuối bài có rương báu. */
export default function LessonWorld({ zone, equipped, onReady, onLost }: { zone: string; equipped: WornItem[]; onReady: () => void; onLost: () => void }) {
  const sky = useMemo(() => skyAt(new Date().getHours()), []);
  return (
    <div className="stage3d" aria-hidden>
      <Canvas flat dpr={startDpr()} camera={{ fov: 46, near: 0.5, far: 130, position: [0, 3.5, 8.2] }} gl={{ antialias: true }}>
        <color attach="background" args={[sky.sky]} />
        <fog attach="fog" args={[sky.sky, 26, 78]} />
        <Lights sky={sky.light} ground={sky.ground} sun={sky.sun} power={sky.power} />
        <World zone={zone} equipped={equipped} onReady={onReady} />
        <Blocks />
        <PerfGuard />
        <ContextGuard onLost={onLost} />
      </Canvas>
    </div>
  );
}
