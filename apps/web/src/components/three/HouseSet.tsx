"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { Held } from "@lucy/game-engine";
import { tvVideo } from "@/lib/tv";
import { Dish, Food, onDish, Packed, Steam } from "./Foods";
import { AT, STEP, STEP_H } from "./house-plan";
import { EGG, Glow, Leaves, Round } from "./kit";
import { mat, useTier, type Kind } from "./look";
import { Ball, Blob, Box, Cone, GEO, roundGeo, Tube } from "./parts";
import { Touch } from "./Touch";
import { Yard } from "./Yard";

/** Đồ đạc trong nhà Lucy. Món nào cũng dùng được thật: tủ lạnh mở ra có đồ ăn, ti vi chiếu phim, vòi có nước, bếp có lửa, cửa sổ nhìn ra trời. */
type V3 = [number, number, number];
const smooth = (a: number, b: number, dt: number, k = 7) => a + (b - a) * (1 - Math.exp(-dt * k));
/** Cánh cửa/nắp xoay quanh gốc của nhóm. */
function Swing({ open, by, children, position }: { open: boolean; by: V3; children: ReactNode; position?: V3 }) {
  const g = useRef<THREE.Group>(null), k = useRef(open ? 1 : 0);
  useFrame((_, dt) => { k.current = smooth(k.current, open ? 1 : 0, Math.min(dt, 0.1), 5); g.current?.rotation.set(by[0] * k.current, by[1] * k.current, by[2] * k.current); });
  return <group ref={g} position={position}>{children}</group>;
}
/** Nguồn sáng nhỏ trong phòng, xếp theo ưu tiên. Mỗi đèn điểm đều tốn GPU nên cả phòng chỉ dùng chung hai bóng, chuyển tới nơi đang bật. */
export interface Glowing { on: boolean; c: string; power: number; at: V3; reach: number; flicker?: boolean }
export function Bulbs({ list }: { list: Glowing[] }) {
  const a = useRef<THREE.PointLight>(null), b = useRef<THREE.PointLight>(null), was = useRef<(string | null)[]>([null, null]), lit = list.filter((g) => g.on).slice(0, 2);
  useFrame(({ clock }, raw) => {
    const e = clock.elapsedTime, dt = Math.min(raw, 0.1);
    // bóng nào đang chiếu chỗ nào thì giữ chỗ đó, khỏi nhấp nháy khi bật thêm đèn khác
    const free = lit.filter((g) => !was.current.includes(`${g.at}`)), keep = was.current.map((k) => lit.find((g) => `${g.at}` === k));
    [a.current, b.current].forEach((l, i) => {
      if (!l) return; let g = keep[i];
      if (!g && l.intensity < 0.05 && free.length) { g = free.shift()!; was.current[i] = `${g.at}`; l.position.set(...g.at); l.color.set(g.c); l.distance = g.reach; }
      const w = g?.flicker ? 0.75 + 0.2 * Math.sin(e * 7.3) * Math.sin(e * 3.1) + 0.12 * Math.sin(e * 13) : 1;
      l.intensity = smooth(l.intensity, g ? g.power * w : 0, dt, g ? 9 : 14); if (!g && l.intensity < 0.05) was.current[i] = null;
    });
  });
  return <><pointLight ref={a} intensity={0} decay={1.7} /><pointLight ref={b} intensity={0} decay={1.7} /></>;
}

