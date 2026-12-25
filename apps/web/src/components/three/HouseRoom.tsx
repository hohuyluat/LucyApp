"use client";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FeelingId } from "@lucy/game-engine";
import type { WornItem } from "@/components/ui/Mascot";
import { actNow, attachScene, type HouseState } from "@/lib/home-store";
import { markView3DFailed } from "@/lib/view3d";
import { Glow, Round } from "./kit";
import { Actor, Emotes, useEating } from "./HouseActor";
import { AT, STOOL, STOOL_H } from "./house-plan";
import { Basin, Bath, Bed, Bowed, Bulbs, Broom, Clock, DeskSet, Dining, Door, Fridge, Guitar, Kitchen, Mirror, Painting, Radio, Shell, Sofa, Step, Tiles, ToyBox, Towels, Tv, Window } from "./HouseSet";
import { mat } from "./look";
import { Ball, Box, Cone, Disc, GEO, Tube, View } from "./parts";
import { Trophy } from "./RoomProps";
import { Host, hostOf, type Speaking } from "./RoomStage";
import { Touch, TouchCtx, type TouchApi } from "./Touch";
import { DaySky, useDay, type Day } from "./Weather";

/** Đồ trang trí mua bằng Xu, theo sku trong server/catalog.ts. */
const BEDS: Record<string, string> = { BED_CLOUD: "#a9cfe6", BED_ROYAL: "#7a2f5b" };
const RUGS: Record<string, ReactNode> = {
  RUG_STAR: <><Disc c="#e8bf5a" m="fabric" s={6.6} position={[0, 0.02, 1.4]} />{[0, 1, 2, 3, 4].map((i) => <Cone key={i} c="#d98a35" m="fabric" s={[1.5, 0.05, 1.5]} position={[Math.sin(i * 1.257) * 1.5, 0.04, 1.4 + Math.cos(i * 1.257) * 1.5]} />)}</>,
  RUG_RAINBOW: <>{["#d9596a", "#e2953c", "#e6c65a", "#6fae72", "#4f97c4", "#8a6bc0"].map((c, i) => <Disc key={c} c={c} m="fabric" s={7.2 - i * 1.05} position={[0, 0.02 + i * 0.006, 1.4]} />)}</>,
};
const leaf = (i: number, n: number, r: number, y: number, c: string) => <Ball key={i} c={c} m="paint" s={[0.4, 1.35, 0.08]} position={[Math.sin((i / n) * 6.283) * r, y, Math.cos((i / n) * 6.283) * r]} rotation={[Math.cos((i / n) * 6.283) * 0.55, 0, -Math.sin((i / n) * 6.283) * 0.55]} />;
const PLANTS: Record<string, ReactNode> = {
  PLANT_CACTUS: <><Tube c="#b5653f" m="matte" s={[0.9, 0.7, 0.9]} position={[0, 0.35, 0]} /><Ball c="#5a8f5c" m="leaf" s={[0.8, 2.1, 0.8]} position={[0, 1.5, 0]} />{[-1, 1].map((d) => <group key={d}><Ball c="#5a8f5c" m="leaf" s={[0.7, 0.36, 0.36]} position={[d * 0.55, 1.3 + d * 0.2, 0]} /><Ball c="#5a8f5c" m="leaf" s={[0.36, 0.8, 0.36]} position={[d * 0.85, 1.6 + d * 0.2, 0]} /></group>)}<Ball c="#e889a4" m="matte" s={0.32} position={[0, 2.6, 0]} /></>,
  PLANT_SAKURA: <><Tube c="#6a5570" m="gloss" s={[1.1, 0.5, 1.1]} position={[0, 0.25, 0]} /><Tube c="#6b4a2e" m="bark" s={[0.26, 1.9, 0.26]} position={[0, 1.3, 0]} rotation={[0, 0, 0.12]} />{[[0, 2.8, 0, 1.6], [-0.7, 2.3, 0.2, 1.05], [0.7, 2.4, -0.1, 1.15], [0.1, 2.3, 0.6, 0.95]].map(([x, y, z, s]) => <Ball key={`${x}`} c="#efb3c6" m="leaf" s={s!} position={[x!, y!, z!]} />)}</>,
};
const LAMPS: Record<string, ReactNode> = {
  LAMP_MOON: <><Tube c="#5a6080" s={[0.7, 0.1, 0.7]} position={[0, 0.05, 0]} /><Tube c="#5a6080" s={[0.08, 2, 0.08]} position={[0, 1, 0]} /><Ball c="#fff3c4" glow={1} s={1.1} position={[0, 2.5, 0]} /><Glow c="#ffe9a8" s={3.4} opacity={0.45} position={[0, 2.5, 0]} /></>,
  LAMP_LAVA: <><Cone c="#4a4d70" s={[1, 1, 1]} position={[0, 0.5, 0]} /><Tube c="#e2618f" glow={0.5} opacity={0.6} s={[0.7, 1.7, 0.7]} position={[0, 1.6, 0]} />{[[0, 1.2, 0.36], [0.1, 1.7, 0.28], [-0.08, 2.1, 0.22]].map(([x, y, s]) => <Ball key={y} c="#ffd35c" glow={1} s={s!} position={[x!, y!, 0]} />)}<Tube c="#4a4d70" s={[0.6, 0.3, 0.6]} position={[0, 2.55, 0]} /></>,
};
const WALLS: Record<string, { wall: string; trim: string; extra?: ReactNode }> = {
  WALL_SKY: { wall: "#a6e0ff", trim: "#f3ede2", extra: <>{[[-6, 6.2, 0.8], [-1.6, 5.9, 0.7], [6.9, 5.9, 0.7]].map(([x, y, s]) => <group key={x} position={[x!, y!, -7.05]} scale={s}><Ball c="#ffffff" m="matte" s={[1.5, 0.7, 0.08]} /><Ball c="#ffffff" m="matte" s={[0.9, 0.8, 0.09]} position={[0.3, 0.3, 0]} /></group>)}</> },
  WALL_GALAXY: { wall: "#5a4fb8", trim: "#b8a4ff", extra: <>{Array.from({ length: 26 }, (_, i) => <Ball key={i} c={i % 3 ? "#ffffff" : "#ffd35c"} glow={1} s={0.06 + (i % 4) * 0.03} position={[-9 + ((i * 7.3) % 18), 4.6 + ((i * 3.1) % 2.2), -7.06]} />)}</> },
};
const PLAIN = { wall: "#ffe0d6", trim: "#ffffff", extra: <>{Array.from({ length: 17 }, (_, i) => <Cone key={i} c={["#ff7f9f", "#ffd23c", "#5cc8f2", "#7ddc7a", "#b79bff"][i % 5]!} m="fabric" s={[0.62, 0.62, 0.04]} position={[-8.6 + i * 1.075, 6.28 - Math.sin((((i % 8.5) + 0.25) / 8.5) * Math.PI) * 0.55, -7.02]} rotation={[Math.PI, 0, 0]} />)}</> };

