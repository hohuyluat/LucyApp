"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import type { WornItem } from "@/components/ui/Mascot";
import { markView3DFailed } from "@/lib/view3d";
import { Clouds } from "./Env";
import { Glow, Round } from "./kit";
import type { Pose } from "./Owl";
import { Ball, Box, Cone, ContextGuard, Disc, Ink, PerfGuard, startDpr, Tube } from "./parts";
import { At, Bed, Carton, Chair, Cup, Desk, Lamp, Plant, Sofa, Trophy, WallClock } from "./RoomProps";
import { Host, hostOf, stopAt, Walker, type Speaking, type Stop } from "./RoomStage";
import { Touch, TouchCtx, type TouchApi } from "./Touch";
import { DaySky, useDay, WeatherFx, type Day } from "./Weather";

const WIDE: Stop = { at: [0.4, 3.6], cam: [0, 8.4, 20.5], look: [0, 2.2, -1] };
const HOST_AT: [number, number] = [3.2, 4.4];
const TALK: Stop = { at: [1, 5], cam: [1.6, 3.4, 11.4], look: [2.4, 1.7, 3.8] };

/** Nằm giường, ngâm bồn, ngồi ghế: Lucy ở hẳn trên món đồ chứ không đứng cạnh. */
const SEATS: Record<string, { at: [number, number]; lift: number; face: [number, number] }> = {
  "sleep:bed": { at: [-7.2, -3.9], lift: 1, face: [20, -3.9] }, "wash:bath": { at: [7.3, -0.6], lift: 0.55, face: [-10, 1] }, "sit:sofa": { at: [-7.3, 1.1], lift: 0.75, face: [10, 4] },
};
/** Đồ trang trí mua bằng Xu, theo sku trong server/catalog.ts. */
const BEDS: Record<string, string> = { BED_CLOUD: "#bfe4ff", BED_ROYAL: "#8a2f6b" };
const RUGS: Record<string, ReactNode> = {
  RUG_STAR: <><Disc c="#ffd35c" s={6.6} position={[0, 0.02, 1.4]} />{[0, 1, 2, 3, 4].map((i) => <Cone key={i} c="#ff9d2e" s={[1.5, 0.05, 1.5]} position={[Math.sin(i * 1.257) * 1.5, 0.04, 1.4 + Math.cos(i * 1.257) * 1.5]} />)}</>,
  RUG_RAINBOW: <>{["#ff5a70", "#ff9d2e", "#ffd35c", "#5fca70", "#42a8ee", "#9a6bea"].map((c, i) => <Disc key={c} c={c} s={7.2 - i * 1.05} position={[0, 0.02 + i * 0.006, 1.4]} />)}</>,
};
const PLANTS: Record<string, ReactNode> = {
  PLANT_CACTUS: <><Tube c="#e2714f" s={[0.9, 0.7, 0.9]} position={[0, 0.35, 0]} /><Ink><Ball c="#4fae63" s={[0.8, 2.1, 0.8]} position={[0, 1.6, 0]} />{[-1, 1].map((d) => <group key={d}><Ball c="#4fae63" s={[0.7, 0.36, 0.36]} position={[d * 0.55, 1.4 + d * 0.2, 0]} /><Ball c="#4fae63" s={[0.36, 0.8, 0.36]} position={[d * 0.85, 1.7 + d * 0.2, 0]} /></group>)}<Ball c="#ff8fb4" s={0.36} position={[0, 2.7, 0]} /></Ink></>,
  PLANT_SAKURA: <><Tube c="#7a5a86" s={[1.1, 0.6, 1.1]} position={[0, 0.3, 0]} /><Ink><Tube c="#8a5a34" s={[0.3, 1.9, 0.3]} position={[0, 1.4, 0]} rotation={[0, 0, 0.12]} />{[[0, 2.9, 0, 1.7], [-0.7, 2.4, 0.2, 1.1], [0.7, 2.5, -0.1, 1.2], [0.1, 2.4, 0.6, 1]].map(([x, y, z, s]) => <Ball key={`${x}`} c="#ffb3cf" s={s!} position={[x!, y!, z!]} />)}</Ink></>,
};
const LAMPS: Record<string, ReactNode> = {
  LAMP_MOON: <><Tube c="#5a6080" s={[0.7, 0.1, 0.7]} position={[0, 0.05, 0]} /><Tube c="#5a6080" s={[0.1, 2, 0.1]} position={[0, 1, 0]} /><Ball c="#fff3c4" glow={1} s={1.1} position={[0, 2.5, 0]} /><Glow c="#ffe9a8" s={3.4} opacity={0.5} position={[0, 2.5, 0]} /></>,
  LAMP_LAVA: <><Cone c="#4a4d70" s={[1, 1, 1]} position={[0, 0.5, 0]} /><Tube c="#ff6aa8" glow={0.5} opacity={0.6} s={[0.7, 1.7, 0.7]} position={[0, 1.6, 0]} />{[[0, 1.2, 0.36], [0.1, 1.7, 0.28], [-0.08, 2.1, 0.22]].map(([x, y, s]) => <Ball key={y} c="#ffd35c" glow={1} s={s!} position={[x!, y!, 0]} />)}<Tube c="#4a4d70" s={[0.6, 0.3, 0.6]} position={[0, 2.55, 0]} /></>,
};
const WALLS: Record<string, { wall: string; trim: string; extra?: ReactNode }> = {
  WALL_SKY: { wall: "#a9dcff", trim: "#ffffff", extra: <>{[[-6, 5.6, 1.1], [-1.4, 6, 0.8], [7.6, 5.9, 0.9]].map(([x, y, s]) => <group key={x} position={[x!, y!, -7]} scale={s}><Ball c="#ffffff" s={[1.5, 0.7, 0.2]} /><Ball c="#ffffff" s={[0.9, 0.8, 0.22]} position={[0.3, 0.3, 0]} /></group>)}</> },
  WALL_GALAXY: { wall: "#3a2f78", trim: "#9a6bea", extra: <>{Array.from({ length: 26 }, (_, i) => <Ball key={i} c={i % 3 ? "#ffffff" : "#ffd35c"} glow={1} s={0.08 + (i % 4) * 0.035} position={[-9 + ((i * 7.3) % 18), 1.4 + ((i * 3.1) % 5.2), -7.05]} />)}</> },
};
const PLAIN = { wall: "#ffe6c9", trim: "#c98650", extra: null };