/* ---------- khung nhà ---------- */
const DOOR = { x: AT.door[0], w: 1.7, h: 3.1 }, WIN = { x: AT.window[0], w: 3, y0: 1.75, y1: 4.3 };
const hole = (x0: number, y0: number, x1: number, y1: number) => { const p = new THREE.Path(); p.moveTo(x0, y0); p.lineTo(x0, y1); p.lineTo(x1, y1); p.lineTo(x1, y0); p.closePath(); return p; };
const WALL = (() => {
  const s = new THREE.Shape(); const dx = DOOR.w / 2;
  // cửa ra vào chạm sàn nên là một phần của đường bao, cửa sổ là lỗ
  s.moveTo(-10, 0); s.lineTo(DOOR.x - dx, 0); s.lineTo(DOOR.x - dx, DOOR.h); s.lineTo(DOOR.x + dx, DOOR.h); s.lineTo(DOOR.x + dx, 0); s.lineTo(10, 0); s.lineTo(10, 7); s.lineTo(-10, 7); s.closePath();
  s.holes.push(hole(WIN.x - WIN.w / 2, WIN.y0, WIN.x + WIN.w / 2, WIN.y1));
  return new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false });
})();
let shade: THREE.MeshBasicMaterial | null = null;
/** Vệt tối mềm ở chân tường: chỗ ánh sáng khó lọt tới. */
const shadeMat = () => {
  if (shade) return shade;
  const c = document.createElement("canvas"); c.width = 4; c.height = 128; const g = c.getContext("2d")!, r = g.createLinearGradient(0, 0, 0, 128);
  r.addColorStop(0, "rgba(255,255,255,.95)"); r.addColorStop(0.3, "rgba(255,255,255,.4)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 4, 128);
  return (shade = new THREE.MeshBasicMaterial({ color: "#2a1a10", map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
};
const PLANE = new THREE.PlaneGeometry(1, 1);
export const Shade = ({ position, rotation, w, h }: { position: V3; rotation: V3; w: number; h: number }) => <mesh geometry={PLANE} material={shadeMat()} position={position} rotation={rotation} scale={[w, h, 1]} renderOrder={1} raycast={() => null} />;

/** Cây ngoài vườn thấy qua cửa sổ và cửa ra vào. */
const GARDEN = [{ x: -2.4, z: -13.4, s: 1.25, k: 0 }, { x: 6.4, z: -13, s: 1.05, k: 0, c: "#ffa9c9" }, { x: 2.6, z: -17, s: 1.5, k: 2 }];
export function Shell({ wall, trim, extra, night, mid }: { wall: string; trim: string; extra?: ReactNode; night: boolean; /** màu chân trời, để núi xa mờ đúng màu */ mid: string }) {
  const paper = mat(wall, 0, 1, "plaster"), side = roundGeo([0.4, 7, 12.5], 0.01, 1);
  return (
    <group>
      <Yard y={-0.35} half={[10.4, 7.9]} night={night} mid={mid} near={GARDEN} />
      <Round c="#ffcdbd" m="stone" s={[20.8, 0.7, 15.8]} r={0.08} position={[0, -0.55, 0]} />
      <Touch w="floor"><Box c="#ffdca6" m="floor" s={[20, 0.4, 15]} position={[0, -0.2, 0]} /></Touch>
      <mesh geometry={WALL} material={paper} position={[0, 0, -7.5]} receiveShadow />
      {[-1, 1].map((d) => <mesh key={d} geometry={side} material={paper} position={[d * 9.8, 3.5, -1.25]} receiveShadow />)}
      {/* phào chân tường và phào trần */}
      {[[-9.8, DOOR.x - DOOR.w / 2 - 0.12], [DOOR.x + DOOR.w / 2 + 0.12, 9.8]].map(([a, b]) => <Box key={a} c={trim} m="paint" s={[b! - a!, 0.34, 0.1]} position={[(a! + b!) / 2, 0.17, -7.05]} />)}<Box c={trim} m="paint" s={[20.2, 0.22, 0.6]} position={[0, 7.05, -7.3]} />
      {[-1, 1].map((d) => <group key={d}><Box c={trim} m="paint" s={[0.1, 0.34, 12.4]} position={[d * 9.55, 0.17, -1.2]} /><Box c={trim} m="paint" s={[0.6, 0.22, 12.6]} position={[d * 9.8, 7.05, -1.25]} /></group>)}
      <Shade position={[0, 0.012, -6.4]} rotation={[-Math.PI / 2, 0, 0]} w={19.2} h={1.3} /><Shade position={[-8.95, 0.012, -1.2]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} w={12.4} h={1.3} /><Shade position={[8.95, 0.012, -1.2]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} w={12.4} h={1.3} />
      <Shade position={[-9.3, 3.5, -7.085]} rotation={[0, 0, Math.PI / 2]} w={7} h={0.7} /><Shade position={[9.3, 3.5, -7.085]} rotation={[0, 0, -Math.PI / 2]} w={7} h={0.7} />
      {extra}
      {/* ngoài sân, thấy qua cửa sổ và cửa ra vào */}
      <Box c="#ffe0c2" m="stone" s={[1.9, 0.1, 9]} position={[DOOR.x, -0.33, -12]} />
      {Array.from({ length: 9 }, (_, i) => <Box key={i} c="#ffffff" m="paint" s={[0.16, 1.1, 0.06]} position={[1.6 + i * 0.62, 0.15, -10.4]} />)}<Box c="#ffffff" m="paint" s={[5.4, 0.1, 0.05]} position={[4.1, 0.35, -10.36]} />
    </group>
  );
}
/** Cửa sổ thật: khoét tường, thấy trời ngoài kia; mở thì hai cánh kính xoay ra. */
export const Window = ({ open }: { open: boolean }) => {
  const h = WIN.y1 - WIN.y0, w = WIN.w, half = w / 2, bar = "#f3ede2";
  const pane = (d: 1 | -1) => <Swing key={d} open={open} by={[0, d * -1.75, 0]} position={[d * half, 0, 0]}><group position={[-d * half / 2, 0, 0]}>{[-1, 1].map((e) => <group key={e}><Box c={bar} s={[0.09, h, 0.08]} position={[e * (half / 2 - 0.045), 0, 0]} /><Box c={bar} s={[half, 0.09, 0.08]} position={[0, e * (h / 2 - 0.045), 0]} /></group>)}<Box c={bar} s={[half - 0.1, 0.045, 0.05]} /><Box c="#dff1fa" opacity={0.2} s={[half - 0.12, h - 0.12, 0.02]} /></group></Swing>;
  return <Touch w="window" dot={[0, 1.6, 0.4]}><group>{pane(-1)}{pane(1)}<Box c={bar} s={[w + 0.34, 0.16, 0.2]} position={[0, h / 2 + 0.08, 0.2]} />{[-1, 1].map((d) => <Box key={d} c={bar} s={[0.16, h + 0.1, 0.2]} position={[d * (half + 0.08), 0, 0.2]} />)}<Box c={bar} s={[w + 0.5, 0.12, 0.55]} position={[0, -h / 2 - 0.06, 0.3]} />
    {[-1, 1].map((d) => <group key={d}>{[0, 1, 2, 3].map((i) => <Tube key={i} c={i % 2 ? "#ffa9c6" : "#ffd3e1"} m="matte" s={[0.24, h + 0.55, 0.16]} position={[d * (half + 0.62 - i * 0.17), -0.12, 0.36]} />)}</group>)}<Tube c="#ffcf5c" m="paint" s={[0.09, w + 2, 0.09]} rotation={[0, 0, Math.PI / 2]} position={[0, h / 2 + 0.3, 0.36]} /></group></Touch>;
};
export const Door = ({ open }: { open: boolean }) => <Touch w="door" dot={[0, DOOR.h + 0.3, 0.3]}><group>
  {[-1, 1].map((d) => <Box key={d} c="#ffffff" s={[0.16, DOOR.h + 0.1, 0.5]} position={[d * (DOOR.w / 2 + 0.06), DOOR.h / 2, 0.02]} />)}<Box c="#ffffff" s={[DOOR.w + 0.28, 0.16, 0.5]} position={[0, DOOR.h + 0.06, 0.02]} />
  <Swing open={open} by={[0, 1.9, 0]} position={[-DOOR.w / 2, 0, -0.05]}><group position={[DOOR.w / 2, 0, 0]}><Box c="#ff8a8f" s={[DOOR.w - 0.04, DOOR.h - 0.04, 0.1]} position={[0, DOOR.h / 2, 0]} />{[0.85, 2.15].map((y) => <Round key={y} c="#ffb0ac" s={[DOOR.w - 0.5, 1, 0.14]} r={0.03} position={[0, y, 0]} />)}<Ball c="#d9a63a" m="metal" s={0.14} position={[DOOR.w / 2 - 0.17, 1.35, 0.12]} /></group></Swing>
</group></Touch>;
/** Đồng hồ chạy theo giờ của thị trấn. */
export const Clock = ({ hour }: { hour: number }) => <Touch w="clock" dot={[0, 0.95, 0.1]}><group><mesh geometry={GEO.TUBE} material={mat("#ff8fb0", 0, 1, "enamel")} rotation={[Math.PI / 2, 0, 0]} scale={[1.5, 0.14, 1.5]} castShadow /><mesh geometry={GEO.TUBE} material={mat("#fbf7ee", 0, 1, "matte")} rotation={[Math.PI / 2, 0, 0]} scale={[1.28, 0.17, 1.28]} />{Array.from({ length: 12 }, (_, i) => <Box key={i} c="#33261c" m="matte" s={[i % 3 ? 0.025 : 0.05, i % 3 ? 0.07 : 0.12, 0.02]} position={[Math.sin((i / 12) * 6.2832) * 0.53, Math.cos((i / 12) * 6.2832) * 0.53, 0.09]} rotation={[0, 0, (-i / 12) * 6.2832]} />)}
  <group rotation={[0, 0, (-hour / 12) * 6.2832]}><Box c="#33261c" s={[0.06, 0.34, 0.03]} position={[0, 0.14, 0.1]} /></group><group rotation={[0, 0, -(hour % 1) * 6.2832]}><Box c="#33261c" s={[0.04, 0.5, 0.03]} position={[0, 0.21, 0.12]} /></group><Ball c="#b52a44" s={0.08} position={[0, 0, 0.13]} /></group></Touch>;
export const Painting = () => <Touch w="picture" dot={[0, 1, 0.1]}><Round c="#ffc93c" s={[2.1, 1.6, 0.14]} r={0.04} /><Box c="#f6f0e2" m="matte" s={[1.86, 1.36, 0.16]} /><Box c="#8fdcff" m="matte" s={[1.56, 1.06, 0.17]} /><Ball c="#8fe06a" m="matte" s={[1.5, 0.62, 0.04]} position={[0, -0.26, 0.085]} /><Ball c="#ffd23c" m="matte" s={[0.26, 0.26, 0.03]} position={[0.46, 0.27, 0.085]} /><Cone c="#3fbf7a" m="matte" s={[0.34, 0.6, 0.04]} position={[-0.36, 0.02, 0.1]} /><Cone c="#5fd68f" m="matte" s={[0.26, 0.46, 0.04]} position={[-0.1, -0.06, 0.1]} /></Touch>;

const silver = new THREE.MeshStandardMaterial({ color: "#eef4f7", metalness: 0.9, roughness: 0.14, emissive: "#aebfc8", emissiveIntensity: 0.32 }), GLASS = new THREE.PlaneGeometry(1.18, 2.72);
/** Gương soi toàn thân. Lucy đứng trước thì phản chiếu thật (vẽ lại cảnh một lần nữa), bình thường chỉ là mặt bóng cho nhẹ máy. */
export function Mirror({ live }: { live: boolean }) {
  const q = useTier(), glass = useMemo(() => (live && q > 0 ? new Reflector(GLASS, { textureWidth: 384, textureHeight: 885, clipBias: 0.003, color: 0xf2f6f8 }) : null), [live, q]);
  useEffect(() => () => { glass?.dispose(); }, [glass]);
  return <Touch w="mirror" dot={[0, 3.2, 0.2]}><group rotation={[-0.045, 0, 0]}><Round c="#b79bff" s={[1.4, 2.98, 0.12]} r={0.05} position={[0, 1.56, 0]} />{glass ? <primitive object={glass} position={[0, 1.56, 0.066]} /> : <mesh geometry={GLASS} material={silver} position={[0, 1.56, 0.066]} />}{[-0.5, 0.5].map((x) => <Box key={x} c="#9479ec" s={[0.12, 0.14, 0.7]} position={[x, 0.07, 0.1]} />)}</group></Touch>;
}

/* ---------- giường, ghế, bàn ---------- */
/** Chăn đắp trên người đang nằm gối cao đầu: phủ từ ngực, thoải dần xuống chân và hai mép giường, có nếp nhăn. Một dải mép trắng gấp lại ở ngực. */
const drape = (z0: number, z1: number, lift: number) => {
  const g = new THREE.PlaneGeometry(2.32, z1 - z0, 44, Math.ceil((z1 - z0) * 18)).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), t = Math.max(0, Math.min(1, (z - 0.42) / 0.6)), up = Math.exp(-Math.pow(Math.abs(x) / 0.62, 3)) * (1 - 0.6 * z) * (1 - t * t * (3 - 2 * t));
    p.setY(i, up * 0.54 + lift + (Math.sin(x * 8 + z * 5) * Math.sin(z * 7 - x * 3) * 0.05 + Math.sin(x * 15 - z * 4) * 0.012) * Math.min(1, up * 5) * (1.1 - up * 0.6));
  }
  g.computeVertexNormals(); return g;
};
const COVER = drape(-0.2, 1.72, 0), HEM = drape(-0.38, -0.12, 0.02);
export function Bed({ c, asleep }: { c: string; asleep: boolean }) {
  const lump = useRef<THREE.Group>(null), k = useRef(0);
  // đắp chăn: tấm chăn phồng theo người nằm, phập phồng theo nhịp thở
  useFrame(({ clock }, dt) => { k.current = smooth(k.current, asleep ? 1 : 0, Math.min(dt, 0.1), 3); const m = lump.current; if (m) { m.visible = k.current > 0.03; m.scale.set(1, k.current * (1 + Math.sin(clock.elapsedTime * 1.3) * 0.02), 1); } });
  return (
    <group>
      <Touch w="bed" dot={[0, 2.5, -1.7]}><Round c="#fff3ea" s={[2.3, 0.46, 3.5]} r={0.05} position={[0, 0.42, 0]} />{[[-1, -1.6], [1, -1.6], [-1, 1.6], [1, 1.6]].map(([x, z]) => <Tube key={`${x}${z}`} c="#ffb3c9" s={[0.16, 0.24, 0.16]} position={[x!, 0.12, z!]} />)}<Round c="#fff3ea" s={[2.4, 1.7, 0.18]} r={0.08} position={[0, 1.15, -1.72]} /><Round c="#f5f1ea" m="fabric" s={[2.14, 0.4, 3.36]} r={0.14} position={[0, 0.84, 0]} /></Touch>
      <Touch w="blanket"><Round c={c} m="fabric" s={[2.3, 0.26, 2.2]} r={0.11} position={[0, 0.98, 0.6]} /><Round c="#f7f4ee" m="fabric" s={[2.32, 0.12, 0.42]} r={0.05} position={[0, 1.1, -0.42]} />{[-1, 1].map((d) => <Round key={d} c={c} m="fabric" s={[0.1, 0.55, 2.15]} r={0.04} position={[d * 1.15, 0.8, 0.6]} />)}<group ref={lump} position={[0, 1.105, 0]} visible={false}><mesh geometry={COVER} material={mat(c, 0, 1, "fabric")} castShadow receiveShadow /><mesh geometry={HEM} material={mat("#f7f4ee", 0, 1, "fabric")} castShadow receiveShadow /></group></Touch>
      <Touch w="pillow" dot={[0, 1.7, -1.15]}><mesh geometry={GEO.BALL} material={mat("#fbfaf6", 0, 1, "fabric")} scale={[1.6, 0.42, 0.95]} position={[0, 1.2, -1.2]} rotation={[0.42, 0, 0]} castShadow receiveShadow /></Touch>
    </group>
  );
}
export const Sofa = ({ c, lie }: { c: string; /** có người nằm: gối kê dưới đầu */ lie?: boolean }) => <group><Touch w="sofa" dot={2.3}>
  <Round c={c} m="fabric" s={[3.5, 0.42, 1.5]} r={0.12} position={[0, 0.36, 0]} />{[-0.77, 0.77].map((x) => <Round key={x} c={c} m="fabric" s={[1.5, 0.3, 1.26]} r={0.13} position={[x, 0.68, 0.1]} />)}{[-0.77, 0.77].map((x) => <Round key={x} c={c} m="fabric" s={[1.5, 0.95, 0.6]} r={0.18} position={[x, 1.2, -0.32]} rotation={[-0.16, 0, 0]} />)}{[-1.66, 1.66].map((x) => <Round key={x} c={c} m="fabric" s={[0.4, 0.86, 1.52]} r={0.17} position={[x, 0.66, 0]} />)}<Round c={c} m="fabric" s={[3.5, 1.2, 0.26]} r={0.1} position={[0, 0.8, -0.76]} />{[[-1.5, 0.6], [1.5, 0.6], [-1.5, -0.6], [1.5, -0.6]].map(([x, z]) => <Tube key={`${x}${z}`} c="#ffb26b" s={[0.1, 0.18, 0.1]} position={[x!, 0.09, z!]} />)}</Touch>
  <Round c="#ffd84f" m="fabric" s={[0.72, 0.62, 0.26]} r={0.12} position={lie ? [0.9, 0.92, 0.34] : [0.03, 1.12, 0.2]} rotation={lie ? [Math.PI / 2, 0, Math.PI / 2] : [-0.2, 0, 0.06]} />
</group>;
const Seat4 = ({ c, wood = "#ffe6c4" }: { c: string; wood?: string }) => <Touch w="chair" dot={2.1}><group scale={[0.92, 1, 0.72]}>{[[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]].map(([x, z]) => <Tube key={`${x}${z}`} c={wood} m="wood" s={[0.09, 0.5, 0.09]} position={[x!, 0.25, z!]} />)}<Round c={wood} s={[0.98, 0.1, 0.94]} r={0.04} position={[0, 0.5, 0]} /><Round c={c} m="fabric" s={[0.88, 0.12, 0.84]} r={0.05} position={[0, 0.58, 0]} />{[-0.4, 0.4].map((x) => <Tube key={x} c={wood} m="wood" s={[0.09, 1.1, 0.09]} position={[x, 1.02, 0.42]} rotation={[0.1, 0, 0]} />)}{[0.88, 1.16, 1.44].map((y) => <Round key={y} c={wood} s={[0.8, 0.16, 0.06]} r={0.025} position={[0, y, 0.4 + (y - 0.7) * 0.1]} />)}</group></Touch>;
/** Bàn ăn: món bày ra nằm trước mặt Lucy; đang ăn thì vơi dần. */
export function Dining({ items, eating }: { items: readonly Held[]; eating: { w: string; left: number }[] }) {
  const SPOT: [number, number][] = [[-0.02, -0.7], [0.72, -0.42], [-0.74, -0.42], [0, 0.1]], mine: [number, number][] = [[-0.12, -0.72], [0.42, -0.5], [-0.62, -0.46], [0.1, -0.25]];
  const serve = (w: string, cooked: boolean, left: number, p: [number, number], key: string) => <group key={key} position={[p[0], 0, p[1]]}><Touch w={w}>{onDish(w) && <Dish />}<group position={[0, onDish(w) ? 0.03 : 0, 0]}><Food w={w} cooked={cooked} left={left} /></group></Touch>{["soup", "rice", "tea", "coffee"].includes(w) && left > 0.3 && <Steam on position={[0, 0.25, 0]} n={4} s={0.26} h={0.55} />}</group>;
  return (
    <group>
      <Touch w="table" dot={[0.9, 1.55, 0.4]}><Tube c="#ffe6c4" m="wood" s={[2.5, 0.1, 2.5]} position={[0, 0.8, 0]} /><Tube c="#ffa3bd" m="fabric" s={[1.7, 0.02, 1.7]} position={[0, 0.855, 0]} /><Tube c="#ffcf96" m="wood" s={[0.26, 0.72, 0.26]} position={[0, 0.4, 0]} /><Tube c="#ffcf96" m="wood" s={[1.3, 0.1, 1.3]} position={[0, 0.05, 0]} /></Touch>
      <group position={[0, 0.87, 0]}><group position={[-0.95, 0, 0.12]}><Tube c="#cfe3ea" opacity={0.6} s={[0.2, 0.34, 0.2]} position={[0, 0.17, 0]} />{[["#ff6f96", 0, 0.62, 0], ["#ffd23c", 0.1, 0.55, 0.05], ["#c9a6ff", -0.1, 0.57, -0.04]].map(([c, x, y, z]) => <group key={c}><Tube c="#5cc45a" s={[0.02, 0.4, 0.02]} position={[(x as number) * 0.5, (y as number) - 0.2, z as number]} rotation={[0, 0, -(x as number) * 1.4]} /><Ball c={c as string} m="matte" s={[0.15, 0.12, 0.15]} position={[x as number, y as number, z as number]} /></group>)}</group>
        {items.map((h, i) => serve(h.w, h.cooked, 1, SPOT[i % 4]!, `t${h.w}${i}`))}{eating.map((e, i) => serve(e.w, true, e.left, mine[i % 4]!, `e${e.w}`))}</group>
      <group position={[0, 0, -1.8]} rotation={[0, Math.PI, 0]}><Seat4 c="#ff7f9f" /></group>
    </group>
  );
}
export const DeskSet = ({ lamp, noBook }: { lamp: boolean; noBook: boolean }) => (
  <group>
    <Touch w="desk" dot={[-1.1, 1.5, 0]}><Round c="#fff4e2" s={[2.9, 0.12, 1.4]} r={0.04} position={[0, 0.8, 0]} />{[-1.2, 1.2].map((x) => <Round key={x} c="#84dfd0" s={[0.46, 0.72, 1.2]} r={0.03} position={[x, 0.38, 0]} />)}{[0.25, 0.54].map((y) => <Box key={y} c="#d9a63a" m="metal" s={[0.2, 0.04, 0.05]} position={[1.2, y, 0.63]} />)}</Touch>
    <Touch w="book" dot={[-0.75, 1.55, 0.1]}><group position={[-0.8, 0.86, 0.05]}>{["#ff6b6b", "#4fb3ff", "#5fd08a"].slice(noBook ? 1 : 0).map((c, i) => <group key={c} position={[0, 0.07 + i * 0.14, 0]} rotation={[0, i * 0.3 - 0.2, 0]}><Round c={c} m="matte" s={[0.8, 0.13, 0.58]} r={0.02} /><Box c="#f3ead6" m="matte" s={[0.78, 0.09, 0.54]} position={[0.02, 0, 0.012]} /></group>)}</group></Touch>
    <Round c="#fbf8f0" m="matte" s={[0.5, 0.012, 0.66]} r={0.005} position={[0.12, 0.87, -0.15]} rotation={[0, 0.08, 0]} />
    <Touch w="lamp" dot={[0.95, 2.25, -0.1]}><group position={[0.95, 0.86, -0.05]}><Tube c="#ff9f45" m="metal" s={[0.42, 0.05, 0.42]} position={[0, 0.025, 0]} /><Tube c="#c98a1c" m="metal" s={[0.05, 0.75, 0.05]} position={[0, 0.4, 0]} /><mesh geometry={SHADE} material={mat(lamp ? "#ffe9b8" : "#e9d9b4", lamp ? 0.85 : 0, 1, "matte")} position={[0, 0.9, 0]} castShadow={!lamp} />{lamp && <Glow c="#ffdf9a" s={2.4} opacity={0.5} position={[0, 0.88, 0]} />}</group></Touch>
    <group position={[0, 0, -1.25]} rotation={[0, Math.PI, 0]}><Seat4 c="#5cc8f2" /></group>
  </group>
);
const SHADE = new THREE.CylinderGeometry(0.2, 0.36, 0.42, 36, 1, true);

/* ---------- ti vi, đài ---------- */
const SCREEN = new THREE.PlaneGeometry(2.24, 1.26);
const dark = new THREE.MeshStandardMaterial({ color: "#0c0e13", roughness: 0.12, metalness: 0.2 });
export function Tv({ on }: { on: boolean }) {
  const film = useMemo(() => { const t = new THREE.VideoTexture(tvVideo()); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); }, []);
  useEffect(() => () => { film.map?.dispose(); film.dispose(); }, [film]);
  return (
    <group>
      <Round c="#fff0dc" s={[2.9, 0.62, 0.8]} r={0.05} position={[0, 0.41, 0]} />{[-0.72, 0.72].map((x) => <group key={x}><Box c="#7fd0f5" s={[1.36, 0.46, 0.04]} position={[x, 0.42, 0.4]} /><Ball c="#d9a63a" m="metal" s={0.07} position={[x * 0.35, 0.42, 0.44]} /></group>)}
      <Touch w="television" dot={2.7}><Round c="#1b1d24" m="gloss" s={[2.42, 1.46, 0.1]} r={0.04} position={[0, 1.6, 0]} /><mesh geometry={SCREEN} material={on ? film : dark} position={[0, 1.62, 0.055]} /><Box c="#1b1d24" m="gloss" s={[0.9, 0.05, 0.4]} position={[0, 0.75, 0]} /><Box c="#1b1d24" m="gloss" s={[0.2, 0.16, 0.08]} position={[0, 0.83, 0]} /><Ball c={on ? "#58e07a" : "#c0392b"} glow={1} s={0.035} position={[1.08, 0.92, 0.06]} /></Touch>
    </group>
  );
}
/** Loa rung theo nhạc. */
export function Radio({ on }: { on: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => g.current?.scale.setScalar(on ? 1 + Math.abs(Math.sin(clock.elapsedTime * 5.2)) * 0.035 : 1));
  return <group><Round c="#d3b8ff" s={[1.3, 0.86, 0.82]} r={0.05} position={[0, 0.43, 0]} /><Box c="#b291f5" s={[1.1, 0.6, 0.04]} position={[0, 0.45, 0.41]} /><Touch w="radio" dot={1.9}><group ref={g} position={[0, 0.87, 0]}><Round c="#ff6f8f" m="gloss" s={[1, 0.6, 0.36]} r={0.1} position={[0, 0.31, 0]} />{[-0.27, 0.27].map((x) => <group key={x} position={[x, 0.29, 0.18]} rotation={[Math.PI / 2, 0, 0]}><Tube c="#d9d3c6" m="metal" s={[0.37, 0.04, 0.37]} /><Tube c="#2b2d33" m="matte" s={[0.3, 0.06, 0.3]} /></group>)}<Box c={on ? "#ffd98a" : "#6a5a44"} glow={on ? 0.9 : 0} s={[0.34, 0.09, 0.02]} position={[0, 0.51, 0.18]} /><Tube c="#d9d3c6" m="metal" s={[0.025, 0.7, 0.025]} position={[0.08, 0.68, -0.1]} rotation={[0, 0, 1.32]} /></group></Touch></group>;
}

/* ---------- bếp ---------- */
export interface Cooking { w: string; done: boolean }
const PAN = -0.02, POT = 1.2;
function Flame({ on, x }: { on: boolean; x: number }) {
  const g = useRef<THREE.Group>(null), k = useRef(0);
  useFrame(({ clock }, dt) => { k.current = smooth(k.current, on ? 1 : 0, Math.min(dt, 0.1), 8); if (g.current) { g.current.visible = k.current > 0.03; g.current.children.forEach((o, i) => { o.scale.y = 0.1 * k.current * (0.8 + 0.4 * Math.abs(Math.sin(clock.elapsedTime * 11 + i * 1.7))); }); } });
  return <group position={[x, 1.46, 0]}><Tube c="#23252c" m="matte" s={[0.7, 0.03, 0.7]} position={[0, 0, 0]} /><group ref={g} visible={false}>{Array.from({ length: 14 }, (_, i) => <Cone key={i} c={i % 2 ? "#4aa3ff" : "#8fd0ff"} glow={1} s={[0.06, 0.1, 0.06]} position={[Math.cos(i * 0.449) * 0.27, 0.05, Math.sin(i * 0.449) * 0.27]} />)}</group></group>;
}
/** Đảo bếp: chậu rửa có nước, bếp có lửa, chảo và nồi. Lucy đứng phía sau trên bục, quay mặt ra phòng. */
export function Kitchen({ cook, tap }: { cook: Cooking[]; tap: boolean }) {
  const inPot = (w: string) => ["soup", "rice", "tea", "coffee", "juice", "milk", "water"].includes(w), fry = cook.filter((c) => !inPot(c.w)), boil = cook.filter((c) => inPot(c.w));
  return (
    <group>
      <Touch w="kitchen" dot={[-2.1, 2.2, 0.3]}><Round c="#74d9c4" m="paint" s={[4.5, 1.26, 1.1]} r={0.03} position={[0, 0.7, 0]} /><Box c="#4fb5a2" m="matte" s={[4.3, 0.14, 1]} position={[0, 0.07, 0]} />{[-1.65, -0.55, 0.55, 1.65].map((x) => <group key={x}><Round c="#a6eedc" m="paint" s={[1, 0.98, 0.05]} r={0.02} position={[x, 0.76, 0.55]} /><Tube c="#d9a63a" m="metal" s={[0.05, 0.34, 0.05]} rotation={[0, 0, Math.PI / 2]} position={[x, 1.12, 0.61]} /></group>)}<Round c="#ffffff" m="gloss" s={[4.75, 0.1, 1.3]} r={0.03} position={[0, 1.4, 0]} /></Touch>
      <Touch w="sink" dot={[-1.5, 2.4, 0]}><Round c="#aeb6c0" m="metal" s={[1.05, 0.05, 0.74]} r={0.02} position={[-1.5, 1.445, 0.02]} /><Round c="#59616c" m="metal" s={[0.88, 0.03, 0.58]} r={0.014} position={[-1.5, 1.462, 0.02]} /><Tube c="#c3cad3" m="metal" s={[0.08, 0.6, 0.08]} position={[-1.5, 1.74, 0.42]} /><Tube c="#c3cad3" m="metal" s={[0.08, 0.42, 0.08]} position={[-1.5, 2.02, 0.24]} rotation={[Math.PI / 2, 0, 0]} /><Tube c="#c3cad3" m="metal" s={[0.08, 0.14, 0.08]} position={[-1.5, 1.97, 0.06]} />{tap && <><Tube c="#d9f0fb" opacity={0.55} s={[0.055, 0.46, 0.055]} position={[-1.5, 1.7, 0.06]} /><Steam on position={[-1.5, 1.5, 0.05]} n={5} s={0.3} h={0.3} /></>}</Touch>
      <Touch w="plate" dot={[-0.72, 2.2, 0.2]}><group position={[-0.72, 1.46, 0.3]}><Box c="#a86f3a" m="wood" s={[0.5, 0.05, 0.36]} position={[0, 0.02, 0]} />{[-0.15, -0.05, 0.05, 0.15].map((x) => <Tube key={x} c="#fbf8f1" m="gloss" s={[0.5, 0.03, 0.5]} rotation={[0, 0, Math.PI / 2 - 0.12]} position={[x, 0.27, 0]} />)}</group></Touch>
      <Touch w="cup" dot={[-0.72, 1.95, -0.35]}>{[["#4fa8ff", -0.86], ["#ff8f52", -0.56]].map(([c, x]) => <group key={c} position={[x as number, 1.45, -0.34]}><Tube c={c as string} m="gloss" s={[0.22, 0.24, 0.22]} position={[0, 0.12, 0]} /><Tube c="#f3ede2" m="matte" s={[0.18, 0.01, 0.18]} position={[0, 0.242, 0]} /></group>)}</Touch>
      <Flame on={fry.length > 0} x={PAN} /><Flame on={boil.length > 0} x={POT} />
      <Touch w="pan"><group position={[PAN, 1.52, 0]}><Tube c="#2b2d33" m="metal" s={[0.86, 0.12, 0.86]} position={[0, 0.06, 0]} /><Tube c="#17181c" m="gloss" s={[0.76, 0.02, 0.76]} position={[0, 0.116, 0]} /><Round c="#1d1e22" m="matte" s={[0.09, 0.06, 0.7]} r={0.025} position={[0.12, 0.09, -0.72]} rotation={[0, -0.16, 0]} /></group></Touch>
      {fry.map((f, i) => <group key={f.w} position={[PAN + (i - (fry.length - 1) / 2) * 0.34, 1.65, 0]} scale={fry.length > 1 ? 0.72 : 0.95}><Food w={f.w} cooked={f.done || f.w === "egg"} /></group>)}
      <group position={[POT, 1.5, 0]}><Tube c="#ff5f57" m="gloss" s={[0.74, 0.46, 0.74]} position={[0, 0.23, 0]} /><Tube c="#2b1d18" m="matte" s={[0.66, 0.02, 0.66]} position={[0, 0.455, 0]} />{boil[0] && <Tube c={{ soup: "#d9722a", rice: "#fbfaf5", tea: "#a5541e", coffee: "#3f2415" }[boil[0].w] ?? "#cfeaf7"} m="gloss" s={[0.64, 0.02, 0.64]} position={[0, 0.462, 0]} />}{[-1, 1].map((d) => <Round key={d} c="#d93f3a" m="gloss" s={[0.12, 0.05, 0.22]} r={0.02} position={[d * 0.42, 0.34, 0]} />)}</group>
      <Steam on={fry.length > 0} position={[PAN, 1.75, 0]} s={0.62} h={1.3} /><Steam on={boil.length > 0} position={[POT, 2, 0]} s={0.66} h={1.5} n={9} />
    </group>
  );
}
export const Step = () => <group><Round c="#ffd9a0" s={[STEP[2] - STEP[0], STEP_H, STEP[3] - STEP[1]]} r={0.03} position={[(STEP[0] + STEP[2]) / 2, STEP_H / 2, (STEP[1] + STEP[3]) / 2]} /><Round c="#ffd9a0" s={[0.55, STEP_H / 2, STEP[3] - STEP[1]]} r={0.03} position={[STEP[0] - 0.275, STEP_H / 4, (STEP[1] + STEP[3]) / 2]} /></group>;
const SHELVES: [number, string[]][] = [[0.36, ["milk", "juice", "water"]], [0.98, ["apple", "orange", "banana", "tomato", "cheese"]], [1.52, ["egg", "bread", "cake"]], [2.02, ["fish", "chicken", "meat"]]];
/** Tủ lạnh: vỏ rỗng, kệ kính, đèn trong tủ, mọi món Lucy lấy được. */
export function Fridge({ open }: { open: boolean }) {
  const W = 1.7, H = 2.75, D = 1.2, c = "#ffb8ce", inside = "#f7fafb", [seen, setSeen] = useState(open);
  useEffect(() => { if (open) { setSeen(true); return; } const id = setTimeout(() => setSeen(false), 900); return () => clearTimeout(id); }, [open]);
  const slab = (s: V3, p: V3, k = inside, m: Kind = "gloss") => <Round key={`${s}${p}`} c={k} m={m} s={s} r={0.03} position={p} />;
  return (
    <Touch w="refrigerator" dot={3.2}>
      {slab([W, H, 0.08], [0, H / 2, -D / 2 + 0.04], c)}{slab([0.08, H, D], [-W / 2 + 0.04, H / 2, 0], c)}{slab([0.08, H, D], [W / 2 - 0.04, H / 2, 0], c)}{slab([W, 0.1, D], [0, H - 0.05, 0], c)}{slab([W, 0.3, D], [0, 0.15, 0], c)}
      {seen && <group>{slab([W - 0.16, H - 0.4, 0.02], [0, H / 2 + 0.1, -D / 2 + 0.09])}
        {SHELVES.map(([y, ws]) => <group key={y}><Box c="#cfe6f0" opacity={0.55} s={[W - 0.18, 0.03, D - 0.22]} position={[0, y - 0.02, 0]} />{ws.map((w, i) => <group key={w} position={[(i - (ws.length - 1) / 2) * (1.38 / ws.length), y, 0.12]} scale={ws.length > 3 ? 0.84 : 1}><Touch w={w}><Packed w={w} /></Touch></group>)}</group>)}</group>}
      <Swing open={open} by={[0, -2.05, 0]} position={[-W / 2, 0, D / 2]}><group position={[W / 2, H / 2, 0.06]}>{slab([W, H, 0.12], [0, 0, 0], c)}<Round c="#aeb6c0" m="metal" s={[0.06, 0.9, 0.08]} r={0.025} position={[W / 2 - 0.16, 0.1, 0.12]} />{open && [-0.55, 0.05, 0.65].map((y) => <Round key={y} c="#dbe7ec" m="gloss" s={[W - 0.3, 0.2, 0.16]} r={0.02} position={[0, y, -0.12]} />)}</group></Swing>
    </Touch>
  );
}

/* ---------- phòng tắm ---------- */
const WATER = new THREE.MeshPhysicalMaterial({ color: "#a9dbe8", roughness: 0.06, transparent: true, opacity: 0.72, clearcoat: 1 });
export function Bath({ on }: { on: boolean }) {
  const foam = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { foam.current?.children.forEach((o, i) => { o.position.y = 1.03 + Math.sin(clock.elapsedTime * 1.4 + i * 1.3) * 0.02; }); });
  const wall = "#f4f1ea";
  return (
    <group>
      <Touch w="bath" dot={[0, 2.1, 1.2]}>
        {/* bồn rỗng lòng: bốn thành và đáy */}
        {[-1, 1].map((d) => <Round key={d} c={wall} m="gloss" s={[0.22, 1, 3.4]} r={0.1} position={[d * 0.82, 0.62, 0]} />)}{[-1, 1].map((d) => <Round key={d} c={wall} m="gloss" s={[1.86, 1, 0.22]} r={0.1} position={[0, 0.62, d * 1.6]} />)}<Round c={wall} m="gloss" s={[1.7, 0.2, 3.2]} r={0.08} position={[0, 0.24, 0]} />{[[-0.7, -1.4], [0.7, -1.4], [-0.7, 1.4], [0.7, 1.4]].map(([x, z]) => <Ball key={`${x}${z}`} c="#d9a63a" m="metal" s={0.24} position={[x!, 0.12, z!]} />)}
        <mesh geometry={GEO.BOX} material={WATER} scale={[1.44, 0.7, 3]} position={[0, 0.66, 0]} />
        <Tube c="#c3cad3" m="metal" s={[0.08, 0.5, 0.08]} position={[0.5, 1.3, 1.62]} /><Tube c="#c3cad3" m="metal" s={[0.08, 0.34, 0.08]} rotation={[Math.PI / 2, 0, 0]} position={[0.5, 1.54, 1.48]} />{on && <Tube c="#d9f0fb" opacity={0.5} s={[0.06, 0.5, 0.06]} position={[0.5, 1.28, 1.33]} />}
      </Touch>
      <group ref={foam}>{Array.from({ length: on ? 22 : 7 }, (_, i) => <Ball key={i} c="#fdfefe" m="gloss" s={0.2 + ((i * 7) % 5) * 0.055} position={[Math.sin(i * 2.4) * 0.52, 1.03, on ? -1.1 + ((i * 0.37) % 2.4) : 0.4 + ((i * 0.31) % 0.9)]} />)}</group>
      <Steam on={on} position={[0, 1.15, 0]} n={9} s={1.1} h={1.5} />
    </group>
  );
}
export const Basin = ({ tap, brushing }: { tap: boolean; brushing: boolean }) => (
  <group>
    <Round c="#8fd8ff" s={[0.98, 0.72, 0.86]} r={0.03} position={[0, 0.4, 0]} /><Round c="#f7f5f0" m="gloss" s={[1.1, 0.14, 0.98]} r={0.06} position={[0, 0.82, 0]} /><Ball c="#e3e7ea" m="gloss" s={[0.66, 0.05, 0.56]} position={[0.04, 0.885, 0.08]} />
    <Tube c="#c3cad3" m="metal" s={[0.07, 0.34, 0.07]} position={[0.04, 1.04, -0.34]} /><Tube c="#c3cad3" m="metal" s={[0.07, 0.3, 0.07]} rotation={[Math.PI / 2, 0, 0]} position={[0.04, 1.2, -0.21]} />{tap && <Tube c="#d9f0fb" opacity={0.55} s={[0.045, 0.3, 0.045]} position={[0.04, 1.04, -0.08]} />}
    <Touch w="soap" dot={[0.42, 1.45, 0.24]}><Round c="#e79aa8" m="gloss" s={[0.2, 0.09, 0.28]} r={0.035} position={[0.42, 0.94, 0.24]} /></Touch>
    <Touch w="toothbrush" dot={[0.42, 1.75, -0.28]}><Tube c="#cfe6ec" opacity={0.75} s={[0.17, 0.22, 0.17]} position={[0.42, 1, -0.28]} />{!brushing && <><Box c="#3d8fd6" m="gloss" s={[0.035, 0.46, 0.035]} position={[0.43, 1.18, -0.28]} rotation={[0, 0, -0.16]} /><Box c="#ffffff" m="matte" s={[0.07, 0.12, 0.05]} position={[0.46, 1.38, -0.28]} rotation={[0, 0, -0.16]} /></>}<Box c="#d8697a" m="gloss" s={[0.035, 0.42, 0.035]} position={[0.4, 1.16, -0.26]} rotation={[0.1, 0, 0.18]} /></Touch>
    <Round c="#c98a1c" m="metal" s={[0.98, 1.4, 0.06]} r={0.2} position={[0, 2.25, -0.4]} /><mesh geometry={roundGeo([0.88, 1.3, 0.07], 0.17, 4)} material={silver} position={[0, 2.25, -0.395]} />
  </group>
);
export const Towels = () => <group><Tube c="#c3cad3" m="metal" s={[0.05, 1.3, 0.05]} rotation={[0, 0, Math.PI / 2]} position={[0, 2.05, 0.12]} /><Touch w="towel" dot={2.5}><Round c="#ff9fb8" m="fabric" s={[0.86, 1.05, 0.1]} r={0.045} position={[0, 1.56, 0.12]} /><Box c="#f3ede2" m="fabric" s={[0.87, 0.1, 0.11]} position={[0, 1.24, 0.12]} /></Touch></group>;
/** Gạch men ốp tường quanh bồn tắm. */
export const Tiles = () => <Box c="#bfeeff" m="tiles" s={[0.05, 3.1, 6.6]} position={[9.58, 1.72, -0.35]} />;

