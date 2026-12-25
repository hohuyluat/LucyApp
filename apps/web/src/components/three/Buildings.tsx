"use client";
import { createContext, Fragment, useContext, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Steam } from "./Foods";
import { Glow } from "./kit";
import { cardMat, Bushes, crown, limb, Many } from "./Nature";
import { Ball, Blob, Box, mat, Tube } from "./parts";
import { gable, ribbed, Solid, turned, vault, type Part, type V3 } from "./Solid";

export type PlotState = "open" | "locked" | "soon";

/* ---------- chi tiết dùng chung ---------- */
const frames = new Map<string, THREE.BufferGeometry>();
/** Khung cửa sổ: viền, song giữa và bệ, gộp một khối. */
function frameGeo(w: number, h: number, bars: number) {
  const k = `${w}|${h}|${bars}`; let g = frames.get(k);
  if (g) return g;
  const t = 0.06, b = (x: number, y: number, a: number, c: number, d = 0.1, z = 0) => new THREE.BoxGeometry(a, c, d).translate(x, y, z);
  const list = [b(0, h / 2, w + t, t), b(0, -h / 2, w + t, t), b(-w / 2, 0, t, h), b(w / 2, 0, t, h), b(0, -h / 2 - 0.06, w + 0.2, 0.07, 0.2, 0.04), ...Array.from({ length: bars }, (_, i) => b(-w / 2 + (w / (bars + 1)) * (i + 1), 0, 0.035, h, 0.07)), b(0, h * 0.14, w, 0.035, 0.07)];
  frames.set(k, (g = mergeGeometries(list)!)); return g;
}
const PANE = new THREE.PlaneGeometry(1, 1);
/** Lưới cửa sổ kính mặt trước; số ô sáng đèn = tiến độ học của vùng (ban đêm sáng nhiều hơn). */
function Windows({ cols, rows, w, h, y, z, lit, x = 0, fw = 0.62, fh = 0.62, bars = 1, frame = "#efe9dc" }: { cols: number; rows: number; w: number; h: number; y: number; z: number; lit: number; x?: number; fw?: number; fh?: number; bars?: number; frame?: string }) {
  const n = cols * rows, on = lit > 0 ? Math.max(1, Math.round(lit * n)) : 0, a = Math.round((w / cols) * fw * 100) / 100, b = Math.round((h / rows) * fh * 100) / 100;
  const at = useMemo(() => Array.from({ length: n }, (_, i) => ({ p: [x - w / 2 + (w / cols) * ((i % cols) + 0.5), y + (h / rows) * (Math.floor(i / cols) + 0.5), z + 0.02] as V3, s: 1 })), [n, cols, rows, w, h, x, y, z]);
  // sáng rải rác chứ không lần lượt từng ô: 7 và n nguyên tố cùng nhau nên mỗi ô trúng một lần
  const lights = useMemo(() => { const step = n % 7 ? 7 : 5, s = new Set(Array.from({ length: on }, (_, i) => (i * step) % n)); const g = at.map((q, i) => ({ p: [q.p[0], q.p[1], q.p[2] + 0.005] as V3, s: [a, b, 1] as V3, on: s.has(i) })); return { on: g.filter((q) => q.on), off: g.filter((q) => !q.on) }; }, [at, on, n, a, b]);
  return <><Many geo={frameGeo(a, b, bars)} m={mat(frame, 0, 1, "enamel")} at={at} cast={false} /><Many geo={PANE} m={mat("#33505f", 0, 1, "gloss")} at={lights.off} cast={false} /><Many geo={PANE} m={mat("#ffcb7d", 0.85)} at={lights.on} cast={false} /></>;
}
/** Độ mở cửa (0–1) của từng tòa nhà, cảnh ghi vào mỗi khung hình khi có người ra vào. */
export const DoorCtx = createContext<{ open: number } | null>(null);
/** Cửa ra vào: khung, cánh gỗ pa-nô hoặc cửa kính; mở ra thấy ánh đèn bên trong. */
function Door({ z, c = "#6b4630", w = 0.95, h = 1.5, glass = false, step = true }: { z: number; c?: string; w?: number; h?: number; glass?: boolean; step?: boolean }) {
  const ref = useRef<THREE.Group>(null), door = useContext(DoorCtx);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += (-(door?.open ?? 0) * 1.9 - ref.current.rotation.y) * Math.min(1, dt * 7); });
  return (
    <group position={[0, 0, z]}>
      <Box c="#ffdca0" glow={0.5} s={[w * 0.94, h - 0.04, 0.03]} position={[0, h / 2, -0.01]} />
      <Solid id={`doorframe${w}${h}${step}`} parts={() => [{ c: "#ece4d4", m: "enamel", s: [0.1, h + 0.08, 0.2], p: [-w / 2 - 0.05, h / 2, 0.03] }, { c: "#ece4d4", m: "enamel", s: [0.1, h + 0.08, 0.2], p: [w / 2 + 0.05, h / 2, 0.03] }, { c: "#ece4d4", m: "enamel", s: [w + 0.3, 0.12, 0.24], p: [0, h + 0.08, 0.04] }, ...(step ? [{ c: "#b3aa9b", m: "slab", s: [w + 0.8, 0.12, 0.8], p: [0, 0.05, 0.42] } as Part, { c: "#a39a8b", m: "slab", s: [w + 1.2, 0.07, 1.2], p: [0, 0.02, 0.56] } as Part] : [])]} />
      <group ref={ref} position={[-w / 2, 0, 0.05]}><group position={[w / 2, 0, 0]}>
        {glass ? <><Box c="#9fc3cf" m="gloss" s={[w - 0.06, h - 0.06, 0.03]} position={[0, h / 2, 0]} /><Solid id={`glassdoor${w}${h}${c}`} parts={() => [[-1, 0], [1, 0]].map(([d]): Part => ({ c, m: "metal", s: [0.07, h - 0.02, 0.07], p: [d! * (w / 2 - 0.035), h / 2, 0] })).concat([{ c, m: "metal", s: [w, 0.07, 0.07], p: [0, h - 0.04, 0] }, { c, m: "metal", s: [w, 0.14, 0.07], p: [0, 0.07, 0] }, { c: "#d8d3c6", m: "metal", s: [0.05, 0.4, 0.06], p: [w / 2 - 0.14, h * 0.5, 0.06] }])} /></>
          : <><Solid id={`wooddoor${w}${h}${c}`} parts={() => [{ c, m: "wood", s: [w - 0.03, h - 0.03, 0.07], p: [0, h / 2, 0] }, ...[-1, 1].flatMap((d): Part[] => [{ c, m: "wood", s: [w * 0.34, h * 0.36, 0.1], p: [d * w * 0.22, h * 0.27, 0] }, { c, m: "wood", s: [w * 0.34, h * 0.36, 0.1], p: [d * w * 0.22, h * 0.7, 0] }])]} /><Ball c="#d9a63a" m="metal" s={0.09} position={[w / 2 - 0.12, h * 0.48, 0.08]} /></>}
      </group></group>
    </group>
  );
}
/** Mái hiên vải sọc có diềm rủ. */
const Awning = ({ a = "#f4efe4", b, w, y, z, d = 1 }: { a?: string; b: string; w: number; y: number; z: number; d?: number }) => { const n = Math.max(6, Math.round(w * 2.2)); return <Solid id={`awning${a}${b}${w}${d}`} position={[0, y, z]} parts={() => Array.from({ length: n }, (_, i) => i).flatMap((i): Part[] => { const c = i % 2 ? a : b, x = -w / 2 + (w / n) * (i + 0.5); return [{ c, m: "fabric", s: [w / n, 0.05, d], p: [x, 0, 0], r: [0.42, 0, 0] }, { c, m: "fabric", s: [w / n, 0.2, 0.04], p: [x, -d * 0.2 - 0.1, d * 0.455] }]; }).concat([-1, 1].map((k): Part => ({ c: "#4a4f57", m: "metal", s: [0.04, 0.04, d * 0.95], p: [k * (w / 2 - 0.03), -0.06, 0], r: [0.42, 0, 0] })))} />; };
const signs = new Map<string, THREE.MeshStandardMaterial>();
/** Biển hiệu tiếng Anh: chữ sáng trên nền sẫm, ban đêm có đèn. */
export function Sign({ text, w = 2.4, h = 0.46, bg = "#2b3138", fg = "#f6efdf", position, night, neon, tall }: { /** xếp chữ dọc */ tall?: boolean; text: string; w?: number; h?: number; bg?: string; fg?: string; position: V3; night: boolean; neon?: boolean }) {
  const m = useMemo(() => {
    const k = `${text}${bg}${fg}${w}${h}`; let s = signs.get(k);
    if (!s) {
      const c = document.createElement("canvas"); c.width = tall ? 256 : 1024; c.height = Math.round((c.width * h) / w); const g = c.getContext("2d")!, W = c.width, H = c.height, e = Math.min(W, H); g.fillStyle = `#${mat(bg).color.getHexString()}`; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.globalAlpha = 0.45; g.lineWidth = e * 0.025; g.strokeRect(e * 0.09, e * 0.09, W - e * 0.18, H - e * 0.18); g.globalAlpha = 1;
      let px = tall ? Math.min(W * 0.72, (H / text.length) * 0.9) : H * 0.62; const sp = [...text].join("\u200a"); do { g.font = `700 ${px}px "Nunito Variable", system-ui, sans-serif`; px -= 3; } while (!tall && g.measureText(sp).width > 900); g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; if (tall) [...text].forEach((l, i) => g.fillText(l, W / 2, H * 0.06 + ((i + 0.54) / text.length) * H * 0.88)); else g.fillText(sp, W / 2, H * 0.54);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; s = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0 }); signs.set(k, s);
    }
    return s;
  }, [text, bg, fg, w, h]);
  m.emissiveIntensity = night ? 0.9 : neon ? 0.45 : 0.08;
  return <group position={position}><Box c="#5b4636" m="wood" s={[w + 0.1, h + 0.1, 0.09]} position={[0, 0, -0.05]} /><mesh geometry={PANE} material={m} scale={[w, h, 1]} position={[0, 0, 0.004]} /></group>;
}
/** Đèn tường đồng hai bên cửa. */
const Sconce = ({ x, y, z, night }: { x: number; y: number; z: number; night: boolean }) => <group position={[x, y, z]}><Box c="#3a3f46" m="metal" s={[0.07, 0.26, 0.05]} /><Tube c="#ffdf9e" glow={night ? 1 : 0.35} s={[0.13, 0.2, 0.13]} position={[0, 0.02, 0.12]} />{night && <Glow c="#ffd08a" s={1.6} opacity={0.55} position={[0, 0.02, 0.2]} />}</group>;
const planter = (x: number, z: number, w = 0.9): Part[] => [{ c: "#a5694a", m: "plaster", s: [w, 0.34, 0.4], p: [x, 0.17, z] }, { c: "#5b4636", m: "dirt", s: [w - 0.1, 0.04, 0.3], p: [x, 0.35, z] }];
const Hedge = ({ at }: { at: [number, number, number][] }) => { const items = useMemo(() => at.map(([x, y, z]) => ({ p: [x, y, z] as V3, s: [0.62, 0.52, 0.5] as V3 })), []); return <Bushes at={items} />; }; // eslint-disable-line react-hooks/exhaustive-deps
/** Máy bay chở khách: thân thuôn, cánh xuôi sau, động cơ. */
export const planeParts = (tail = "#2f6fae"): Part[] => [
  { g: turned("fuse", [[0, -2.5], [0.14, -2.42], [0.33, -2.15], [0.47, -1.7], [0.5, -1.2], [0.5, 0.9], [0.44, 1.5], [0.27, 2.2], [0.1, 2.62], [0, 2.66]]), c: "#f4f5f3", m: "enamel", s: 1, r: [Math.PI / 2, 0, 0] },
  ...[-1, 1].flatMap((d): Part[] => [{ c: "#dfe3e4", m: "enamel", s: [2.5, 0.07, 0.62], p: [d * 1.52, -0.18, 0.42], r: [0, -d * 0.42, d * 0.07] }, { c: "#dfe3e4", m: "enamel", s: [0.95, 0.05, 0.36], p: [d * 0.6, 0.16, 2.3], r: [0, -d * 0.4, 0] }, { g: "TUBE", c: "#c3c8ca", m: "metal", s: [0.36, 0.72, 0.36], p: [d * 1.12, -0.42, 0.12], r: [Math.PI / 2, 0, 0] }, { g: "TUBE", c: "#33383d", m: "matte", s: [0.29, 0.74, 0.29], p: [d * 1.12, -0.42, 0.11], r: [Math.PI / 2, 0, 0] }, { c: tail, m: "enamel", s: [0.012, 0.09, 3.6], p: [d * 0.498, -0.06, -0.2] }, ...Array.from({ length: 11 }, (_, i): Part => ({ c: "#2b3b47", m: "gloss", s: [0.02, 0.11, 0.1], p: [d * 0.49, 0.12, -1.35 + i * 0.24] }))]),
  { c: tail, m: "enamel", s: [0.07, 1.02, 0.66], p: [0, 0.78, 2.3], r: [0.5, 0, 0] }, { c: "#2b3b47", m: "gloss", s: [0.5, 0.13, 0.2], p: [0, 0.23, -2.06], r: [0.5, 0, 0] },
];

