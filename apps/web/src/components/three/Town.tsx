"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerspectiveCamera, Vector3, type Group } from "three";
import { t } from "@/i18n";
import type { WornItem } from "@/components/ui/Mascot";
import type { ZoneInfo } from "@/components/ZoneMap";
import { ICON } from "@/components/zone-icons";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { playSfx } from "@/lib/sfx";
import { markView3DFailed, setViewPref } from "@/lib/view3d";
import { LIFE_ACTS, npcById, NPCS, type LifeAct, type StreetAct } from "@lucy/game-engine";
import { ApiError } from "@/lib/api";
import type { LifeWord } from "@/lib/life";
import { useLife } from "@/lib/use-life";
import { ClockChip, MOOD_ART } from "@/components/life/Bits";
import { Talk } from "@/components/life/Talk";
import { TownLife } from "@/components/life/TownLife";
import { WordPop } from "@/components/life/WordPop";
import { Building, DoorCtx, Sign, type PlotState } from "./Buildings";
import { Folk, HandUmbrella, Umbrella, type Bodies } from "./Folk";
import { Touch, TouchCtx, type TouchApi } from "./Touch";
import { DaySky, useDay, WeatherFx, type Day } from "./Weather";
import { Motes } from "./Env";
import { Glow } from "./kit";
import { autoSpeed, BENCHES, byUnlock, clampToPlaza, clear, FIRE, followCam, insideOf, LAMPS, placePlots, plots, relMove, SHROOMS, stepToward, TALL, TOWN_AT, walkBy, type Plot, type Vec2 } from "./layout";
import { Boulders, Bushes, Clouds, Flame, Flowers, Jets, Land, landY, Mountains, Pool, ring, Trees, Tufts, type Lake, type TreeAt } from "./Nature";
import { Ball, Blob, Box, Disc, GEO, Tube, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion, type Pose } from "./Person";
import { gable, gore, Solid, turned, type Part, type V3 } from "./Solid";
import { Basin, BasinWater, Bench, Mushroom, StreetLamp } from "./Street";
import { carrying, StreetSet } from "./StreetSet";
import { onStage, pick, STAGES, towardCamera } from "./street-plan";
import { Pet } from "./Wear";

interface Spot { id: string; name: string; plot: Plot; state: PlotState; lit: number; zone?: ZoneInfo; href?: string }
const stateOf = (z: ZoneInfo): PlotState => (z.lesson_count === 0 ? "soon" : z.unlocked ? "open" : "locked");
const START: Vec2 = { x: 0.8, z: 7.5 };
const NEAR = 4;
const SPEED = 8.5, JUMP = 9, GRAVITY = 23;
/** Độ cao mặt nấm. */
const CAP = 1.05;
/** Nhớ chỗ đứng và góc nhìn để học xong quay lại vẫn ở trước tòa nhà vừa vào. */
let last: { pos: Vec2; yaw: number; /** tòa nhà vừa vào: lúc quay lại Lucy bước từ trong đó ra */ from: string | null } = { pos: START, yaw: 0, from: null };
/** Để yên chừng này giây thì Lucy tự tìm việc làm. */
const IDLE_AFTER = 13;
const IDLE_ACTS: { act: string; pose: Pose }[] = [{ act: "SIT", pose: "sit" }, { act: "DANCE", pose: "dance" }, { act: "SING", pose: "sing" }];

/** Điều khiển trong cảnh; ghi thẳng vào ref để không render lại React mỗi khung hình. */
interface Ctl { pos: Vec2; y: number; vy: number; face: number; target: Vec2 | null; speed: number; keys: Set<string>; stick: Vec2; onArrive: (() => void) | null; yaw: number; pitch: number; dist: number; drag: { id: number; x: number; y: number } | null; /** đang bước qua cửa */ through: { to: Vec2; then: (() => void) | null } | null; idle: number; pose: Pose; /** đang diễn tình huống: máy quay lại gần, nhìn thấp hơn */ staged: boolean; /** nhìn về phía này khi đứng yên */ gaze: (() => Vec2 | null) | null }

