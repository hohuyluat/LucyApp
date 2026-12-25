"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, TorusGeometry, Vector3, type Group } from "three";
import type { WornItem } from "@/components/ui/Mascot";
import { stage } from "@/lib/stage3d";
import { Blocks } from "./Blocks";
import { Building } from "./Buildings";
import { Motes, Party } from "./Env";
import type { Kind } from "./look";
import { Boulders, Bushes, Flowers, Mountains, Trees, Tufts, type TreeAt, type V3 } from "./Nature";
import { Ball, Blob, Box, GEO, mat, Tube, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, turned, type Part } from "./Solid";
import { DaySky, useDay } from "./Weather";
import { Pet } from "./Wear";

/** Khoảng cách giữa hai cổng; mỗi câu hỏi là một cổng. Cảnh hai bên lặp lại sau mỗi `LOOP` mét. */
const GAP = 11, GATE_AHEAD = 5.2, LOOP = GAP * 6;
/** Mặt đường của từng vùng: sân bay, kho vận trải nhựa; nơi khác lát đá. */
const PATH: Record<string, [string, Kind]> = { AIRPORT: ["#b9c4e8", "asphalt"], LOGISTICS: ["#f0c9a0", "asphalt"], OFFICE: ["#ffe0c2", "slab"], HEALTH: ["#d2f2ea", "slab"], INTERVIEW: ["#ead9ff", "slab"] };
const BANNER = ["#3fa9f5", "#9b6cf0", "#ffab2e", "#ff6f9f"];
/** Trụ đá và xà gỗ của một cổng. */
const PORTAL = (): Part[] => [...[-1, 1].flatMap((d): Part[] => [{ c: "#fff0de", m: "blocks", s: [0.72, 3.5, 0.72], p: [d * 2.3, 1.75, 0] }, { c: "#ffd3c2", m: "slab", s: [0.92, 0.24, 0.92], p: [d * 2.3, 0.12, 0] }, { c: "#ffd3c2", m: "slab", s: [0.92, 0.16, 0.92], p: [d * 2.3, 3.56, 0] }, { g: turned("finial", [[0.2, 0], [0.16, 0.08], [0.1, 0.14], [0.24, 0.3], [0.28, 0.46], [0.2, 0.64], [0, 0.72]]), c: "#ffd3c2", m: "slab", s: 1, p: [d * 2.3, 3.64, 0] }]), { c: "#ff8fa8", m: "paint", s: [4, 0.36, 0.34], p: [0, 3.2, 0] }, { c: "#ff8fa8", m: "paint", s: [4, 0.14, 0.22], p: [0, 2.9, 0] }];
/** Một cánh cổng: ván đứng, đai sắt, đinh tán, vòng kéo. `d` = 1 cánh trái, -1 cánh phải. */
const LEAF = (d: 1 | -1) => (): Part[] => [...[0, 1, 2, 3, 4].map((i): Part => ({ c: i % 2 ? "#ff9f7a" : "#ffb38f", m: "wood", s: [0.375, 2.7, 0.13], p: [d * (0.2 + i * 0.385), 1.4, 0] })), ...[0.6, 2.2].flatMap((y): Part[] => [{ c: "#2f3338", m: "metal", s: [1.8, 0.16, 0.17], p: [d * 0.93, y, 0] }, ...[0.25, 0.7, 1.15, 1.6].map((x): Part => ({ g: "BALL", c: "#4a4f55", m: "metal", s: 0.09, p: [d * x, y, 0.09] }))]), { g: new TorusGeometry(0.13, 0.026, 8, 24), c: "#d9a63a", m: "metal", s: 1, p: [d * 1.7, 1.42, 0.12] }];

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
  return (
    <group ref={root}>
      <Solid id="portal" parts={PORTAL} />
      {[-1, 1].map((d) => <Box key={d} c={BANNER[i]!} m="fabric" s={[0.5, 1.5, 0.03]} position={[d * 2.3, 2.35, 0.39]} />)}
      <group ref={l} position={[-1.95, 0, 0]}><Solid id="gateL" parts={LEAF(1)} /></group>
      <group ref={r} position={[1.95, 0, 0]}><Solid id="gateR" parts={LEAF(-1)} /></group>
    </group>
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
      <Solid id="chest" parts={() => [...[0, 1, 2].map((i): Part => ({ c: i % 2 ? "#8a5a34" : "#7a4726", m: "wood", s: [2.3, 0.36, 1.5], p: [0, 0.19 + i * 0.365, 0] })), ...[-0.8, 0.8].map((x): Part => ({ c: "#d9a63a", m: "metal", s: [0.2, 1.14, 1.56], p: [x, 0.56, 0] })), { c: "#3a2418", m: "matte", s: [2.1, 0.04, 1.3], p: [0, 1.09, 0] }]} />
      <group ref={lid} position={[0, 1.1, -0.75]}><Solid id="lid" parts={() => [...[0, 1, 2, 3, 4].map((i): Part => { const a = 0.3 + i * 0.635; return { c: i % 2 ? "#8a5a34" : "#7a4726", m: "wood", s: [2.34, 0.12, 0.5], p: [0, Math.sin(a) * 0.52, 0.75 - Math.cos(a) * 0.68], r: [Math.PI / 2 - a, 0, 0] }; }), ...[-0.8, 0.8].flatMap((x) => [0, 1, 2, 3, 4].map((i): Part => { const a = 0.3 + i * 0.635; return { c: "#d9a63a", m: "metal", s: [0.22, 0.14, 0.52], p: [x, Math.sin(a) * 0.535, 0.75 - Math.cos(a) * 0.7], r: [Math.PI / 2 - a, 0, 0] }; })), { c: "#d9a63a", m: "metal", s: [0.36, 0.42, 0.1], p: [0, 0.02, 1.54] }, { c: "#33261c", m: "matte", s: [0.07, 0.15, 0.02], p: [0, 0, 1.6] }]} /></group>
      <group ref={shine} visible={false}>{[0, 1, 2, 3, 4, 5].map((i) => <Tube key={i} c="#e2ae3a" m="metal" s={[0.42, 0.06, 0.42]} rotation={[Math.PI / 2, 0, i]} position={[Math.sin(i * 1.05) * 0.75, (i % 3) * 0.25, Math.cos(i * 1.05) * 0.5]} />)}</group>
    </group>
  );
}