const Kitchen = () => <group>
  <Round c="#7fd0c4" s={[4.6, 1.3, 1.1]} position={[0, 0.65, 0]} /><Round c="#ffffff" s={[4.8, 0.14, 1.25]} r={0.05} position={[0, 1.36, 0]} />
  <Touch w="sink" dot={[-1.5, 2.3, 0]}><Box c="#b9c3dd" s={[1.1, 0.06, 0.7]} position={[-1.5, 1.44, 0.05]} /><Tube c="#8d94ad" s={[0.09, 0.6, 0.09]} position={[-1.5, 1.7, -0.35]} /><Tube c="#8d94ad" s={[0.09, 0.4, 0.09]} position={[-1.5, 2, -0.18]} rotation={[Math.PI / 2, 0, 0]} /></Touch>
  <Touch w="pan" dot={[0.75, 2.05, 0.1]}><Tube c="#4a4d70" s={[0.85, 0.13, 0.85]} position={[0.3, 1.52, 0]} /><Box c="#4a4d70" s={[0.7, 0.07, 0.12]} position={[0.95, 1.55, 0.2]} rotation={[0, -0.3, 0]} /></Touch>
  <Touch w="egg" dot={[0.3, 2.05, 0]}><Ball c="#fff6dc" s={[0.46, 0.07, 0.46]} position={[0.3, 1.6, 0]} /><Ball c="#ffb52e" s={0.18} position={[0.3, 1.63, 0]} /></Touch>
  <group position={[1.8, 1.43, 0.1]}><Cup /></group>