const KEYS: Record<string, [number, number]> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function Player({ ctl, equipped, spots, sfx, rain, speaking, carry, staged, onNear, onIdle, onDo }: { /** món đang cầm trong tình huống */ carry: ReactNode; staged: boolean; ctl: RefObject<Ctl>; equipped: WornItem[]; spots: Spot[]; sfx: boolean; rain: boolean; speaking: RefObject<boolean>; onNear: (id: string | null) => void; onIdle: () => void; /** vừa bắt đầu một động tác: đi, nhảy, mở cửa */ onDo: (word: string) => void }) {
  const act = useRef<string | null>(null), closer = useRef(1);
  const hero = useRef<Group>(null), pet = useRef<Group>(null), mark = useRef<Group>(null), shade = useRef<Group>(null);
  const motion = useRef<Motion>({ run: 0, air: false, mood: "idle" });
  const near = useRef<string | null>(null);
  const look = useRef(new Vector3(ctl.current.pos.x, 1.6, ctl.current.pos.z));
  const petPos = useRef<Vec2>({ x: ctl.current.pos.x + 1, z: ctl.current.pos.z + 0.6 });
  const { camera, size } = useThree();
  const first = useRef(true);
  const portrait = size.width / size.height < 1;
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = portrait ? 62 : 50;
    // HUD dưới che bớt cảnh: đẩy khung hình lên để Lucy đứng giữa phần còn nhìn thấy
    camera.setViewOffset(size.width, size.height, staged && !portrait ? size.width * 0.13 : 0, size.height * (portrait ? (staged ? 0.27 : 0.23) : 0.14), size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size, portrait, staged]);
  useFrame((st, raw) => {
    const c = ctl.current, dt = Math.min(raw, 0.1);
    let kx = c.stick.x, kz = c.stick.z;
    for (const k of c.keys) { const d = KEYS[k]; if (d) { kx += d[0]; kz += d[1]; } }
    const before = c.pos, n = Math.hypot(kx, kz);
    if (n > 0.12 || c.target || c.y > 0 || c.through) { c.idle = 0; if (n > 0.12) c.pose = null; } else if ((c.idle += dt) > IDLE_AFTER) { c.idle = 0; onIdle(); }
    if (c.through) {
      const q = c.through, dx = q.to.x - c.pos.x, dz = q.to.z - c.pos.z, d = Math.hypot(dx, dz), step = Math.min(d, 6 * dt);
      if (d > 0.02) c.pos = { x: c.pos.x + (dx / d) * step, z: c.pos.z + (dz / d) * step }; else { c.through = null; q.then?.(); }
    } else if (n > 0.12) {
      c.target = null; c.onArrive = null;
      const v = SPEED * Math.min(1, n), m = relMove(kx / n, kz / n, c.yaw);
      c.pos = walkBy(c.pos, m, v * dt, c.y > 0.9 ? TALL : undefined);
    } else if (c.target) {
      c.pos = stepToward(c.pos, c.target, c.speed * dt);
      if (Math.hypot(c.target.x - c.pos.x, c.target.z - c.pos.z) < 0.05) { const cb = c.onArrive; c.target = null; c.onArrive = null; cb?.(); }
    }
    const mx = c.pos.x - before.x, mz = c.pos.z - before.z, moved = Math.hypot(mx, mz) > 1e-4;
    const doing = c.through ? "open" : c.y > 0 ? "jump" : moved ? "walk" : null;
    if (doing !== act.current) { act.current = doing; if (doing) onDo(doing); }
    if (moved) c.face = Math.atan2(mx, mz);
    else { const g = c.gaze?.(); if (g) { c.face = Math.atan2(g.x - c.pos.x, g.z - c.pos.z); if (c.staged) c.face = towardCamera(c.face); } }
    motion.current.pose = c.pose; motion.current.talk = speaking.current;
    // đi tự động: camera từ từ vòng ra sau lưng để nhìn thấy nơi đang tới
    // đang nói chuyện: camera vòng sang bên để thấy cả hai, người đối diện ở bên trái (bảng hội thoại ở bên phải)
    const facing = !moved && !c.target && !!c.gaze?.();
    if (c.staged) { if (!c.drag) c.yaw += wrap(-c.yaw) * Math.min(1, dt * 2.4); }
    else if (facing && !c.drag) c.yaw += wrap(c.face + Math.PI - 1.1 - c.yaw) * Math.min(1, dt * 2.4);
    closer.current += ((c.staged ? (portrait ? 0.7 : 0.56) : facing ? 0.78 : 1) - closer.current) * Math.min(1, dt * 2.4);
    if (moved && c.target && !c.drag && !c.staged) c.yaw += wrap(c.face + Math.PI - c.yaw) * Math.min(1, dt * 2.4);
    if (c.y > 0 || c.vy > 0) {
      c.vy -= GRAVITY * dt; c.y += c.vy * dt;
      const onShroom = c.vy < 0 && c.y <= CAP && SHROOMS.some((m) => Math.hypot(m.x - c.pos.x, m.z - c.pos.z) < 1.3);
      if (onShroom) { c.y = CAP; c.vy = 13; playSfx("star", sfx); }
      else if (c.y <= 0) { c.y = 0; c.vy = 0; if (!c.target) c.pos = clear(c.pos); }
    }
    const air = c.y > 0.05;
    motion.current.air = air;
    motion.current.run += ((moved && !air ? 1 : 0) - motion.current.run) * Math.min(1, dt * 12);
    if (!c.through) last = { ...last, pos: c.pos, yaw: c.yaw };
    if (hero.current) {
      hero.current.visible = Math.hypot(c.pos.x, c.pos.z) < 19.6;
      hero.current.position.set(c.pos.x, c.y, c.pos.z);
      hero.current.rotation.y += wrap(c.face - hero.current.rotation.y) * Math.min(1, dt * 12);
    }
    if (shade.current) { shade.current.position.set(c.pos.x, 0, c.pos.z); shade.current.scale.setScalar(Math.max(0.4, 1 - c.y * 0.12)); }
    if (pet.current) {
      const p = petPos.current, dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > 1.3) { const k = Math.min(1, dt * 4) * ((d - 1.3) / d); p.x += dx * k; p.z += dz * k; pet.current.rotation.y = Math.atan2(dx, dz); }
      pet.current.position.set(p.x, 0, p.z);
    }
    if (mark.current) {
      mark.current.visible = !!c.target;
      if (c.target) { mark.current.position.set(c.target.x, 0.06, c.target.z); mark.current.scale.setScalar(1 + Math.sin(st.clock.elapsedTime * 8) * 0.15); }
    }
    const left = c.staged && portrait ? 0.8 : 0;
    const k = first.current ? 1 : 1 - Math.exp(-7 * dt), cam = followCam(c.pos, c.yaw, c.pitch, c.dist * closer.current * (portrait ? 1.15 : 1));
    first.current = false;
    camera.position.set(camera.position.x + (cam.x - left - camera.position.x) * k, camera.position.y + (cam.y + c.y * 0.4 - camera.position.y) * k, camera.position.z + (cam.z - camera.position.z) * k);
    const ahead = c.staged ? 0.8 : 5;
    // nhìn quá Lucy một đoạn để thấy phố và trời phía trước
    look.current.x += (c.pos.x - left - Math.sin(c.yaw) * ahead - look.current.x) * k; look.current.z += (c.pos.z - Math.cos(c.yaw) * ahead - look.current.z) * k; look.current.y += ((c.staged ? 1.25 : 2.7) + c.y * 0.6 - look.current.y) * k;
    camera.lookAt(look.current);
    let best: string | null = null, bd = NEAR;
    for (const s of spots) { const d = Math.hypot(s.plot.door.x - c.pos.x, s.plot.door.z - c.pos.z); if (d < bd) { bd = d; best = s.id; } }
    if (best !== near.current) { near.current = best; onNear(best); }
  });
  return (
    <>
      <group ref={shade}><Blob r={0.55} /></group>
      <group ref={hero} position={[ctl.current.pos.x, 0, ctl.current.pos.z]} rotation={[0, ctl.current.face, 0]}><Person motion={motion} look={hero3d()} items={equipped} hold={carry ? carry : rain ? <HandUmbrella c="#ffd35c" /> : undefined} /></group>
      <group ref={pet}><Pet items={equipped} /></group>
      <group ref={mark} visible={false}><Disc c="#ffd35c" glow={0.6} s={0.9} opacity={0.65} /></group>
    </>
  );
}