/** Lá bay ngoài sân khi có gió. */
function YardLeaves() {
  const ref = useRef<THREE.InstancedMesh>(null), o = useMemo(() => new THREE.Object3D(), []), n = 26;
  useFrame(({ clock }) => { const m = ref.current; if (!m) return; for (let i = 0; i < n; i++) { const t = clock.elapsedTime * (0.8 + (i % 4) * 0.16) + i * 2.3; o.position.set(-11 + ((t * 3.4) % 24), 1 + ((i * 1.37) % 4.6) + Math.sin(t * 1.7) * 0.5, -8.7 - ((i * 1.9) % 4)); o.rotation.set(t * 2, t * 1.4, t); o.scale.set(0.16, 0.02, 0.1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
  return <instancedMesh ref={ref} args={[GEO.BALL, mat("#ffb347", 0, 1, "matte"), n]} frustumCulled={false} raycast={() => null} />;
}
/** Mưa ngoài sân, nhìn thấy qua cửa sổ. */
function YardRain() {
  const ref = useRef<THREE.InstancedMesh>(null), o = useMemo(() => new THREE.Object3D(), []), n = 160;
  useFrame(({ clock }) => { const m = ref.current; if (!m) return; for (let i = 0; i < n; i++) { o.position.set(-9 + ((i * 7.31) % 20), 9 - ((clock.elapsedTime * (13 + (i % 5)) + i * 3.7) % 10), -8.4 - ((i * 1.9) % 5)); o.rotation.z = 0.05; o.scale.set(0.02, 0.6, 0.02); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
  return <instancedMesh ref={ref} args={[GEO.BOX, mat("#dcebf7", 0.3, 0.5), n]} frustumCulled={false} raycast={() => null} />;
}

export interface HouseProps {
  house: HouseState; items: WornItem[]; decor: string[]; feel: FeelingId; sound: boolean;
  onWord: (w: string) => void; talking: boolean; onMeet: () => void; speaking: Speaking; onOut: () => void;
  /** hiện chấm sáng ở vật chạm được */ hints: boolean;
}
function House({ house, items, decor, feel, sound, onWord, talking, onMeet, speaking, onOut, hints, day, bubble }: HouseProps & { day: Day; bubble: React.RefObject<HTMLDivElement | null> }) {
  const api = useMemo<TouchApi>(() => ({ hit: () => {}, at: new Map() }), []); api.hit = onWord; api.quiet = !hints;
  const mom = hostOf("HOME")!, has = <T,>(m: Record<string, T>): T | undefined => { const k = decor.find((d) => m[d] !== undefined); return k ? m[k] : undefined; };
  const W = has(WALLS) ?? PLAIN, s = house.shown, p = house.play, act = actNow(house), doing = !!p && house.on && !house.over, busy = doing || (house.over && !!house.stay), eat = useEating(house), out = s.hand?.w;
  // chín tới đâu: nửa sau của lúc nấu thì đổi màu
  const cook = doing && act === "cook" ? p.food.map((w) => ({ w, done: false })) : [], wash = doing && act === "wash";
  return (
    <group dispose={null}>
      <Shell wall={W.wall} trim={W.trim} extra={W.extra} night={day.night} mid={day.mid} />
      <TouchCtx.Provider value={api}>
        <Touch w="carpet">{has(RUGS) ?? <><Disc c="#ff9fb8" m="fabric" s={6.6} position={[0, 0.02, 1.4]} /><Disc c="#fff3d6" m="fabric" s={5.9} position={[0, 0.028, 1.4]} /><Disc c="#8fdcff" m="fabric" s={3.4} position={[0, 0.034, 1.4]} /><Disc c="#ffe08a" m="fabric" s={2.9} position={[0, 0.04, 1.4]} /></>}</Touch>
        <Bowed p={AT.bed} r={0.25} shade={2.1}><Bed c={has(BEDS) ?? "#7fb8ff"} asleep={s.asleep} /></Bowed>
        <group position={[AT.mirror[0], 0, AT.mirror[1]]}><Mirror live={!!p && p.cmd.x === "mirror" && !house.over} /></group>
        <Bowed p={AT.desk} shade={1.7}><DeskSet lamp={s.lamp} noBook={out === "book" || act === "read"} /></Bowed>
        <group position={[AT.door[0], 0, -7.1]}><Door open={s.door} /></group><group position={[AT.window[0], 3.025, -7.3]}><Window open={s.window} /></group>
        <group position={[-7.6, 5.3, -7.03]}><Painting /></group><group position={[8.4, 5.4, -7.03]}><Clock hour={day.hour} /></group>
        <Bowed p={AT.island} shade={0}><Kitchen cook={cook} tap={wash && p.did.go === "sink"} /></Bowed><Step />
        <Bowed p={AT.fridge} r={-1.13} shade={1.3}><Fridge open={s.refrigerator} /></Bowed>
        <Round c="#ffc46b" m="paint" s={[STOOL[2] - STOOL[0], STOOL_H, STOOL[3] - STOOL[1]]} r={0.06} position={[(STOOL[0] + STOOL[2]) / 2, STOOL_H / 2, (STOOL[1] + STOOL[3]) / 2]} />{house.home.seat === "carpet" && (house.home.posture === "SIT" ? <Round c="#ffd84f" m="fabric" s={[0.86, 0.26, 0.8]} r={0.12} position={[0, 0.16, 1.42]} /> : house.home.posture === "LIE" ? <Round c="#ffd84f" m="fabric" s={[0.56, 0.18, 0.7]} r={0.09} position={[-0.52, 0.12, 1.31]} rotation={[0, -0.35, 0]} /> : null)}<Tiles /><Bowed p={AT.bath} shade={1.9}><Bath on={busy && act === "bath"} /></Bowed><Bowed p={AT.basin} r={-Math.PI / 2} shade={0.8}><Basin tap={wash && p.did.go === "soap"} brushing={doing && act === "brush"} /></Bowed><group position={[9.5, 0, 0.55]} rotation={[0, -Math.PI / 2, 0]}><Towels /></group>
        <Bowed p={AT.table} shade={1.6}><Dining items={s.table} eating={eat && p?.from === "table" ? eat.left.filter((e) => !(e.w === eat.w && eat.act === "drink")) : []} /></Bowed>
        <Bowed p={AT.sofa} r={Math.PI / 2 - 0.25} shade={2.1}><Sofa c="#a98bf5" lie={house.home.seat === "sofa" && house.home.posture === "LIE"} /></Bowed><Bowed p={AT.tv} r={-Math.PI / 2 + 0.7} shade={1.5}><group scale={0.92}><Tv on={s.tv} /></group></Bowed>
        <Bowed p={AT.radio} r={0.12} shade={0.9}><Radio on={s.radio && s.volume > 0} /><Emotes kind={s.radio && s.volume > 0 ? "music" : null} position={[0, 1.7, 0.2]} /></Bowed>
        <Bowed p={AT.guitar} r={0.55} shade={0.7}><Touch w="guitar" dot={3}>{!(doing && act === "guitar") && <Guitar />}</Touch></Bowed><Bowed p={AT.plant} shade={0.8}><Touch w="plant" dot={2.5}><group scale={0.86}>{has(PLANTS) ?? <><Tube c="#ff9f7a" m="enamel" s={[0.9, 0.72, 0.9]} position={[0, 0.36, 0]} /><Tube c="#4a3326" m="matte" s={[0.8, 0.04, 0.8]} position={[0, 0.71, 0]} />{Array.from({ length: 7 }, (_, i) => leaf(i, 7, 0.34, 1.25, i % 2 ? "#4f8a4a" : "#6ba257"))}{Array.from({ length: 5 }, (_, i) => leaf(i, 5, 0.15, 1.6, i % 2 ? "#5b9750" : "#7ab062"))}</>}</group></Touch></Bowed>
        <Bowed p={AT.broom} r={-Math.PI / 2} shade={0.4}><Touch w="broom" dot={2.9}>{!(out === "broom" || (doing && act === "sweep")) && <Broom />}</Touch></Bowed><Bowed p={AT.box} r={-0.2} shade={0.9}><ToyBox open={s.box} /></Bowed>
        {has(LAMPS) && <Bowed p={[-9, -1.6]} shade={0.7}><Touch w="lamp">{has(LAMPS)}</Touch></Bowed>}
        {decor.includes("ROOM_TROPHY") && <Bowed p={[7, -6.5]} shade={0.9}><Round c="#ffd08a" s={[1.1, 1, 1]} position={[0, 0.5, 0]} /><group position={[0, 1, 0]} scale={0.8}><Trophy /></group></Bowed>}
        <Host npc={mom} at={[...AT.mom]} ry={-1.05} talking={talking} speaking={speaking} onMeet={onMeet} />
      </TouchCtx.Provider>
      <Bulbs list={[{ on: s.refrigerator, c: "#eaf6ff", power: 7, at: [8.25, 2.1, -4.95], reach: 5 }, { on: s.lamp, c: "#ffd08a", power: 16, at: [-2.05, 2.1, -4.35], reach: 11 }, { on: s.tv, c: "#9fc8ff", power: 9, at: [-4.75, 1.7, 1], reach: 8, flicker: true }, { on: cook.length > 0, c: "#ffb066", power: 3, at: [4.3, 1.95, -4.8], reach: 5, flicker: true }]} />
      <Actor house={house} items={items} feel={feel} talking={talking} speaking={speaking} sound={sound} bubble={bubble} onOut={onOut} />
      {day.weather === "RAINY" && <YardRain />}{day.weather === "WINDY" && <YardLeaves />}
    </group>
  );
}

/** Nhà của Lucy. Mọi việc diễn thật: đi vòng qua đồ đạc, trèo lên ghế, mở tủ lấy đồ ăn, xem phim trên ti vi. Cửa sổ và ánh sáng theo giờ và thời tiết của thị trấn. */
export default function HouseRoom(p: HouseProps & { /** Lucy đang nói gì (hiện trên đầu) */ line: string | null }) {
  const day = useDay(), bubble = useRef<HTMLDivElement>(null);
  useEffect(() => attachScene(), []);
  return (
    <div className="stage3d" aria-hidden style={{ touchAction: "pan-y" }}>
      <View camera={{ fov: 46, near: 0.3, far: 140, position: [0, 6.2, 17] }} onLost={markView3DFailed}>
        <DaySky day={day} touch={false} indoor dim={p.house.shown.lamp ? 0.98 : p.house.shown.tv || p.house.shown.refrigerator ? 0.68 : 0.78} area={13} />
        <House {...p} day={day} bubble={bubble} />
      </View>
      <div ref={bubble} className="say3d" lang="en" data-on={!!p.line}>{p.line}</div>
    </div>
  );
}