/* ---------- đồ lẻ ---------- */
export const Guitar = () => <group><Tube c="#4a4d70" m="metal" s={[0.5, 0.05, 0.5]} position={[0, 0.03, 0]} /><Box c="#4a4d70" m="metal" s={[0.05, 1.1, 0.05]} position={[0, 0.55, -0.16]} /><group position={[0, 0.16, 0]} rotation={[-0.14, 0, 0]}><Ball c="#ff9a4a" m="wood" s={[0.94, 0.88, 0.24]} position={[0, 0.44, 0]} /><Ball c="#ff9a4a" m="wood" s={[0.72, 0.66, 0.24]} position={[0, 0.95, 0]} /><Tube c="#1d0f08" m="matte" s={[0.3, 0.245, 0.3]} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.72, 0]} /><Box c="#3a2114" m="wood" s={[0.32, 0.06, 0.27]} position={[0, 0.3, 0.01]} /><Box c="#4a2a18" m="wood" s={[0.14, 1.3, 0.08]} position={[0, 1.7, 0.08]} /><Box c="#4a2a18" m="wood" s={[0.24, 0.3, 0.07]} position={[0, 2.45, 0.07]} />{[-0.035, 0, 0.035].map((x) => <Box key={x} c="#e9ecf0" m="metal" s={[0.007, 2, 0.007]} position={[x, 1.3, 0.13]} />)}</group></group>;
export const Broom = () => <group rotation={[0, 0, -0.1]}><Tube c="#c98650" m="wood" s={[0.08, 2.1, 0.08]} position={[0, 1.55, 0]} /><Round c="#a86f3a" s={[0.5, 0.12, 0.16]} r={0.03} position={[0, 0.52, 0]} />{Array.from({ length: 13 }, (_, i) => <Cone key={i} c={i % 2 ? "#dcb558" : "#c99d42"} m="matte" s={[0.07, 0.5, 0.13]} rotation={[Math.PI, 0, (i - 6) * 0.03]} position={[(i - 6) * 0.036, 0.25, 0]} />)}</group>;
/** Hộp đồ chơi: mở nắp ra là thấy quà. */
export const ToyBox = ({ open }: { open: boolean }) => <Touch w="box" dot={1.5}><group>{[-1, 1].map((d) => <group key={d}><Box c="#ffb84d" s={[1.1, 0.8, 0.05]} position={[0, 0.4, d * 0.5]} /><Box c="#ffb84d" s={[0.05, 0.8, 1]} position={[d * 0.53, 0.4, 0]} /></group>)}<Box c="#ff9f45" s={[1.06, 0.04, 1]} position={[0, 0.03, 0]} />
  {([[0, 0.525, 1, 0, 0, 2.2], [0, 0.525, -1, 0, 0, -2.2]] as const).map(([, , d]) => <Swing key={d} open={open} by={[d * 2.2, 0, 0]} position={[0, 0.81, d * 0.52]}><Box c="#ffb84d" s={[1.1, 0.03, 0.52]} position={[0, 0, -d * 0.26]} /></Swing>)}
  {open && <group><Ball c="#c0392b" m="gloss" s={0.42} position={[-0.24, 0.62, 0.12]} /><mesh geometry={EGG} material={mat("#8a6242", 0, 1, "fabric")} scale={[0.24, 0.26, 0.24]} position={[0.22, 0.62, -0.05]} /><Ball c="#8a6242" m="fabric" s={0.3} position={[0.22, 0.94, -0.03]} />{[-0.1, 0.1].map((x) => <Ball key={x} c="#8a6242" m="fabric" s={0.11} position={[0.22 + x, 1.07, -0.04]} />)}{[-0.05, 0.05].map((x) => <Ball key={x} c="#17120f" m="gloss" s={0.035} position={[0.22 + x, 0.97, 0.115]} />)}<Cone c="#f0c35a" m="paint" s={[0.3, 0.5, 0.3]} position={[-0.2, 0.75, -0.28]} rotation={[0.3, 0, 0.3]} /></group>}</group></Touch>;
export const Bowed = ({ p, r = 0, shade: q = 1.2, children }: { p: readonly [number, number]; r?: number; shade?: number; children: ReactNode }) => <group position={[p[0], 0, p[1]]} rotation={[0, r, 0]}>{q > 0 && <Blob r={q} />}{children}</group>;