/* ---------- từng tòa nhà ---------- */
type Build = (p: { lit: number; night: boolean }) => ReactNode;
const OAK = { trunk: null as THREE.BufferGeometry | null, crown: null as THREE.BufferGeometry | null };
/** Cây sồi già nơi Lucy ở. */
function Oak() {
  OAK.trunk ??= mergeGeometries([limb([[0, -0.2, 0, 2.5], [0, 0.25, 0, 1.95], [0.05, 1.2, 0, 1.68], [0, 2.6, 0, 1.55], [0, 3.5, 0, 1.35], [0.1, 4.6, 0, 0.9], [0.1, 5.8, 0, 0.4]], 18), ...([[1.9, 0.2], [-1.7, 1.1], [0.6, 2.2], [-0.4, -2], [2.1, -0.9]] as const).map(([x, z], i) => limb([[x * 0.5, 0.75, z * 0.5, 0.42], [x * 0.95, 0.2, z * 0.95, 0.26], [x * 1.35, -0.1, z * 1.35, 0.1]], 7 + (i % 2))), limb([[0.6, 3.2, 0.2, 0.62], [1.7, 4.2, 0.5, 0.4], [2.6, 4.9, 0.6, 0.15]], 9), limb([[-0.6, 3.3, 0, 0.6], [-1.7, 4.3, 0.4, 0.38], [-2.6, 5, 0.5, 0.15]], 9)])!;
  OAK.crown ??= crown([[0, 6.6, 0, 1.9], [1.9, 5.7, 0.5, 1.55], [-1.9, 5.8, 0.4, 1.6], [0.2, 5.6, -1.7, 1.5], [0.3, 5.5, 1.5, 1.25], [2.9, 5, -0.4, 1.1], [-2.9, 5.1, -0.3, 1.1]], 34, 1.05, 77);
  return <group dispose={null}><mesh geometry={OAK.trunk} material={mat("#86694c", 0, 1, "bark")} castShadow receiveShadow /><mesh geometry={OAK.crown} material={cardMat("leaf", "#7b9a4e", 0.04)} castShadow receiveShadow /></group>;
}
const DESIGN: Record<string, Build> = {
  OFFICE: ({ lit, night }) => <>
    <Solid id="OFFICE" parts={() => [
      { c: "#ffe0c2", m: "slab", s: [5.4, 0.3, 3.5], p: [0, 0.15, 0] }, { c: "#4fc3f7", m: "gloss", s: [3, 6, 2.7], p: [-0.7, 3.2, 0] }, ...Array.from({ length: 8 }, (_, i): Part => ({ c: "#ffffff", m: "enamel", s: [3.1, 0.2, 2.8], p: [-0.7, 1.72 + i * 0.64, 0] })),
      ...Array.from({ length: 7 }, (_, i): Part => ({ c: "#dff1ff", m: "metal", s: [0.05, 4.7, 0.06], p: [-2.2 + i * 0.5, 3.86, 1.39] })), ...[-1, 1].map((d): Part => ({ c: "#ffffff", m: "enamel", s: [0.16, 6.1, 2.8], p: [-0.7 + d * 1.5, 3.2, 0] })),
      { c: "#bfe6ff", m: "slab", s: [3.2, 0.3, 2.9], p: [-0.7, 6.35, 0] }, { c: "#d8ecff", m: "metal", s: [0.9, 0.45, 0.8], p: [-1.3, 6.7, -0.3] }, { c: "#d8ecff", m: "metal", s: [0.5, 0.35, 0.6], p: [-0.2, 6.65, 0.2] }, { g: "TUBE", c: "#8d94ad", m: "metal", s: [0.06, 1.6, 0.06], p: [0.3, 7.2, -0.6] },
      { c: "#ff8f7a", m: "brick", s: [1.95, 4.1, 2.6], p: [1.75, 2.2, 0] }, { c: "#fff3e0", m: "plaster", s: [2.1, 0.22, 2.75], p: [1.75, 4.3, 0] }, { c: "#fff3e0", m: "plaster", s: [2.02, 0.14, 2.68], p: [1.75, 1.5, 0] }, { c: "#ffffff", m: "enamel", s: [2, 0.12, 1], p: [-0.7, 1.64, 1.75] }, ...[-1, 1].map((d): Part => ({ g: "TUBE", c: "#dff1ff", m: "metal", s: [0.08, 1.5, 0.08], p: [-0.7 + d * 0.9, 0.9, 2.15] })), ...planter(1.75, 1.7, 1.4),
    ]} />
    <Windows cols={2} rows={3} w={1.8} h={2.7} y={1.6} z={1.3} x={1.75} fw={0.6} lit={lit} /><Windows cols={6} rows={5} w={3} h={3.2} y={1.83} z={1.345} x={-0.7} fw={0.9} fh={0.66} bars={0} frame="#dff1ff" lit={lit * 0.6} /><group position={[-0.7, 0.28, 0]}><Door z={1.38} glass c="#5fb8e8" w={1.2} h={1.25} step={false} /></group>
    <Sign text="OFFICE" w={1.7} h={0.36} bg="#2a62c4" position={[1.75, 1.36, 1.37]} night={night} /><Hedge at={[[1.4, 0.34, 1.7], [2.05, 0.34, 1.7]]} /></>,
  LOGISTICS: ({ lit, night }) => <>
    <Solid id="LOGISTICS" parts={() => [
      { c: "#ffd9b8", m: "asphalt", s: [5.4, 0.35, 3.8], p: [0, 0.17, 0] }, { g: ribbed(5, 2.5, 3.3), c: "#ffdf85", m: "enamel", s: 1, p: [0, 0.3, 0] }, { g: gable(5.05, 0.7, 3.32), c: "#ffdf85", m: "enamel", s: 1, p: [0, 2.8, 0] },
      ...[-1, 1].map((d): Part => ({ c: "#4fb5e8", m: "metal", s: [2.86, 0.1, 3.8], p: [d * 1.36, 3.2, 0], r: [0, 0, -d * 0.27] })), { c: "#ff8f3c", m: "enamel", s: [5.12, 0.26, 3.42], p: [0, 2.62, 0] },
      ...[-1.45, 0.35].flatMap((x): Part[] => [...Array.from({ length: 9 }, (_, i): Part => ({ c: "#ffffff", m: "enamel", s: [1.42, 0.17, 0.09], p: [x, 0.46 + i * 0.185, 1.7] })), { c: "#ff8f3c", m: "enamel", s: [0.12, 1.85, 0.14], p: [x - 0.77, 1.2, 1.7] }, { c: "#ff8f3c", m: "enamel", s: [0.12, 1.85, 0.14], p: [x + 0.77, 1.2, 1.7] }, { c: "#ff8f3c", m: "enamel", s: [1.66, 0.14, 0.16], p: [x, 2.14, 1.7] }, { c: "#2c2f33", m: "matte", s: [1.5, 0.22, 0.16], p: [x, 0.2, 1.9] }]),
      { c: "#ffc07a", s: [1.5, 0.1, 1.1], p: [2, 0.12, 2.35] }, ...([[1.66, 0.5, 2.45], [2.42, 0.5, 2.3], [2.02, 1.18, 2.36]] as V3[]).flatMap((p, i): Part[] => [{ c: ["#ffc27f", "#f7ab5c", "#ffd09a"][i]!, m: "card", s: 0.68, p }, { c: "#e6d4ac", m: "matte", s: [0.12, 0.69, 0.69], p }]),
    ]} />
    <Windows cols={1} rows={1} w={1.2} h={1.1} y={1.2} z={1.66} x={1.95} fw={0.7} fh={0.7} lit={lit} /><Sign text="WAREHOUSE" w={2.6} h={0.4} bg="#8a3a10" fg="#ffe9c4" position={[-0.55, 2.62, 1.75]} night={night} /></>,
  TOEIC: ({ lit, night }) => <>
    <Solid id="TOEIC" parts={() => [
      ...[0, 1, 2].map((i): Part => ({ c: "#e4dafd", m: "slab", s: [5.4 - i * 0.35, 0.14, 4.3 - i * 0.4], p: [0, 0.07 + i * 0.14, 0.2 - i * 0.05] })), { c: "#f1e8ff", m: "blocks", s: [4.5, 2.75, 2.6], p: [0, 1.75, -0.3] },
      ...[-1.95, -0.72, 0.72, 1.95].flatMap((x): Part[] => [{ g: turned("col", [[0, 0], [0.24, 0], [0.24, 0.1], [0.19, 0.14], [0.175, 0.2], [0.165, 1.2], [0.145, 2.3], [0.19, 2.38], [0.23, 2.46], [0.23, 2.56], [0, 2.56]]), c: "#ffffff", m: "plaster", s: 1, p: [x, 0.42, 1.6] }]),
      { c: "#ffffff", m: "plaster", s: [4.9, 0.42, 3.9], p: [0, 3.18, 0.05] }, { c: "#ffffff", m: "plaster", s: [5.1, 0.1, 4.1], p: [0, 3.42, 0.05] }, { g: gable(4.9, 1.05, 3.7), c: "#fff0c4", m: "plaster", s: 1, p: [0, 3.46, 0.05] },
      ...[-1, 1].map((d): Part => ({ c: "#9b7cf0", m: "roofz", s: [2.86, 0.12, 4.2], p: [d * 1.32, 4.06, 0.05], r: [0, 0, -d * 0.405] })), { c: "#7d5fe0", m: "roof", s: [0.2, 0.12, 4.2], p: [0, 4.62, 0.05] }, { g: "TUBE", c: "#d9a63a", m: "metal", s: [0.56, 0.08, 0.56], p: [0, 3.9, 1.92], r: [Math.PI / 2, 0, 0] },
    ]} />
    <group position={[0, 0.42, 0]}><Door z={1.02} w={1.05} h={1.7} c="#ff8fa8" step={false} /></group><Windows cols={2} rows={1} w={3.5} h={1.7} y={1.05} z={1.0} fw={0.36} fh={0.86} lit={lit} /><Sign text="TOEIC" w={2} h={0.32} bg="#fff0c4" fg="#5a3d22" position={[0, 3.18, 2.06]} night={night} /></>,
  AIRPORT: ({ lit, night }) => <>
    <Solid id="AIRPORT" parts={() => [
      { c: "#dcefff", m: "slab", s: [5.6, 0.2, 3.5], p: [-0.1, 0.1, 0] }, { c: "#5fd0ff", m: "gloss", s: [4.2, 1.8, 2.3], p: [-0.6, 1.1, 0] }, ...Array.from({ length: 8 }, (_, i): Part => ({ c: "#ffffff", m: "enamel", s: [0.07, 1.85, 0.08], p: [-2.7 + i * 0.6, 1.1, 1.18] })), { c: "#ffffff", m: "enamel", s: [4.3, 0.1, 2.4], p: [-0.6, 1.28, 0] },
      { g: vault(5, 0.75, 3.1), c: "#8fd8ff", m: "metal", s: 1, p: [-0.6, 2.1, 0] }, { g: vault(4.3, 0.62, 2.3), c: "#7fdcff", m: "gloss", s: 1, p: [-0.6, 2, 0] },
      { g: turned("tower", [[0, 0], [0.62, 0], [0.5, 0.5], [0.38, 1.6], [0.36, 3.6], [0.62, 4.1], [0.86, 4.25], [0.86, 4.35], [0, 4.35]]), c: "#fff3e0", m: "plaster", s: 1, p: [2.25, 0.1, -0.5] }, { g: turned("cab", [[0.72, 0], [0.92, 0.75], [0, 0.75]], 10), c: "#4fb8f0", m: "gloss", s: 1, p: [2.25, 4.45, -0.5] }, { g: turned("cabtop", [[0, 0], [1.02, 0], [1.02, 0.12], [0.5, 0.3], [0, 0.34]], 20), c: "#c9cecc", m: "metal", s: 1, p: [2.25, 5.2, -0.5] }, { g: "TUBE", c: "#8d94ad", m: "metal", s: [0.05, 0.9, 0.05], p: [2.25, 5.95, -0.5] }, { g: "BALL", c: "#d6452f", s: 0.13, p: [2.25, 6.42, -0.5], glow: 0.7 },
      { g: "TUBE", c: "#9aa0a4", m: "metal", s: [0.12, 1.4, 0.12], p: [-0.9, 3.4, 0] },
    ]} /><Solid id="PLANE" parts={() => planeParts()} position={[-0.9, 4.35, 0]} rotation={[0.16, 2.1, 0.1]} />
    <Windows cols={4} rows={1} w={2.4} h={0.55} y={1.36} z={1.15} x={-1.5} fw={0.86} fh={0.8} bars={0} frame="#ffffff" lit={lit} /><group position={[-0.6, 0.18, 0]}><Door z={1.2} glass c="#6fc8f5" w={1.1} h={1.15} step={false} /></group><Sign text="AIRPORT" w={1.9} h={0.34} bg="#2563c9" position={[-0.6, 2.04, 1.62]} night={night} /></>,
  HOTEL: ({ lit, night }) => <>
    <Solid id="HOTEL" parts={() => [
      { c: "#ffe6c9", m: "blocks", s: [4.1, 1.55, 2.95], p: [0, 0.77, 0] }, { c: "#ff9a92", m: "brick", s: [3.95, 3.7, 2.8], p: [0, 3.35, 0] }, { c: "#fff6e8", m: "plaster", s: [4.2, 0.16, 3.05], p: [0, 1.6, 0] }, { c: "#fff6e8", m: "plaster", s: [4.3, 0.24, 3.15], p: [0, 5.24, 0] }, { c: "#fff6e8", m: "plaster", s: [4.15, 0.36, 3], p: [0, 5.5, 0] },
      ...[-1, 1].flatMap((d) => Array.from({ length: 8 }, (_, i): Part => ({ c: "#fff6e8", m: "plaster", s: [i % 2 ? 0.3 : 0.44, 0.4, 0.1], p: [d * (1.98 - (i % 2 ? 0.14 : 0.21)), 1.9 + i * 0.44, 1.4] }))),
      ...[0, 1].flatMap((r) => [-1.27, -0.42, 0.42, 1.27].flatMap((x): Part[] => [{ c: "#fff6e8", m: "plaster", s: [0.72, 0.07, 0.36], p: [x, 1.86 + r * 1.12, 1.55] }, { c: "#2f3338", m: "metal", s: [0.7, 0.035, 0.035], p: [x, 2.18 + r * 1.12, 1.7] }, ...Array.from({ length: 6 }, (_, i): Part => ({ c: "#2f3338", m: "metal", s: [0.022, 0.3, 0.022], p: [x - 0.32 + i * 0.128, 2.03 + r * 1.12, 1.7] }))])),
    ]} />
    <Windows cols={4} rows={3} w={3.4} h={3.36} y={1.76} z={1.4} fw={0.6} fh={0.68} lit={lit} /><Door z={1.48} c="#ff8f5c" w={1.15} h={1.3} /><Awning b="#ff5f7f" w={2} y={1.62} z={1.98} d={1.1} /><Sconce x={-1.35} y={1.05} z={1.5} night={night} /><Sconce x={1.35} y={1.05} z={1.5} night={night} /><Sign text="HOTEL" w={2.1} h={0.44} bg="#a81f4a" fg="#ffe2a8" position={[0, 5.52, 1.54]} night={night} /></>,
  RESTAURANT: ({ lit, night }) => <>
    <Solid id="RESTAURANT" parts={() => [
      { c: "#ffd3b0", m: "blocks", s: [4.3, 0.55, 3.1], p: [0, 0.27, 0] }, { c: "#fff0c4", m: "plaster", s: [4.15, 1.8, 2.95], p: [0, 1.4, 0] }, ...[-2.02, 2.02].flatMap((x): Part[] => [{ c: "#ff9a5c", m: "wood", s: [0.16, 1.85, 0.16], p: [x, 1.4, 1.42] }]), { c: "#ff9a5c", m: "wood", s: [4.3, 0.16, 0.16], p: [0, 2.24, 1.46] },
      ...[-1, 1].map((d): Part => ({ c: "#ff6b5c", m: "roof", s: [5, 0.12, 2.3], p: [0, 2.98, d * 0.95], r: [d * 0.62, 0, 0] })), { c: "#f2503f", m: "roof", s: [5, 0.14, 0.2], p: [0, 3.62, 0] }, ...[-1, 1].map((d): Part => ({ g: gable(3, 1.15, 0.1), c: "#fff0c4", m: "plaster", s: 1, p: [d * 2.02, 2.3, 0], r: [0, Math.PI / 2, 0] })),
      { c: "#ffab7a", m: "brick", s: [0.55, 1.5, 0.55], p: [1.35, 3.7, -0.6] }, { c: "#fff3e0", m: "plaster", s: [0.68, 0.12, 0.68], p: [1.35, 4.48, -0.6] }, ...planter(-1.3, 1.72, 1.1), ...planter(1.3, 1.72, 1.1),
    ]} />
    <Awning b="#ff5f57" w={3.9} y={2.02} z={1.9} d={0.95} /><Door z={1.5} c="#4fc4a4" /><Windows cols={1} rows={1} w={1.05} h={1.1} y={0.72} z={1.47} x={-1.3} fw={0.86} fh={0.82} bars={2} lit={lit} /><Windows cols={1} rows={1} w={1.05} h={1.1} y={0.72} z={1.47} x={1.3} fw={0.86} fh={0.82} bars={2} lit={lit > 0.5 ? 1 : 0} />
    <Sign text="RESTAURANT" w={2.3} h={0.4} bg="#a83218" fg="#ffe2a8" position={[0, 2.62, 1.98]} night={night} /><Hedge at={[[-1.55, 0.3, 1.72], [-1.05, 0.3, 1.72], [1.05, 0.3, 1.72], [1.55, 0.3, 1.72]]} /></>,
  SHOPPING: ({ lit, night }) => <>
    <Solid id="SHOPPING" parts={() => [
      { c: "#ffe3d2", m: "slab", s: [5.2, 0.16, 3.6], p: [0, 0.08, 0] }, { c: "#ffe0ee", m: "plaster", s: [4.9, 3.3, 3], p: [0, 1.7, 0] }, { c: "#6fd8ff", m: "gloss", s: [4.4, 1.35, 0.08], p: [0, 0.86, 1.5] }, ...[-2.2, -1.47, -0.74, 0.74, 1.47, 2.2].map((x): Part => ({ c: "#ff7fae", m: "metal", s: [0.07, 1.4, 0.12], p: [x, 0.86, 1.52] })), { c: "#ff7fae", m: "metal", s: [4.5, 0.08, 0.12], p: [0, 1.55, 1.52] }, { c: "#ff7fae", m: "metal", s: [4.5, 0.12, 0.12], p: [0, 0.2, 1.52] },
      { c: "#2fc48f", m: "enamel", s: [5.05, 0.6, 3.15], p: [0, 3.5, 0] }, { c: "#ffffff", m: "plaster", s: [5.15, 0.12, 3.25], p: [0, 3.84, 0] }, { c: "#d8f5ea", m: "metal", s: [1, 0.4, 0.8], p: [1.4, 4.08, -0.4] },
      ...([["#ff6b5c", -1.85], ["#ffc23c", -1.1], ["#4fa8ff", 1.1], ["#b07cf0", 1.85]] as const).flatMap(([c, x], i): Part[] => [{ c, m: "fabric", s: [0.34, 0.5, 0.2], p: [x, 0.62 + (i % 2) * 0.06, 1.35] }, { g: "TUBE", c: "#d8d3c6", m: "metal", s: [0.05, 0.4, 0.05], p: [x, 0.32, 1.35] }]),
    ]} />
    <Windows cols={4} rows={1} w={4.3} h={1.2} y={2.02} z={1.5} fw={0.7} fh={0.7} lit={lit} /><Awning b="#35cf98" w={4.7} y={1.9} z={1.98} d={0.95} /><Door z={1.54} glass c="#ff7fae" w={1.25} h={1.38} /><Sign text="SHOPPING" w={2.5} h={0.44} bg="#0f7050" position={[0, 3.5, 1.63]} night={night} /></>,
  HEALTH: ({ lit, night }) => <>
    <Solid id="HEALTH" parts={() => [
      { c: "#dcf4ee", m: "slab", s: [4.8, 0.16, 3.4], p: [0, 0.08, 0] }, { c: "#ffffff", m: "plaster", s: [4.3, 3.5, 2.8], p: [0, 1.85, 0] }, { c: "#35cfc0", m: "enamel", s: [4.36, 0.2, 2.86], p: [0, 1.72, 0] }, { c: "#35cfc0", m: "enamel", s: [4.45, 0.26, 2.95], p: [0, 3.66, 0] }, { c: "#dff7f4", m: "metal", s: [2.2, 0.1, 1.2], p: [0, 1.58, 1.9] }, ...[-1, 1].map((d): Part => ({ g: "TUBE", c: "#dff7f4", m: "metal", s: [0.07, 1.5, 0.07], p: [d, 0.8, 2.4] })), { c: "#e9ece8", m: "enamel", s: [1.5, 1.3, 0.2], p: [0, 4.4, 0.7] },
    ]} />{[[0.32, 1], [1, 0.32]].map(([a, b]) => <Box key={a} c="#1fc47f" glow={night ? 0.9 : 0.25} s={[a!, b!, 0.08]} position={[0, 4.4, 0.82]} />)}
    <Windows cols={4} rows={1} w={3.9} h={1.2} y={2.1} z={1.4} fw={0.7} fh={0.8} lit={lit} /><Windows cols={1} rows={1} w={1} h={1} y={0.5} z={1.4} x={-1.5} fw={0.9} fh={0.85} lit={lit} /><Windows cols={1} rows={1} w={1} h={1} y={0.5} z={1.4} x={1.5} fw={0.9} fh={0.85} lit={lit > 0.5 ? 1 : 0} /><Door z={1.42} glass c="#7fdcea" w={1.2} h={1.38} /><Sign text="CLINIC" w={1.8} h={0.36} bg="#1d6b78" position={[0, 1.8, 2.52]} night={night} /></>,
  INTERVIEW: ({ lit, night }) => <>
    <Solid id="INTERVIEW" parts={() => [
      { g: "TUBE", c: "#f0dcff", m: "slab", s: [5, 0.24, 4.2], p: [0, 0.12, 0] }, { g: "TUBE", c: "#fbe4f2", m: "blocks", s: [4.3, 2.5, 3.6], p: [0, 1.45, 0] }, { g: "TUBE", c: "#ffffff", m: "plaster", s: [4.6, 0.26, 3.9], p: [0, 2.8, 0] }, { g: turned("dome", Array.from({ length: 13 }, (_, i): [number, number] => [Math.cos((i / 12) * 1.5708) * 2.1, Math.sin((i / 12) * 1.5708) * 1.55]), 36), c: "#8a6cf0", m: "metal", s: [1, 1, 0.84], p: [0, 2.9, 0] },
      { g: "TUBE", c: "#ffffff", m: "plaster", s: [0.8, 0.5, 0.7], p: [0, 4.55, 0] }, { g: "CONE", c: "#8a6cf0", m: "metal", s: [0.95, 0.5, 0.85], p: [0, 5.02, 0] }, ...[-0.95, 0.95].map((x): Part => ({ g: turned("col", [[0, 0], [0.24, 0], [0.24, 0.1], [0.19, 0.14], [0.175, 0.2], [0.165, 1.2], [0.145, 2.3], [0.19, 2.38], [0.23, 2.46], [0.23, 2.56], [0, 2.56]]), c: "#eee3cb", m: "plaster", s: [0.9, 0.82, 0.9], p: [x, 0.22, 2.2] })), { c: "#ffffff", m: "plaster", s: [2.6, 0.26, 1], p: [0, 2.44, 2] }, { g: gable(2.6, 0.55, 1), c: "#e4d6b8", m: "plaster", s: 1, p: [0, 2.57, 2] },
    ]} />
    <group position={[0, 0.2, 0]}><Door z={1.82} w={1.05} h={1.5} c="#b07cf0" step={false} /></group><Windows cols={1} rows={1} w={0.9} h={1.2} y={0.9} z={1.46} x={-1.42} fw={0.8} fh={0.9} lit={lit} /><Windows cols={1} rows={1} w={0.9} h={1.2} y={0.9} z={1.46} x={1.42} fw={0.8} fh={0.9} lit={lit > 0.5 ? 1 : 0} /><Sign text="CAREERS" w={1.8} h={0.3} bg="#6a3fc4" position={[0, 2.44, 2.56]} night={night} /></>,
};
/** Ba địa điểm ngoài vùng học: cửa hàng, nhà Lucy (tủ đồ), khu trò chơi. */
DESIGN["@SHOP"] = ({ night }) => <>
  <Solid id="@SHOP" parts={() => [
    { c: "#ffe3d2", m: "slab", s: [4.9, 0.14, 3.5], p: [0, 0.07, 0] }, { c: "#ffb0c8", m: "plaster", s: [4.6, 2.7, 3], p: [0, 1.4, 0] }, { c: "#ff6f9f", m: "wood", s: [4.7, 0.5, 0.14], p: [0, 0.35, 1.5] }, { c: "#fffaf0", m: "plaster", s: [4.9, 0.2, 3.3], p: [0, 2.82, 0] }, { c: "#fffaf0", m: "plaster", s: [4.7, 0.42, 0.24], p: [0, 3.1, 1.4] },
    ...[-1.5, 1.5].flatMap((x): Part[] => [{ c: "#8fe0ff", m: "gloss", s: [1.35, 1.15, 0.06], p: [x, 1.2, 1.5] }, { c: "#fffaf0", m: "enamel", s: [1.5, 0.09, 0.14], p: [x, 1.8, 1.53] }, { c: "#fffaf0", m: "enamel", s: [1.5, 0.09, 0.2], p: [x, 0.62, 1.55] }, { c: "#fffaf0", m: "enamel", s: [0.09, 1.25, 0.14], p: [x - 0.7, 1.2, 1.53] }, { c: "#fffaf0", m: "enamel", s: [0.09, 1.25, 0.14], p: [x + 0.7, 1.2, 1.53] }]),
    { c: "#ffc07a", m: "wood", s: [1.2, 0.08, 0.3], p: [-1.5, 0.86, 1.42] }, { c: "#ff6b5c", m: "fabric", s: [0.34, 0.3, 0.2], p: [-1.8, 1.05, 1.42] }, { c: "#ffc23c", m: "fabric", s: [0.28, 0.36, 0.2], p: [-1.35, 1.08, 1.42] }, ...planter(2, 1.95, 0.7), ...planter(-2, 1.95, 0.7),
  ]} />
  <Awning b="#ff6f9f" w={4.5} y={2.16} z={1.96} d={0.95} /><Door z={1.52} glass c="#ff8fb0" w={1.1} h={1.5} /><Sign text="SHOP" w={1.7} h={0.42} bg="#a83218" fg="#ffeccf" position={[0, 3.1, 1.56]} night={night} /><Hedge at={[[2, 0.3, 1.95], [-2, 0.3, 1.95]]} /></>;