function World({ zone, equipped, onReady, focus, night, mid }: { zone: string; equipped: WornItem[]; onReady: () => void; /** nơi cần bóng đổ */ focus: React.RefObject<{ x: number; z: number }>; night: boolean; mid: string }) {
  const hero = useRef<Group>(null), pet = useRef<Group>(null), side = useRef<Group>(null), sky = useRef<Group>(null), hills = useRef<Group>(null);
  const motion = useRef<Motion>({ run: 0, air: false, mood: "idle" });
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
    if (sky.current) sky.current.position.z = z; if (hills.current) hills.current.position.z = z; focus.current.z = z - 3;
    camera.position.set(0, 3.5 + Math.sin(clock.elapsedTime * 0.6) * 0.06, z + (size.width >= 1024 ? 8.2 : 13));
    camera.lookAt(look.set(0, 1.5, z - 2));
  });
  const wild = useMemo(() => {
    // một đoạn dài LOOP mét, lặp lại ba lần nên khi cả cụm nhảy một đoạn thì cảnh vẫn khớp
    const row = <T,>(n: number, near: number, wide: number, f: (x: number, z: number, i: number) => T) => Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => ({ x: (i % 2 ? 1 : -1) * (near + ((i * 7.3) % wide)), z: LOOP * 0.5 - (i / n + k) * LOOP, i }))).flat()
      // chừa chỗ các tòa nhà hai bên đường
      .filter(({ x, z }) => [0, 1, 2, 3, 4, 5].every((j) => [0, 1, -1].every((k) => Math.hypot(x - (j % 2 ? 1 : -1) * 8, z - (-4 - j * (LOOP / 2) + k * LOOP * 3)) > (near < 6 ? 4 : 5)))).map(({ x, z, i }) => f(x, z, i));
    return {
      trees: row(34, 9, 15, (x, z, i): TreeAt => ({ x, z, s: 1.05 + ((i * 13) % 10) / 13, ...(i % 9 === 4 ? { k: 0, c: "#d9a3b4" } : i % 11 === 6 ? { k: 1, c: "#c9a04a" } : {}) })),
      bushes: row(20, 4.4, 7, (x, z, i) => ({ p: [x, 0, z] as V3, s: 0.7 + (i % 4) * 0.2 })), tufts: row(150, 3.1, 12, (x, z, i) => ({ p: [x, 0, z] as V3, s: 0.7 + (i % 5) * 0.13 })), flowers: row(44, 3.2, 7, (x, z): V3 => [x, 0, z]), rocks: row(6, 5, 8, (x, z, i) => ({ p: [x, 0.06, z] as V3, s: [0.4 + (i % 3) * 0.2, 0.36, 0.4 + (i % 2) * 0.2] as V3 })),
    };
  }, []);
  const [pc, pm] = PATH[zone] ?? ["#ffd9b0", "paving"];
  return (
    <group dispose={null}>
      <group ref={side}>
        <Trees at={wild.trees} /><Bushes at={wild.bushes} /><Tufts at={wild.tufts} /><Flowers at={wild.flowers} /><Boulders at={wild.rocks} />
        {[0, 1, 2, 3, 4, 5].map((i) => <group key={i} position={[(i % 2 ? 1 : -1) * 7.4, 0, -4 - i * (LOOP / 2)]} rotation={[0, (i % 2 ? -1 : 1) * 0.7, 0]}><Building zone={zone} state="open" lit={night ? 1 : 0.4} night={night} /></group>)}
      </group>
      {/* mặt đất, mặt đường đứng yên suốt bài (vân ảnh không nhảy theo cụm cây nhà) */}
      <mesh geometry={GEO.BOX} material={mat("#7ccb70", 0, 1, "grass")} scale={[260, 0.4, 460]} position={[0, -0.22, -160]} receiveShadow /><mesh geometry={GEO.BOX} material={mat(pc, 0, 1, pm)} scale={[4.2, 0.06, 460]} position={[0, -0.02, -160]} receiveShadow />{[-1, 1].map((d) => <mesh key={d} geometry={GEO.BOX} material={mat("#a89d8b", 0, 1, "slab")} scale={[0.22, 0.14, 460]} position={[d * 2.2, -0.02, -160]} receiveShadow />)}
      <group ref={hills}><Mountains c={mid} r={140} h={26} /></group><group ref={sky}>{night && <group position={[0, 0, -4]}><Motes n={26} r={6} color="#d8ff9a" /></group>}</group>
      {[0, 1, 2, 3].map((i) => <Gate key={i} i={i} heroZ={heroZ} />)}
      <group ref={hero}><Blob r={0.55} /><Person motion={motion} look={hero3d()} items={equipped} /><group position={[0, 1, 0]}><Party fire={party} /></group><Chest party={party} /></group>
      <group ref={pet}><Pet items={equipped} /></group>
    </group>
  );
}

/** Đường học 3D phủ sau bài học: mỗi câu là một cổng; trả lời đúng thì cổng mở và Lucy chạy tiếp, cuối bài có rương báu. */
export default function LessonWorld({ zone, equipped, onReady, onLost }: { zone: string; equipped: WornItem[]; onReady: () => void; onLost: () => void }) {
  const day = useDay(), focus = useRef({ x: 0, z: 0 });
  return (
    <div className="stage3d" aria-hidden>
      <View camera={{ fov: 46, near: 0.5, far: 190, position: [0, 3.5, 8.2] }} onLost={onLost}>
        <DaySky day={day} near={30} far={92} touch={false} area={16} focus={focus} />
        <World zone={zone} equipped={equipped} onReady={onReady} focus={focus} night={day.night} mid={day.mid} />
        <Blocks />
      </View>
    </div>
  );
}