/** Đặt nhãn HTML lên đầu tòa nhà: chữ luôn nét ở mọi độ phân giải. Chỉ trang trí, nút thật nằm ở thanh dưới. */
function LabelSync({ spots, els, bodies, hush }: { hush: RefObject<boolean>; spots: Spot[]; els: RefObject<Map<string, HTMLElement>>; bodies: RefObject<Bodies> }) {
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const s of spots) {
      const el = els.current.get(s.id);
      if (!el) continue;
      v.set(s.plot.x * 0.95, 5.2, s.plot.z * 0.95).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${Math.max(110, ((1 - v.y) / 2) * size.height)}px)`;
    }
    for (const [id, b] of bodies.current) {
      const el = els.current.get(id);
      if (!el) continue;
      v.set(b.x, 2.25, b.z); const far = v.distanceTo(camera.position); v.project(camera);
      const on = b.where !== "in" && !(hush.current && onStage(b)) && far < 24 && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
    }
  });
  return null;
}

/** Mở cửa tòa nhà khi có người (Lucy hoặc cư dân) đang bước qua. */
function DoorDriver({ spots, doorOf, bodies, ctl }: { spots: Spot[]; doorOf: (id: string) => { open: number }; bodies: RefObject<Bodies>; ctl: RefObject<Ctl> }) {
  useFrame(() => {
    const c = ctl.current, going = c.through || c.onArrive;
    for (const s of spots) {
      const near = (p: Vec2, r: number) => Math.hypot(p.x - s.plot.door.x, p.z - s.plot.door.z) < r || Math.hypot(p.x - s.plot.x * 0.95, p.z - s.plot.z * 0.95) < r;
      let open = !!going && near(c.pos, 2.2);
      if (!open) for (const b of bodies.current.values()) if ((b.where === "enter" || b.where === "exit") && b.place === s.id) { open = true; break; }
      doorOf(s.id).open = open ? 1 : 0;
    }
  });
  return null;
}

/** Hồ nước sau phố, có hòn đảo nhỏ ở giữa; mặt đất quanh phố phẳng tới `FLAT` rồi thành đồi. */
const LAKE: Lake = { x: -36, z: -34, r: 15 }, FLAT = 30, HILL = 9;
const inLake = (x: number, z: number, k = 1.3) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * k;
const up = (x: number, z: number): V3 => [x, landY(x, z, FLAT, HILL, LAKE), z];
/** Cây cối quanh phố: hàng cây gần có bóng đổ, rừng xa trên đồi, bụi, cỏ, hoa và đá. */
function Wild({ spots }: { spots: Spot[] }) {
  const w = useMemo(() => {
    // chừa lối vào và nền của từng tòa nhà
    const busy = (x: number, z: number, pad = 0) => spots.some((s) => { const dx = x - s.plot.x, dz = z - s.plot.z, c = Math.cos(-s.plot.ry), n = Math.sin(-s.plot.ry), lx = dx * c + dz * n, lz = -dx * n + dz * c; return Math.abs(lx) < (lz > 3.4 ? 1.7 : 3.6) + pad && lz > -3.4 - pad && lz < 9; });
    const near = ring(74, 26.5, 41, 3, (x, z) => inLake(x, z) || busy(x, z, 1)), far = ring(170, 44, 112, 9, (x, z) => inLake(x, z, 1.5));
    return {
      near: near.map(({ x, z, i }): TreeAt => ({ x, z, y: up(x, z)[1], s: 1.05 + ((i * 13) % 10) / 13, ...(i % 4 === 1 ? { k: 0, c: "#ffa9c9" } : i % 9 === 5 ? { k: 1, c: "#ffcf4f" } : i % 11 === 3 ? { k: 2, c: "#c79bff" } : {}) })),
      far: far.map(({ x, z, i }): TreeAt => ({ x, z, y: up(x, z)[1] - 0.1, s: 1.5 + ((i * 7) % 10) / 9, k: i % 5 < 3 ? 3 : i % 3 })),
      bushes: ring(60, 23.5, 30, 5, (x, z) => busy(x, z, 0.4) || inLake(x, z)).map(({ x, z, i }) => ({ p: up(x, z), s: [1 + (i % 4) * 0.3, 0.9 + (i % 3) * 0.3, 1 + (i % 5) * 0.2] as V3 })),
      tufts: ring(950, 14.9, 33, 2, (x, z) => busy(x, z, 0.15) || inLake(x, z)).map(({ x, z, i }) => ({ p: up(x, z), s: [0.8 + (i % 5) * 0.12, 0.6 + ((i * 3) % 7) * 0.13, 0.8] as V3 })),
      flowers: ring(300, 15.1, 31, 7, (x, z) => busy(x, z, 0.3) || inLake(x, z) || Math.sin(x * 0.7) * Math.cos(z * 0.6) < 0.05).map(({ x, z }) => up(x, z)),
      rocks: ring(16, 25, 44, 11, (x, z) => busy(x, z, 1)).map(({ x, z, i }) => ({ p: [x, up(x, z)[1] + 0.05, z] as V3, s: [0.5 + (i % 3) * 0.35, 0.5 + (i % 4) * 0.2, 0.5 + (i % 5) * 0.15] as V3 })),
    };
  }, [spots]);
  return <><Touch w="tree"><Trees at={w.near} /></Touch><Trees at={w.far} cast={false} sway={0} /><Bushes at={w.bushes} /><Tufts at={w.tufts} /><Touch w="flower"><Flowers at={w.flowers} /></Touch><Boulders at={w.rocks} /></>;
}
/** Hồ, thuyền buồm và đảo nhỏ. */
function Lakeside() {
  const boat = useRef<Group>(null);
  useFrame(({ clock }) => { const e = clock.elapsedTime * 0.05; if (boat.current) { boat.current.position.set(LAKE.x + Math.cos(e) * 10.5, -0.78 + Math.sin(e * 20) * 0.04, LAKE.z + Math.sin(e) * 10.5); boat.current.rotation.set(Math.sin(e * 17) * 0.03, -e, Math.sin(e * 23) * 0.05); } });
  const trees = useMemo<TreeAt[]>(() => [{ x: -1.6, z: -0.6, y: 0.5, s: 1.5, k: 2 }, { x: 1.5, z: 0.4, y: 0.45, s: 1.25, k: 1 }, { x: 0.2, z: -2.2, y: 0.3, s: 1.35, k: 3 }, { x: -3.2, z: 1.1, y: 0, s: 0.95, k: 0 }], []);
  return <>
    <Pool s={LAKE.r * 2.5} c="#35b6d6" sky="#d6f4ff" f={0.55} k={0.13} position={[LAKE.x, -0.85, LAKE.z]} />
    <Touch w="island"><group position={[LAKE.x, -1, LAKE.z]}><Solid id="isle" parts={() => [{ g: turned("isle", [[5.8, 0], [4.8, 0.32], [3.7, 0.8], [2, 1.35], [0, 1.5]]), c: "#7ccb70", m: "grass", s: 1 }, { g: turned("sand", [[6.6, -0.2], [5.4, 0.2], [4.4, 0.42]]), c: "#d8c69c", m: "dirt", s: 1 }]} /><group position={[0, 0.8, 0]}><Trees at={trees} /></group></group></Touch>
    <group ref={boat}><Solid id="boat" parts={() => [{ g: "BALL", c: "#f2efe6", m: "enamel", s: [0.8, 0.7, 2.3] }, { c: "#a8693c", s: [0.62, 0.06, 1.7], p: [0, 0.3, 0] }, { g: "TUBE", c: "#a8693c", m: "wood", s: [0.06, 2.8, 0.06], p: [0, 1.6, 0.1] }, { g: gable(1.7, 2.3, 0.03), c: "#fbf8ef", m: "fabric", s: 1, p: [0, 0.55, -0.4], r: [0, Math.PI / 2, 0] }]} /></group>
  </>;
}

/** Lửa trại chuỗi ngày: học càng nhiều ngày liên tiếp lửa càng to; đứt chuỗi thì chỉ còn củi. */
function Campfire({ streak }: { streak: number }) {
  const size = streak > 0 ? Math.min(1.7, 0.7 + streak * 0.06) : 0;
  return (
    <group position={[FIRE.x, 0, FIRE.z]}>
      <Blob r={1.3} />
      <Boulders at={HEARTH} /><Solid id="logs" parts={() => [...[0, 1.05, 2.1].map((r): Part => ({ g: "TUBE", c: "#7b5a42", m: "bark", s: [0.24, 1.5, 0.24], r: [0, r, Math.PI / 2], p: [0, 0.2, 0] })), { g: "TUBE", c: "#3a322c", m: "dirt", s: [1.7, 0.04, 1.7], p: [0, 0.03, 0] }]} />
      {size > 0 && <group position={[0, 0.1, 0]}><Flame s={size} /></group>}
    </group>
  );
}
const HEARTH = Array.from({ length: 10 }, (_, i) => ({ p: [Math.sin(i * 0.628) * 1.12, 0.12, Math.cos(i * 0.628) * 1.12] as V3, s: [0.26 + (i % 3) * 0.05, 0.3, 0.24] as V3 }));

function Balloon() {
  const ref = useRef<Group>(null);
  useFrame((st) => { const a = st.clock.elapsedTime * 0.05; ref.current?.position.set(Math.sin(a) * 34, 16 + Math.sin(a * 9) * 1.2, -Math.cos(a) * 34); });
  return <group ref={ref}><Solid id="balloon" parts={() => [
    ...Array.from({ length: 12 }, (_, i): Part => ({ g: gore(i), c: ["#ff6f8f", "#fff3d6", "#ffc93c", "#5cc8f2"][i % 4]!, m: "fabric", s: 1 })), { g: "TUBE", c: "#c98650", m: "fabric", s: [1.05, 0.75, 1.05], p: [0, -4.5, 0] }, { g: "TUBE", c: "#6b3f26", m: "wood", s: [1.14, 0.1, 1.14], p: [0, -4.12, 0] },
    ...[0, 1, 2, 3].map((i): Part => ({ c: "#4b4038", m: "matte", s: [0.03, 1.75, 0.03], p: [Math.sin(i * 1.571 + 0.78) * 0.56, -3.3, Math.cos(i * 1.571 + 0.78) * 0.56] })),
  ]} /></group>;
}

/** Chim bay vòng trên quảng trường: vỗ vài nhịp rồi lượn. */
function Birds() {
  const refs = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => refs.current.forEach((g, i) => {
    if (!g) return; const T = clock.elapsedTime, e = T * (0.3 + i * 0.04) + i * 2.1, r = 7 + i * 2.2, glide = Math.max(0, Math.sin(T * 0.9 + i * 2)), flap = Math.sin(T * 11 + i) * 0.75 * (1 - glide * 0.9) + 0.12;
    g.position.set(Math.sin(e) * r, 5.6 + i * 0.7 + Math.sin(e * 3) * 0.5, Math.cos(e) * r); g.rotation.set(0, e + Math.PI / 2, -0.22); for (const [k, d] of [[0, 1], [1, -1]] as const) { g.children[k]!.rotation.z = flap * d; g.children[k]!.children[1]!.rotation.z = -flap * 0.7 * d; }
  }));
  return <Touch w="bird">{["#ffffff", "#5cbcf2", "#ffd35c", "#ff9fb8"].map((c, i) => <group key={c} ref={(g) => { refs.current[i] = g; }}>{[1, -1].map((d) => <group key={d} position={[d * 0.07, 0.05, 0]}><Box c={c} m="matte" s={[0.34, 0.025, 0.25]} position={[d * 0.17, 0, 0]} /><group position={[d * 0.33, 0, 0]}><Box c={c} m="matte" s={[0.34, 0.02, 0.17]} position={[d * 0.15, 0, -0.03]} rotation={[0, d * 0.22, 0]} /></group></group>)}<Solid id={`bird${c}`} parts={() => [{ g: turned("bird", [[0, -0.36], [0.05, -0.3], [0.12, -0.1], [0.125, 0.06], [0.075, 0.2], [0.085, 0.27], [0.055, 0.35], [0, 0.38]], 14), c, m: "matte", s: 1, r: [Math.PI / 2, 0, 0] }, { c, m: "matte", s: [0.16, 0.02, 0.26], p: [0, 0.02, -0.42] }, { g: "CONE", c: "#d99a35", m: "matte", s: [0.045, 0.1, 0.045], p: [0, 0, 0.42], r: [Math.PI / 2, 0, 0] }]} /></group>)}</Touch>;
}
/** Vật nhỏ ngoài phố để chạm: chong chóng (gió), bảng đường, nhà nhỏ, bụi cỏ, ô dựng, vũng mưa, sao đêm. */
function Curios({ day }: { day: Day }) {
  const vane = useRef<Group>(null), windy = day.weather === "WINDY";
  useFrame((_, dt) => { if (vane.current) vane.current.rotation.z -= dt * (windy ? 9 : 2); });
  const at = (w: string): [number, number, number] => [TOWN_AT[w]!.x, 0, TOWN_AT[w]!.z];
  return (
    <>
      <group position={at("wind")}><Touch w="wind" dot={3.5}><Blob r={0.4} /><Solid id="mill" parts={() => [{ c: "#8a5a34", s: [0.12, 2.4, 0.12], p: [0, 1.2, 0] }, { g: "TUBE", c: "#8d8a80", m: "blocks", s: [0.7, 0.2, 0.7], p: [0, 0.08, 0] }]} /><group ref={vane} position={[0, 2.4, 0.14]}>{["#ff6f8f", "#ffd84f", "#4fc3f0", "#ff9f45", "#7ddc7a", "#b48cff"].map((c, i) => <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}><Box c={c} m="enamel" s={[0.24, 0.62, 0.02]} position={[0.02, 0.42, 0]} rotation={[0, 0.6, 0]} /></group>)}<Ball c="#d9a63a" m="metal" s={0.16} position={[0, 0, 0.06]} /></group></Touch></group>
      <group position={at("road")} rotation={[0, 0.5, 0]}><Touch w="road" dot={2.9}><Blob r={0.4} /><Tube c="#6b7694" s={[0.09, 2.2, 0.09]} position={[0, 1.1, 0]} /><Sign text="MAIN ROAD" w={1.7} h={0.36} bg="#24694a" position={[0.12, 2.1, 0.09]} night={day.night} /><Sign text="LAKE" w={1.1} h={0.3} bg="#6b4630" position={[-0.1, 1.68, 0.09]} night={day.night} /></Touch></group>
      <group position={at("house")} rotation={[0, 2.5, 0]}><Blob r={1} /><Touch w="house" dot={2.3}><Solid id="playhouse" parts={() => [{ c: "#ffd08a", m: "wood", s: [1.4, 1.1, 1.3], p: [0, 0.55, 0] }, { g: gable(1.4, 0.62, 1.28), c: "#ffd08a", m: "wood", s: 1, p: [0, 1.1, 0] }, ...[-1, 1].map((d): Part => ({ c: "#ff7f7a", m: "roofz", s: [1.12, 0.07, 1.6], p: [d * 0.44, 1.42, 0], r: [0, 0, -d * 0.725] })), { c: "#3a5560", m: "gloss", s: [0.02, 0.36, 0.4], p: [0.71, 0.65, 0] }]} /></Touch><Touch w="door" dot={[0, 0.95, 0.75]}><Box c="#6b4630" m="wood" s={[0.56, 0.8, 0.06]} position={[0, 0.42, 0.66]} /><Ball c="#d9a63a" m="metal" s={0.07} position={[0.18, 0.42, 0.71]} /></Touch></group>
      <group position={at("grass")}><Touch w="grass" dot={1.35}><Tufts at={CLUMP} c="#a5b95c" /></Touch></group>
      <group position={at("umbrella")}><Touch w="umbrella" dot={3.4}><Blob r={1.2} /><group position={[-0.2, 0.2, 0]}><Umbrella c="#ff6f8f" /></group><Tube c="#8d8a80" m="blocks" s={[0.6, 0.2, 0.6]} position={[0.22, 0.1, 0.1]} /></Touch></group>
      {day.weather === "RAINY" && <group position={at("rain")}><Touch w="rain" dot={0.5}>{[[0, 0, 2.2], [1.1, 0.5, 1.2], [-1, 0.6, 1]].map(([x, z, s]) => <Pool key={x} c="#7d8f96" sky={day.night ? "#46547f" : "#cddbe4"} f={2} k={0.14} s={s!} position={[x!, 0.03, z!]} />)}</Touch></group>}
      {day.night && <Touch w="star">{Array.from({ length: 7 }, (_, i) => <group key={i} position={[-24 + i * 8, 17 + ((i * 5) % 6), -34]}><Ball c="#fff6d0" glow={1} s={0.22 + (i % 3) * 0.08} /><Glow c="#fff0b8" s={1.8 + (i % 3) * 0.6} opacity={0.8} /></group>)}</Touch>}
    </>
  );
}
const CLUMP = Array.from({ length: 22 }, (_, i) => ({ p: [Math.sin(i * 2.4) * 0.16 * Math.sqrt(i), 0, Math.cos(i * 2.4) * 0.14 * Math.sqrt(i)] as V3, s: [1, 1.5 + (i % 4) * 0.35, 1] as V3 }));

function Plaza({ spots, day, streak }: { spots: Spot[]; day: Day; streak: number }) {
  const night = day.night;
  return (
    <>
      <Land flat={FLAT} amp={HILL} lake={LAKE} /><Lakeside />
      <Disc c="#ffd9b0" m="paving" s={29} position={[0, 0.005, 0]} /><Solid id="kerb" parts={() => [{ g: turned("kerb", [[14.74, 0], [14.7, 0.05], [14.32, 0.05], [14.3, 0]], 90), c: "#fff3df", m: "slab", s: 1 }, { g: turned("kerb2", [[7.22, 0.012], [7.2, 0.03], [6.92, 0.03], [6.9, 0.012]], 70), c: "#fff3df", m: "slab", s: 1 }]} />
      <Disc c="#ffc2c8" m="stone" s={14} position={[0, 0.014, 0]} />
      {spots.map((s) => <Box key={s.id} c="#ffe3bd" m="paving" s={[2.6, 0.04, 6]} position={[s.plot.x * 0.74, 0, s.plot.z * 0.74]} rotation={[0, s.plot.ry, 0]} />)}
      <Blob r={3} />
      <Touch w="fountain" dot={4.6}><Basin /></Touch><Touch w="water"><BasinWater night={night} /></Touch><Jets />
      <Touch w="bench">{BENCHES.map((b) => <group key={b.x} position={[b.x, 0, b.z]} rotation={[0, b.ry, 0]}><Bench /></group>)}</Touch>
      <Birds /><Curios day={day} />
      <Touch w="lamp">{LAMPS.map((p) => <group key={p.x} position={[p.x, 0, p.z]}><StreetLamp night={night} /></group>)}</Touch>
      <Touch w="mushroom">{SHROOMS.map((m) => <group key={m.x} position={[m.x, 0, m.z]}><Blob r={1.1} /><Mushroom /></group>)}</Touch>
      <Touch w="fire"><Campfire streak={streak} /></Touch>
    </>
  );
}

/** Cần gạt cảm ứng (chỉ hiện ở máy dùng ngón tay). Chạm tòa nhà hoặc bấm nút vùng vẫn đi được nên đây chỉ là cách điều khiển thêm. */
function Stick({ ctl }: { ctl: RefObject<Ctl> }) {
  const knob = useRef<HTMLSpanElement>(null), id = useRef<number | null>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / R, z = (e.clientY - r.top - R) / R;
    const n = Math.hypot(x, z);
    if (n > 1) { x /= n; z /= n; }
    ctl.current.stick = { x, z };
    if (knob.current) knob.current.style.transform = `translate(${x * R * 0.6}px, ${z * R * 0.6}px)`;
  };
  const end = () => { id.current = null; ctl.current.stick = { x: 0, z: 0 }; if (knob.current) knob.current.style.transform = ""; };
  return <div className="town-stick" aria-hidden onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><span ref={knob} /></div>;
}

export interface TownProps { zones: ZoneInfo[]; busy: boolean; current?: string | null; equipped: WornItem[]; streak: number; arcade: boolean; shop: boolean; sfx: boolean; /** thẻ người chơi nổi ở góc trên */ top: ReactNode; /** nút chơi ở thanh dưới */ action: ReactNode }

/**
 * Thế giới Lucy: một hòn đảo 3D phủ kín màn hình, là màn chính của game. Mỗi vùng học, cửa hàng, nhà Lucy và khu trò chơi là một tòa nhà.
 * Chạm mặt đất để đi, chạm tòa nhà (hoặc nút vùng) để tới và vào; kéo để xoay camera; WASD/mũi tên, Space để nhảy, Enter để vào.
 * Chỉ là lớp hiển thị: bài học vẫn do server chọn và chấm.
 */
export default function Town({ zones, busy, current, equipped, streak, arcade, shop, sfx, top, action }: TownProps) {
  const router = useRouter();
  const day = useDay(), night = day.night, life = useLife();
  const zoneSpots = useMemo<Spot[]>(() => {
    const sorted = byUnlock(zones), ps = plots(sorted.length);
    return sorted.map((zone, i) => ({ id: zone.zone_id, name: zone.name_vi, zone, plot: ps[i]!, state: stateOf(zone), lit: zone.lesson_count ? (zone.played ?? 0) / zone.lesson_count : 0 }));
  }, [zones]);
  const spots = useMemo<Spot[]>(() => {
    const [a, b, c] = placePlots();
    return [...zoneSpots,
      ...(shop ? [{ id: "@SHOP", name: t("nav.shop"), plot: a!, state: "open" as const, lit: 1, href: "/shop" }] : []),
      { id: "@HOUSE", name: t("world.house"), plot: b!, state: "open", lit: 1, href: "/house" },
      ...(arcade ? [{ id: "@ARCADE", name: t("nav.arcade"), plot: c!, state: "open" as const, lit: 1, href: "/arcade" }] : [])];
  }, [zoneSpots, shop, arcade]);
  const back = useRef(spots.find((s) => s.id === last.from)?.plot ?? null).current;
  const ctl = useRef<Ctl>({ through: back ? { to: back.door, then: null } : null, idle: 0, pose: null, staged: false, gaze: null, pos: back ? insideOf(back) : last.pos, y: 0, vy: 0, face: last.yaw + Math.PI, target: null, speed: SPEED, keys: new Set(), stick: { x: 0, z: 0 }, onArrive: null, yaw: last.yaw, pitch: 0.24, dist: 12.5, drag: null });
  const els = useRef(new Map<string, HTMLElement>());
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [going, setGoing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [verb, setVerb] = useState<LifeWord | null>(null), verbOff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDo = (w: string) => { const x = life.words.get(w); if (!x || panel || word) return; setVerb(x); if (verbOff.current) clearTimeout(verbOff.current); verbOff.current = setTimeout(() => setVerb(null), 2_600); };
  const [slow, setSlow] = useState(false);
  const [panel, setPanel] = useState<"life" | { npc: string; near: boolean } | null>(null), [word, setWord] = useState<{ w: LifeWord; title?: string } | null>(null), [doing, setDoing] = useState<string | null>(null), [idle, setIdle] = useState<LifeAct | null>(null);
  const bodies = useRef<Bodies>(new Map()), talkTo = useRef<string | null>(null), speaking = useRef(false), lucySpeaks = useRef(false), rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const plotOf = useCallback((place: string) => (place === "PLAZA" ? null : spots.find((s) => s.id === place)?.plot ?? null), [spots]);
  const doors = useRef(new Map<string, { open: number }>()), doorOf = (id: string) => { let d = doors.current.get(id); if (!d) doors.current.set(id, (d = { open: 0 })); return d; };
  useEffect(() => { last = { ...last, from: null }; return () => { if (rest.current) clearTimeout(rest.current); if (verbOff.current) clearTimeout(verbOff.current); document.body.style.cursor = ""; }; }, []);

  const cancelTrip = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; ctl.current.onArrive = null; setGoing(null); }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // con lăn: phóng to/thu nhỏ (cần passive: false nên không gắn qua React)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); ctl.current.dist = Math.max(7, Math.min(19, ctl.current.dist + e.deltaY * 0.01)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const walk = useCallback((to: Vec2, onArrive: (() => void) | null = null) => {
    const c = ctl.current, target = clampToPlaza(to);
    c.target = target; c.onArrive = onArrive;
    c.speed = onArrive ? autoSpeed(Math.hypot(target.x - c.pos.x, target.z - c.pos.z)) : SPEED;
  }, []);
  const visit = useCallback((s: Spot) => {
    if (busy) return;
    cancelTrip();
    setNote(""); setGoing(s.name);
    setPanel(null); setIdle(null); talkTo.current = null; ctl.current.gaze = null; ctl.current.pose = null;
    let gone = false;
    const go = () => { if (gone) return; gone = true; cancelTrip(); last = { ...last, from: s.id }; router.push(s.href ?? `/zone/${s.id}`); };
    // tới cửa: cửa mở, Lucy bước hẳn vào trong rồi mới chuyển cảnh
    walk(s.plot.door, () => { ctl.current.through = { to: insideOf(s.plot), then: go }; });
    timer.current = setTimeout(go, 3_500); // tab đang ẩn (ngừng vẽ) hoặc máy quá chậm vẫn vào được
  }, [busy, cancelTrip, router, walk]);
  const jump = useCallback(() => { const c = ctl.current; if (c.y > 0 || c.vy > 0) return; c.vy = JUMP; playSfx("whoosh", sfx); }, [sfx]);

  /** Đứng yên trong một dáng vài giây rồi thôi. */
  const hold = useCallback((pose: Pose, ms: number) => { const c = ctl.current; c.pose = pose; c.idle = 0; if (rest.current) clearTimeout(rest.current); rest.current = setTimeout(() => { if (c.pose === pose) c.pose = null; setIdle(null); }, ms); }, []);
  const strike = useCallback((pose: Pose, ms: number) => { if (pose !== "sit") return hold(pose, ms); const b = BENCHES[0]!; walk({ x: b.x * 0.93, z: b.z * 0.93 }, () => { ctl.current.face = b.ry; hold("sit", ms); }); }, [hold, walk]);
  /** Chạm một vật: Lucy đi lại gần, thẻ từ hiện ra và được ghi vào lịch ôn. */
  const learn = useCallback((w: string, move = true, title?: string) => { const x = life.words.get(w); if (!x) return; setWord({ w: x, title }); life.touch("TOWN", w); ctl.current.pose = null; const to = TOWN_AT[w]; if (move && to && !going) walk(clear(to)); }, [life, walk, going]);
  const touch = useMemo<TouchApi>(() => ({ hit: () => {}, at: new Map() }), []);
  touch.hit = (w) => { if (!busy) learn(w); };
  const meet = useCallback((id: string) => {
    const b = bodies.current.get(id), c = ctl.current;
    if (busy || !b) return;
    cancelTrip(); setWord(null); setIdle(null); talkTo.current = id; setPanel({ npc: id, near: false });
    c.gaze = () => { const q = bodies.current.get(id); return q && q.where !== "in" ? q : null; };
    const open = () => setPanel((p) => (p && p !== "life" && p.npc === id ? { npc: id, near: true } : p));
    if (b.where === "in") return open();
    const dx = c.pos.x - b.x, dz = c.pos.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (d > 2.4) walk({ x: b.x + (dx / d) * 2, z: b.z + (dz / d) * 2 }, open); else open();
    setTimeout(open, 3_000); // máy chậm hoặc tab ẩn vẫn nói chuyện được
  }, [busy, cancelTrip, walk]);
  const closePanel = useCallback(() => { setPanel(null); talkTo.current = null; ctl.current.gaze = null; speaking.current = false; lucySpeaks.current = false; box.current?.focus({ preventScroll: true }); }, []);
  const doAct = useCallback(async (a: LifeAct) => {
    setDoing(a.id); setNote("");
    strike(a.id === "SIT" ? "sit" : a.id === "SING" ? "sing" : "dance", 6_000);
    const w = life.words.get(a.words[0]!);
    if (w) setWord({ w, title: t("life.doing", { act: t(`life.act.${a.id}`) }) });
    try { await life.act(a.id); } catch (e) { setNote(e instanceof ApiError ? e.message : t("common.network_error")); } finally { setDoing(null); }
  }, [life, strike]);
  // tình huống ngoài phố: cảnh dựng cạnh đài phun nước, nhân vật đi tới chỗ của bước đang làm rồi diễn theo câu vừa ghép
  const [scene, setScene] = useState<{ id: string; at: number } | null>(null), hush = useRef(false), eye = useRef<Vec2 | null>(null);
  const onScene = useCallback((s: { id: string; at: number } | null) => {
    const c = ctl.current, S = s && STAGES[s.id]; hush.current = c.staged = !!S; setScene(S ? s : null); c.pose = null; c.idle = 0;
    if (!S) { c.gaze = null; return; }
    cancelTrip(); setWord(null); setIdle(null); const to = pick(S.me, s.at); c.gaze = () => eye.current ?? S.look;
    if (Math.hypot(to.x - c.pos.x, to.z - c.pos.z) > 0.1) { walk(to); if (s.at) c.speed = 1.5; }
  }, [cancelTrip, walk]);
  const streetAct = useCallback((a: StreetAct) => { if (a === "cheer") hold("dance", 7_000); else if (a === "take") hold("wash", 1_300); else if (a === "wave") hold("wave", 2_600); else if (a === "talk") hold("sing", 1_800); }, [hold]);
  const idles = useRef(0);
  const onIdle = () => { if (panel || scene || word || busy || going || !life.on) return; const n = IDLE_ACTS[idles.current++ % IDLE_ACTS.length]!; setIdle(LIFE_ACTS.find((a) => a.id === n.act)!); strike(n.pose, 9_000); };
  const nearSpot = spots.find((s) => s.id === near);
  const enter = nearSpot && !going ? nearSpot : null;
  const tapGround = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 10 || busy) return; cancelTrip(); setNote(""); setIdle(null); ctl.current.pose = null; walk({ x: e.point.x, z: e.point.z }); };
  const onKey = (e: { key: string; target: EventTarget | null; preventDefault: () => void }) => {
    const k = e.key.toLowerCase(), el = e.target as Element | null;
    // phím đi: nhận dù tiêu điểm đang ở nút/liên kết nào (chúng không dùng WASD/mũi tên), trừ ô nhập và hộp thoại
    if (k in KEYS) {
      if (el?.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
       e.preventDefault(); if (going) cancelTrip(); setIdle(null); ctl.current.keys.add(k); return; }
    if (el !== box.current && el !== document.body) return; // Space/Enter thuộc về nút đang có tiêu điểm
    if (e.key === " ") { e.preventDefault(); jump(); }
    else if (e.key === "Enter" && enter) { e.preventDefault(); visit(enter); }
  };
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  // nghe ở window để vừa vào game là đi được ngay, không phải bấm vào khung cảnh trước
  useEffect(() => {
    const keys = ctl.current.keys;
    const down = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keyRef.current(e); };
    const up = (e: KeyboardEvent) => { keys.delete(e.key.toLowerCase()); }, blur = () => keys.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);
  const drag = (e: React.PointerEvent) => {
    const c = ctl.current, d = c.drag;
    if (!d || d.id !== e.pointerId) return;
    c.yaw -= (e.clientX - d.x) * 0.006; c.pitch = Math.max(0.08, Math.min(1.1, c.pitch + (e.clientY - d.y) * 0.004));
    d.x = e.clientX; d.y = e.clientY;
  };
  const dragEnd = () => { ctl.current.drag = null; };
  const zc = (s: Spot) => ({ ["--zc" as string]: s.zone ? `var(--zone-${s.id.toLowerCase()}, var(--violet))` : "var(--warn)" });

  return (
    <section className="town" aria-labelledby="zones-h">
      <div ref={box} className="town-view" tabIndex={0} role="group" aria-label={t("world.canvas")} aria-describedby="town-hint"
        onPointerDown={(e) => { ctl.current.drag ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; }} onPointerMove={drag} onPointerUp={dragEnd} onPointerCancel={dragEnd} onPointerLeave={dragEnd}>
        <View camera={{ fov: 46, near: 0.5, far: 260 }} onSlow={() => setSlow(true)} onLost={markView3DFailed} aria-hidden>
          <TouchCtx.Provider value={life.on ? touch : null}>
          <DaySky day={day} />
          <group dispose={null}>
            <WeatherFx weather={day.weather} />
            <DoorDriver spots={spots} doorOf={doorOf} bodies={bodies} ctl={ctl} />
            {life.on && <Folk bodies={bodies} plotOf={plotOf} talk={talkTo} lucy={ctl} speaking={speaking} weather={day.weather} onMeet={meet} hush={hush} />}
            <mesh geometry={GEO.DISC} scale={88} visible={false} onClick={tapGround} />
            <Plaza spots={spots} day={day} streak={streak} />
            <Wild spots={spots} />
            <Touch w="cloud"><Clouds night={night} /></Touch><Mountains c={day.mid} /><Touch w="balloon"><Balloon /></Touch>
            {night && <Motes n={60} color="#d8ff9a" />}
            {spots.map((s) => (
              <group key={s.id} position={[s.plot.x, 0, s.plot.z]} rotation={[0, s.plot.ry, 0]} onClick={(e) => { if (e.delta > 10) return; e.stopPropagation(); visit(s); }}
                onPointerOver={() => { if (box.current) box.current.style.cursor = "pointer"; }} onPointerOut={() => { if (box.current) box.current.style.cursor = ""; }}>
                <DoorCtx.Provider value={doorOf(s.id)}><Building zone={s.id} state={s.state} lit={night ? Math.max(0.7, s.lit) : s.lit} night={night} /></DoorCtx.Provider>
              </group>
            ))}
            {scene && <StreetSet key={scene.id} id={scene.id} at={scene.at} me={ctl} eye={eye} night={night} />}
            <Player ctl={ctl} equipped={equipped} spots={spots} sfx={sfx} rain={day.weather === "RAINY"} speaking={lucySpeaks} carry={scene ? carrying(scene.id, scene.at) : null} staged={!!scene} onNear={setNear} onIdle={onIdle} onDo={onDo} />
          </group>
          <LabelSync spots={spots} els={els} bodies={bodies} hush={hush} />
          </TouchCtx.Provider>
        </View>
        <div className="town-labels" aria-hidden>
          {life.on && NPCS.map((n) => <span key={n.id} ref={(el) => { if (el) els.current.set(n.id, el); else els.current.delete(n.id); }} className="town-label folk">{n.name}</span>)}
          {spots.map((s) => (
            <span key={s.id} ref={(el) => { if (el) els.current.set(s.id, el); else els.current.delete(s.id); }} className={`town-label ${s.state} ${current === s.id ? "current" : ""}`} style={zc(s)}>
              {s.name}{s.state === "locked" && <small>{t("world.need_lv", { lv: s.zone?.min_level ?? 1 })}</small>}
            </span>
          ))}
        </div>
      </div>
      {top}
      {life.on && <button type="button" className="town-life-btn" aria-expanded={!!panel} aria-controls="town-life" onClick={() => (panel ? closePanel() : setPanel("life"))}><Art emoji={life.state ? MOOD_ART[life.state.mood] : "🙂"} size={26} /><span>{t("life.title")}</span></button>}
      {life.on && <div className="town-clock"><ClockChip /></div>}
      {panel && (
        <section id="town-life" className="town-life" aria-label={panel === "life" ? t("life.title") : t("life.talk_with", { name: npcById(panel.npc)!.name })} onKeyDown={(e) => { if (e.key === "Escape") closePanel(); }}>
          <div className="flex items-center gap-2 mb-2"><h2 className="font-black text-lg flex-1">{panel === "life" ? t("life.title") : npcById(panel.npc)!.name}</h2><button type="button" className="icon-btn" aria-label={t("common.close")} onClick={closePanel}><Icon name="x" size={20} /></button></div>
          {panel === "life" ? <TownLife life={life} word={word?.w.word ?? null} busy={doing} onThing={(w) => learn(w)} onAct={(a) => void doAct(a)} onTalk={meet} onStreet={streetAct} onScene={onScene} />
            : panel.near ? <Talk key={panel.npc} npc={panel.npc} place="TOWN" auto onSpeaker={(who) => { speaking.current = who === "npc"; lucySpeaks.current = who === "you"; }} /> : <p role="status">{t("life.walking_to", { name: npcById(panel.npc)!.name })}</p>}
        </section>
      )}
      <div className="town-dock">
        <div className="town-status">
          {word && <WordPop w={word.w} title={word.title} onClose={() => setWord(null)} />}
          {verb && !word && !idle && !panel && <p className="life-verb" aria-hidden><Art emoji={verb.emoji ?? "✨"} size={22} /><b lang="en">{verb.word}</b> {verb.meaning_vi}</p>}
          {idle && !word && !going && <p className="town-toast" aria-hidden>{t("life.idle", { act: t(`life.act.${idle.id}`) })} · <b lang="en">{idle.words[0]}</b></p>}
          <p role="status" className={going || note ? "town-toast" : "sr-only"}>{going ? t("world.going", { zone: going }) : note}</p>
          {enter && <GameButton variant="purple" loading={busy} onClick={() => visit(enter)}>{t("world.enter", { zone: enter.name })}</GameButton>}
          {slow && <p role="status" className="town-toast text-sm">{t("world.slow")} <button className="underline min-h-[44px]" onClick={() => setViewPref("2d")}>{t("world.to_2d")}</button></p>}
        </div>
        <div className="town-pad"><Stick ctl={ctl} /><button className="town-jump" aria-label={t("world.jump")} onClick={jump}><Icon name="up" size={28} stroke={3} /></button></div>
        <div className="town-bar">
          {action}
          <div className="min-w-0 flex-1">
            <h2 id="zones-h" className="town-h">{t("home.pick_zone")}</h2>
            <ol className="town-chips" aria-label={t("home.zones")}>
              {zoneSpots.map((s) => {
                const z = s.zone!;
                return (
                  <li key={s.id}>
                    <button className={`town-chip ${s.state} ${current === s.id && s.state === "open" ? "current" : ""}`} style={zc(s)} disabled={busy} onClick={() => visit(s)}>
                      <Art emoji={s.state === "locked" ? "🔒" : ICON[s.id] ?? "🗺️"} size={30} />
                      <span className="min-w-0"><span className="block font-extrabold">{s.name}</span>
                        <span className="block text-xs muted">{s.state === "soon" ? t("home.soon") : s.state === "locked" ? t("home.unlock_at", { lv: z.min_level }) : z.played ? t("home.zone_progress", { a: z.played, b: z.lesson_count }) : t("home.lessons_n", { n: z.lesson_count })}</span></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
        <p id="town-hint" className="town-hint">{t("world.hint")}</p>
      </div>
    </section>
  );
}