DESIGN["@HOUSE"] = ({ night }) => <><Oak />
  <Solid id="@HOUSE" parts={() => [{ c: "#ffe0c2", m: "stone", s: [2.6, 0.12, 1.6], p: [0, 0.05, 2.5] }, { c: "#ffb070", m: "wood", s: [2, 0.1, 1.2], p: [0, 2.02, 2.05], r: [0.32, 0, 0] }, ...[-0.85, 0.85].map((x): Part => ({ c: "#ffb070", m: "wood", s: [0.1, 1.8, 0.1], p: [x, 0.92, 2.45] })), ...[-1.02, 1.02].flatMap((x): Part[] => [{ g: "TUBE", c: "#7a4f33", m: "wood", s: [0.86, 0.2, 0.86], p: [x, 2.95, 1.12], r: [Math.PI / 2, 0, x * 0.75] }]), { c: "#8a5a34", s: [0.09, 0.95, 0.09], p: [2.2, 0.47, 2.5] }, { c: "#3d6fa0", m: "enamel", s: [0.34, 0.3, 0.56], p: [2.2, 1.05, 2.5] }]} />
  {[-1.02, 1.02].map((x) => <Tube key={x} c="#ffd58a" glow={night ? 1 : 0.55} s={[0.62, 0.22, 0.62]} rotation={[Math.PI / 2, 0, x * 0.75]} position={[x, 2.95, 1.14]} />)}<Door z={1.78} c="#ff7fa0" w={1.05} h={1.55} step={false} /><Sconce x={0.78} y={1.25} z={1.82} night={night} /></>;