</group>;
const Fridge = () => <Touch w="refrigerator" dot={3.8}><Round c="#dff3ff" s={[1.6, 3.4, 1.3]} position={[0, 1.7, 0]} /><Box c="#8fb6e8" s={[1.62, 0.06, 1.32]} position={[0, 2.3, 0]} />{[2.7, 1.5].map((y) => <Box key={y} c="#8d94ad" s={[0.09, 0.6, 0.1]} position={[-0.55, y, 0.7]} />)}</Touch>;
const Bath = () => <group>
  <Touch w="bath" dot={[0, 2.2, 0]}><Round c="#ffffff" s={[3.2, 1.1, 1.7]} r={0.4} position={[0, 0.65, 0]} /><Round c="#8fdcff" s={[2.7, 0.3, 1.25]} r={0.14} ink={0} position={[0, 1.12, 0]} />{[[-0.8, 0.2, 0.42], [-0.4, -0.2, 0.34], [0.2, 0.25, 0.4], [0.7, -0.1, 0.3]].map(([x, z, s]) => <Ball key={x} c="#ffffff" s={s!} position={[x!, 1.32, z!]} />)}</Touch>
  <group position={[2.2, 0, 0.1]}><Round c="#7fd0c4" s={[0.8, 1.2, 0.8]} position={[0, 0.6, 0]} /><Touch w="soap" dot={[-0.15, 1.7, 0.15]}><Round c="#ff9fc8" s={[0.36, 0.18, 0.24]} r={0.07} ink={0.02} position={[-0.15, 1.3, 0.15]} /></Touch><Touch w="toothbrush" dot={[0.22, 2.2, 0]}><Tube c="#c9f1ff" s={[0.24, 0.32, 0.24]} position={[0.22, 1.36, 0]} /><Box c="#3d8fd6" s={[0.06, 0.62, 0.06]} position={[0.24, 1.62, 0]} rotation={[0, 0, -0.15]} /><Box c="#ffffff" s={[0.12, 0.18, 0.08]} position={[0.22, 1.92, 0]} /></Touch></group>
  <group position={[-2.1, 0, -0.2]}>{[-0.5, 0.5].map((x) => <Box key={x} c="#8d94ad" s={[0.08, 2, 0.08]} position={[x, 1, 0]} />)}<Touch w="towel" dot={2.4}><Round c="#ffb27a" s={[0.95, 1.05, 0.14]} r={0.05} position={[0, 1.5, 0]} /><Box c="#ffffff" s={[0.97, 0.12, 0.16]} position={[0, 1.2, 0]} /></Touch></group>
</group>;
const Tv = () => <group><Round c="#a8693c" s={[2.6, 0.7, 0.8]} position={[0, 0.35, 0]} /><Touch w="television" dot={2.9}><Round c="#2c2f4e" s={[2.3, 1.45, 0.16]} position={[0, 1.65, 0]} /><Box c="#57c8ff" glow={0.7} s={[2.08, 1.22, 0.18]} position={[0, 1.65, 0.01]} /><Ball c="#ffd35c" glow={0.8} s={[0.5, 0.5, 0.05]} position={[-0.4, 1.8, 0.1]} /><Box c="#5fca70" glow={0.6} s={[2.08, 0.32, 0.2]} position={[0, 1.2, 0.01]} /></Touch></group>;
const Guitar = () => <Touch w="guitar" dot={3}><group rotation={[-0.18, 0, 0.12]}><Ink><Ball c="#d9822b" s={[1.05, 0.95, 0.24]} position={[0, 0.62, 0]} /><Ball c="#d9822b" s={[0.78, 0.7, 0.24]} position={[0, 1.2, 0]} /><Box c="#6b3f26" s={[0.17, 1.5, 0.1]} position={[0, 2, 0.05]} /><Box c="#6b3f26" s={[0.32, 0.36, 0.1]} position={[0, 2.8, 0.05]} /></Ink><Tube c="#3a2418" s={[0.34, 0.26, 0.34]} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.95, 0]} /></group></Touch>;
const Radio = () => <Touch w="radio" dot={0.95}><Round c="#e2574c" s={[0.95, 0.56, 0.36]} position={[0, 0.3, 0]} />{[-0.26, 0.26].map((x) => <Tube key={x} c="#fff6dc" s={[0.32, 0.38, 0.32]} rotation={[Math.PI / 2, 0, 0]} position={[x, 0.28, 0]} />)}<Box c="#8d94ad" s={[0.03, 0.55, 0.03]} position={[0.36, 0.8, 0]} rotation={[0, 0, -0.3]} /></Touch>;
const Broom = () => <Touch w="broom" dot={2.9}><group rotation={[0, 0, 0.14]}><Tube c="#c98650" s={[0.09, 2.1, 0.09]} position={[0, 1.6, 0]} /><Cone c="#ffd35c" s={[0.75, 0.8, 0.4]} position={[0, 0.4, 0]} /></group></Touch>;
/** Cửa sổ nhìn ra bầu trời thật của thị trấn. */
const Window = ({ day }: { day: Day }) => <Touch w="window" dot={[0, 1.7, 0.2]}><Round c="#ffffff" s={[3.2, 2.5, 0.2]} /><Box c={day.mid} glow={0.75} s={[2.85, 2.15, 0.22]} /><Ball c={day.night ? "#f4f1ff" : "#ffd35c"} glow={1} s={[0.55, 0.55, 0.05]} position={[-0.8 + ((day.hour % 12) / 12) * 1.6, 0.5, 0.12]} />{day.weather !== "SUNNY" && [[-0.5, 0.3], [0.5, 0.5]].map(([x, y]) => <Ball key={x} c={day.weather === "RAINY" ? "#8d9ab5" : "#ffffff"} s={[0.95, 0.4, 0.05]} position={[x!, y!, 0.13]} />)}{day.weather === "RAINY" && [-0.9, -0.4, 0.1, 0.6].map((x, i) => <Box key={x} c="#dff3ff" glow={0.4} s={[0.035, 0.34, 0.03]} position={[x, -0.2 - (i % 2) * 0.3, 0.13]} />)}<Box c="#ffffff" s={[0.1, 2.15, 0.26]} /><Box c="#ffffff" s={[2.85, 0.1, 0.26]} /></Touch>;
const Mirror = () => <Touch w="mirror" dot={[0, 1.2, 0.1]}><Ink><Ball c="#ffc93a" s={[1.35, 1.9, 0.14]} /></Ink><Ball c="#e6f6ff" s={[1.1, 1.62, 0.2]} /><Box c="#ffffff" glow={0.4} s={[0.1, 0.9, 0.02]} position={[-0.15, 0.1, 0.1]} rotation={[0, 0, -0.5]} /></Touch>;
const Painting = () => <Touch w="picture" dot={[0, 1, 0.1]}><Round c="#a8693c" s={[2, 1.5, 0.14]} /><Box c="#a9dcf5" s={[1.75, 1.25, 0.16]} /><Ball c="#5fca70" s={[1.7, 0.8, 0.05]} position={[0, -0.36, 0.07]} /><Ball c="#ffd35c" s={[0.36, 0.36, 0.05]} position={[0.5, 0.32, 0.08]} /><Cone c="#3fae62" s={[0.4, 0.7, 0.05]} position={[-0.4, 0, 0.1]} /></Touch>;

export interface HouseProps { items: WornItem[]; decor: string[]; word: string | null; onWord: (w: string) => void; talking: boolean; onMeet: () => void; speaking: Speaking; pose: Pose }
function House({ items, decor, word, onWord, talking, onMeet, speaking, pose, day }: HouseProps & { day: Day }) {
  const api = useMemo<TouchApi>(() => ({ hit: () => {}, at: new Map() }), []); api.hit = onWord;
  const [spot, setSpot] = useState<Stop | null>(null), mom = hostOf("HOME")!;
  useEffect(() => { const o = word ? api.at.get(word) : null; setSpot(o ? stopAt(o) : null); }, [word, api]);
  const has = <T,>(m: Record<string, T>): T | undefined => { const k = decor.find((d) => m[d] !== undefined); return k ? m[k] : undefined; };
  const W = has(WALLS) ?? PLAIN;
  // ngủ thì lên giường: đứng sát giường cho hợp dáng nằm
  const seat = pose && word && spot ? SEATS[`${pose}:${word}`] : undefined, base = talking ? TALK : spot ?? WIDE, stop = seat ? { ...base, at: seat.at, lift: seat.lift } : base;
  return (
    <group dispose={null}>
      <Box c="#c99a6b" s={[20, 0.4, 15]} position={[0, -0.2, 0]} /><Box c="#7a5a86" s={[20.6, 1.2, 15.6]} position={[0, -1, 0]} /><Cone c="#6a4d76" s={[19, 8, 15]} rotation={[Math.PI, 0, 0]} position={[0, -5.4, 0]} />
      {Array.from({ length: 9 }, (_, i) => <Box key={i} c="#8a5a34" opacity={0.16} s={[0.05, 0.02, 15]} position={[-8 + i * 2, 0.012, 0]} />)}
      <Box c={W.wall} s={[20, 7, 0.4]} position={[0, 3.5, -7.3]} />{[-1, 1].map((d) => <Box key={d} c={W.wall} s={[0.4, 7, 9]} position={[d * 9.8, 3.5, -2.8]} />)}
      <Box c={W.trim} s={[20, 0.5, 0.5]} position={[0, 0.25, -7.2]} /><Box c={W.trim} s={[20.2, 0.3, 0.6]} position={[0, 7.05, -7.3]} />{[-1, 1].map((d) => <group key={d}><Box c={W.trim} s={[0.5, 0.5, 9]} position={[d * 9.7, 0.25, -2.8]} /><Box c={W.trim} s={[0.6, 0.3, 9]} position={[d * 9.8, 7.05, -2.8]} /></group>)}{W.extra}
      <TouchCtx.Provider value={api}>
        <Touch w="carpet">{has(RUGS) ?? <><Disc c="#e98a5a" s={6.6} position={[0, 0.02, 1.4]} /><Disc c="#ffd9a8" s={5.2} position={[0, 0.03, 1.4]} /></>}</Touch>
        <At p={[-7.3, 0, -4.2]} r={0.25} shade={2.2}><Bed c={has(BEDS) ?? "#7fa0f0"} /></At>
        <group position={[0, 4.4, -7.05]}><Window day={day} /></group>
        <group position={[-3.6, 4.7, -7.05]}><Mirror /></group><group position={[-7.6, 5.3, -7.05]}><Painting /></group><group position={[8.4, 5.5, -7.05]} scale={0.95}><WallClock /></group>
        <At p={[-3, 0, -5.6]} shade={1.7}><Desk><Touch w="book" dot={[-0.6, 0.65, 0.1]}>{["#e2574c", "#3d8fd6"].map((c, i) => <Round key={c} c={c} s={[0.85, 0.15, 0.62]} r={0.03} ink={0.03} position={[-0.6, 0.02 + i * 0.16, 0.1]} rotation={[0, i * 0.3, 0]} />)}</Touch><group position={[0.95, -0.07, -0.1]}><Lamp /></group></Desk><group position={[0, 0, 1.2]} rotation={[0, Math.PI, 0]}><Chair c="#ff8f5a" /></group></At>
        <At p={[4, 0, -6]} shade={0}><Kitchen /></At><At p={[7.6, 0, -5.8]} shade={1.2}><Fridge /></At>
        <At p={[7.4, 0, -0.6]} r={-Math.PI / 2 + 0.1} shade={2}><Bath /></At>
        <At p={[-7.6, 0, 1]} r={Math.PI / 2 - 0.25} shade={2}><Sofa c="#8a6be0" /></At>
        <At p={[-3.9, 0, 0.3]} r={-Math.PI / 2 + 0.7} s={0.9} shade={1.4}><Tv /></At>
        <At p={[-7.9, 0, 4.6]} shade={0.7}><Guitar /></At><At p={[-6.2, 0, 5.2]} shade={0.7}><Round c="#ffffff" s={[1.2, 0.8, 0.8]} position={[0, 0.4, 0]} /><group position={[0, 0.8, 0]}><Radio /></group></At>
        <At p={[3.4, 0, 0]} shade={1.6}><Touch w="table"><Tube c="#ffffff" s={[2.5, 0.14, 2.5]} position={[0, 1.15, 0]} /><Tube c="#ff8b7a" s={[2.2, 0.16, 2.2]} position={[0, 1.15, 0]} /><Tube c="#8a5a34" s={[0.24, 1.1, 0.24]} position={[0, 0.55, 0]} /></Touch><group position={[0.4, 1.23, 0.3]}><Cup c="#42a8ee" /></group></At>
        <At p={[8.6, 0, 3.4]} shade={0.5}><Broom /></At><At p={[7, 0, 4.9]} shade={0.9}><group position={[0, 0.45, 0]}><Carton /></group></At>
        <At p={[1.8, 0, -6.2]} s={0.8} shade={0.8}>{has(PLANTS) ?? <Plant />}</At>
        {has(LAMPS) && <At p={[-9, 0, -1.6]} shade={0.7}><Touch w="lamp">{has(LAMPS)}</Touch></At>}
        {decor.includes("ROOM_TROPHY") && <At p={[5.2, 0, 5.6]} shade={0.9}><Round c="#6b48c0" s={[1.2, 1, 1.2]} position={[0, 0.5, 0]} /><group position={[0, 1, 0]} scale={0.9}><Trophy /></group></At>}
        <Host npc={mom} at={HOST_AT} ry={-0.3} talking={talking} speaking={speaking} onMeet={onMeet} />
      </TouchCtx.Provider>
      <Walker stop={stop} items={items} pose={pose} face={talking ? HOST_AT : seat ? seat.face : spot ? [spot.look[0], spot.look[2]] : null} speaking={speaking} />
    </group>
  );
}

/** Nhà của Lucy: chỗ ngủ, tắm, nấu ăn, học bài, nghe nhạc. Cửa sổ và ánh sáng theo giờ và thời tiết của thị trấn; đồ trang trí mua bằng Xu hiện ngay. */
export default function HouseRoom(p: HouseProps) {
  const day = useDay();
  return (
    <div className="stage3d" aria-hidden style={{ touchAction: "pan-y" }}>
      <Canvas flat dpr={startDpr()} camera={{ fov: 46, near: 0.3, far: 140, position: [0, 7, 17] }} gl={{ antialias: true }}>
        <DaySky day={day} touch={false} indoor /><WeatherFx weather={day.weather === "RAINY" ? "SUNNY" : day.weather} />
        <House {...p} day={day} /><Clouds r={34} y={8} />
        <PerfGuard /><ContextGuard onLost={markView3DFailed} />
      </Canvas>
    </div>
  );
}