DESIGN["@ARCADE"] = ({ night }) => <>
  <Solid id="@ARCADE" parts={() => [
    { c: "#e0d6ff", m: "slab", s: [5, 0.14, 3.8], p: [0, 0.07, 0] }, { c: "#a47cf5", m: "brick", s: [4.6, 3, 3.3], p: [0, 1.55, 0] }, { c: "#fff0fb", m: "plaster", s: [4.8, 0.2, 3.5], p: [0, 3.12, 0] }, { c: "#4a2fa0", m: "enamel", s: [4.3, 0.75, 1], p: [0, 2.2, 1.95] }, { c: "#ffd23c", m: "metal", s: [4.36, 0.06, 1.06], p: [0, 2.6, 1.95] }, { c: "#ffd23c", m: "metal", s: [4.36, 0.06, 1.06], p: [0, 1.82, 1.95] }, { c: "#4a2fa0", m: "enamel", s: [0.9, 2.3, 0.3], p: [0, 3.9, 1.5] }, { c: "#ffd23c", m: "metal", s: [1, 0.08, 0.36], p: [0, 5.06, 1.5] },
    ...[-1.55, 1.55].flatMap((x): Part[] => [{ c: "#ffd23c", m: "metal", s: [0.9, 1.15, 0.06], p: [x, 0.98, 1.68] }, { c: x < 0 ? "#4fb8ff" : "#ff7f6b", m: "matte", s: [0.78, 1.03, 0.08], p: [x, 0.98, 1.68] }]),
  ]} />
  <Bulbs /><Door z={1.68} glass c="#8a6a3a" w={1.3} h={1.5} /><Sign text="ARCADE" w={2.7} h={0.5} bg="#241b33" fg="#ff9bd2" position={[0, 2.2, 2.47]} night={night} neon /><Sign text="GAMES" tall w={0.66} h={2.06} bg="#241b33" fg="#8fe3ff" position={[0, 3.92, 1.67]} night={night} neon /></>;
const BULB = new THREE.SphereGeometry(0.055, 8, 6);
/** Hàng bóng đèn quanh mái đón của rạp trò chơi. */
function Bulbs() { const at = useMemo(() => [...Array.from({ length: 22 }, (_, i) => ({ p: [-2.05 + i * 0.195, 1.76, 2.44] as V3, s: 1 })), ...Array.from({ length: 11 }, (_, i) => ({ p: [-0.46, 2.85 + i * 0.21, 1.68] as V3, s: 1 })), ...Array.from({ length: 11 }, (_, i) => ({ p: [0.46, 2.85 + i * 0.21, 1.68] as V3, s: 1 }))], []); return <Many geo={BULB} m={mat("#ffe2a0", 1)} at={at} cast={false} />; }

/** Vùng quản trị viên thêm sau này chưa có thiết kế riêng → ngôi nhà mặc định. */
const House: Build = ({ lit }) => <>
  <Solid id="HOUSE" parts={() => [{ c: "#a59a88", m: "blocks", s: [3.8, 0.4, 3.1], p: [0, 0.2, 0] }, { c: "#e2d8c4", m: "plaster", s: [3.6, 2.1, 2.9], p: [0, 1.4, 0] }, ...[-1, 1].map((d): Part => ({ c: "#7d5a4a", m: "roof", s: [4.3, 0.12, 2.3], p: [0, 3.02, d * 0.95], r: [d * 0.66, 0, 0] })), { c: "#6a4a3c", m: "roof", s: [4.3, 0.14, 0.2], p: [0, 3.7, 0] }, ...[-1, 1].map((d): Part => ({ g: gable(2.9, 1.2, 0.1), c: "#e2d8c4", m: "plaster", s: 1, p: [d * 1.75, 2.42, 0], r: [0, Math.PI / 2, 0] })), { c: "#9a5a44", m: "brick", s: [0.5, 1.4, 0.5], p: [1.1, 3.7, -0.6] }]} />
  <Door z={1.47} /><Windows cols={1} rows={1} w={1} h={1} y={0.9} z={1.45} x={-1.15} fw={0.85} fh={0.85} lit={lit} /><Windows cols={1} rows={1} w={1} h={1} y={0.9} z={1.45} x={1.15} fw={0.85} fh={0.85} lit={lit > 0.5 ? 1 : 0} /></>;

/** [tường, mái, cửa, tường gạch] của từng ngôi nhà ở. */
const HOMES: readonly [string, string, string, boolean?][] = [["#fff0c4", "#ff6b5c", "#4fc4a4"], ["#d2f0ff", "#4f9ff5", "#ff7f6b"], ["#ffe08a", "#ff9a4a", "#4fa8ff"], ["#ff9a8a", "#a45fd0", "#fff3d6", true], ["#dcf7c4", "#4fbf6a", "#ff8f5c"], ["#eadcff", "#9b6cf0", "#ffb84d"], ["#fff6e8", "#ff6f9f", "#35c4c8"], ["#c9f7e6", "#2fb8a4", "#ff9f7a"]];
/** Nhà ở nhỏ một hoặc hai tầng: mái ngói đầu hồi, ống khói có khói, cửa mở được, đèn sáng khi có người nhận hàng. */
export function Cottage({ i, lit, open }: { i: number; lit: boolean; open: boolean }) {
  const [wall, roof, door, brick] = HOMES[i % 8]!, two = i % 3 === 1, h = two ? 3.1 : 2.1, ctl = useMemo(() => ({ open: 0 }), []); ctl.open = open ? 1 : 0;
  return (
    <DoorCtx.Provider value={ctl}>
      <Solid id={`cottage${i % 8}${two}`} parts={() => [
        { c: "#a39a88", m: "blocks", s: [3.14, 0.4, 2.64], p: [0, 0.2, 0] }, { c: wall, m: brick ? "brick" : "plaster", s: [3, h - 0.3, 2.5], p: [0, h / 2 + 0.15, 0] }, ...[-1, 1].map((d): Part => ({ g: gable(3, 1.35, 0.1), c: wall, m: brick ? "brick" : "plaster", s: 1, p: [0, h, d * 1.2] })),
        ...[-1, 1].flatMap((d): Part[] => [{ c: roof, m: "roofz", s: [2.4, 0.1, 3.1], p: [d * 0.89, h + 0.63, 0], r: [0, 0, -d * 0.733] }, ...[-1.56, 1.56].map((z): Part => ({ c: "#ece4d4", m: "enamel", s: [2.4, 0.17, 0.06], p: [d * 0.87, h + 0.6, z], r: [0, 0, -d * 0.733] })), { c: roof, m: "roofz", s: [0.86, 0.07, 0.72], p: [d * 0.31, 1.86, 1.56], r: [0, 0, -d * 0.6] }]),
        { c: roof, m: "roof", s: [0.24, 0.12, 3.14], p: [0, h + 1.45, 0] }, { c: "#9a5a44", m: "brick", s: [0.48, 1.35, 0.48], p: [0.95, h + 1, -0.5] }, { c: "#b3aa9b", m: "slab", s: [0.6, 0.1, 0.6], p: [0.95, h + 1.7, -0.5] },
        ...(two ? [{ c: "#ece4d4", m: "enamel", s: [3.06, 0.1, 2.56], p: [0, 2.02, 0] } as Part] : []), ...planter(-1, 1.45, 0.82), ...planter(1, 1.45, 0.82), { c: "#b3a78f", m: "paving", s: [0.95, 0.05, 1.7], p: [0, 0.02, 2.4] },
      ]} />
      <Door z={1.27} c={door} w={0.8} h={1.36} /><Windows cols={1} rows={1} w={0.8} h={0.92} y={0.72} z={1.25} x={-1} fw={0.85} fh={0.85} lit={lit ? 1 : 0} /><Windows cols={1} rows={1} w={0.8} h={0.92} y={0.72} z={1.25} x={1} fw={0.85} fh={0.85} lit={lit ? 1 : 0} />
      {two && <Windows cols={2} rows={1} w={2} h={0.9} y={2.05} z={1.25} fw={0.62} fh={0.86} lit={lit ? 1 : 0} />}
      <Bushes at={GARDEN} /><Steam on position={[0.95, h + 1.85, -0.5]} n={5} s={0.55} h={1.5} c="#e6e6e8" />
    </DoorCtx.Provider>
  );
}
const GARDEN: { p: V3; s: V3 }[] = [{ p: [-1, 0.3, 1.45], s: [0.5, 0.36, 0.34] }, { p: [1, 0.3, 1.45], s: [0.5, 0.36, 0.34] }, { p: [-1.85, 0, 1], s: [0.7, 0.8, 0.7] }, { p: [1.9, 0, 0.5], s: [0.8, 0.95, 0.8] }, { p: [1.85, 0, -0.7], s: [0.62, 0.7, 0.62] }];

/** Khóa hay chưa có bài chỉ ảnh hưởng bài học (ghi trên nhãn): phòng bên trong vẫn vào được nên nhà nào cũng là nhà thật; vùng đang mở thì sáng đèn theo tiến độ. */
export function Building({ zone, state, lit, night = false }: { zone: string; state: PlotState; lit: number; night?: boolean }) {
  const design = Object.hasOwn(DESIGN, zone) ? DESIGN[zone]! : House;
  return (
    <Fragment>
      <Solid id="pad" parts={() => [{ c: "#a79c8a", m: "slab", s: [6.6, 0.1, 5.6], p: [0, 0, 0.7] }, { c: "#8b8272", m: "slab", s: [6.8, 0.06, 5.8], p: [0, -0.01, 0.7] }]} />
      <Blob r={3} />
      {design({ lit: state === "open" || night ? lit : 0, night })}
    </Fragment>
  );
}
