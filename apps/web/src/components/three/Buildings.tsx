"use client";
import { createContext, Fragment, useContext, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { Ball, Blob, Box, Cone, Disc, Ink, Pyramid, Tube } from "./parts";

export type PlotState = "open" | "locked" | "soon";
type Tone = (c: string) => string;
const same: Tone = (c) => c;

/** Lưới cửa sổ mặt trước; số ô sáng đèn = tiến độ học của vùng. */
function Windows({ cols, rows, w, h, y, z, lit, t, x = 0 }: { cols: number; rows: number; w: number; h: number; y: number; z: number; lit: number; t: Tone; x?: number }) {
  const n = cols * rows, on = lit > 0 ? Math.max(1, Math.round(lit * n)) : 0;
  return <>{Array.from({ length: n }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    return <Box key={i} c={i < on ? "#ffd86b" : t("#35507e")} glow={i < on ? 0.75 : 0} s={[(w / cols) * 0.62, (h / rows) * 0.58, 0.08]} position={[x - w / 2 + (w / cols) * (c + 0.5), y + (h / rows) * (r + 0.5), z]} />;
  })}</>;
}
/** Độ mở cửa (0–1) của từng tòa nhà, cảnh ghi vào mỗi khung hình khi có người ra vào. */
export const DoorCtx = createContext<{ open: number } | null>(null);
function Leaf({ c, w, z }: { c: string; w: number; z: number }) {
  const ref = useRef<Group>(null), door = useContext(DoorCtx);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += (-(door?.open ?? 0) * 1.9 - ref.current.rotation.y) * Math.min(1, dt * 7); });
  return <><Box c="#ffe9a8" glow={0.55} s={[w * 0.92, 1.36, 0.04]} position={[0, 0.69, z - 0.02]} /><group ref={ref} position={[-w / 2, 0.7, z + 0.02]}><Box c={c} s={[w, 1.4, 0.1]} position={[w / 2, 0, 0]} /><Ball c="#ffd45c" s={0.13} position={[w * 0.82, 0, 0.08]} /></group></>;
}
const Door = ({ t, z, c = "#6a3f1f", w = 0.9 }: { t: Tone; z: number; c?: string; w?: number }) => <><Leaf c={t(c)} w={w} z={z} /><Box c={t("#d8dcea")} s={[w + 0.8, 0.12, 0.8]} position={[0, 0.06, z + 0.35]} /></>;
const Awning = ({ t, a, b, w, y, z }: { t: Tone; a: string; b: string; w: number; y: number; z: number }) => <group position={[0, y, z]} rotation={[0.5, 0, 0]}>{Array.from({ length: 8 }, (_, i) => <Box key={i} c={t(i % 2 ? a : b)} s={[w / 8, 0.09, 1]} position={[-w / 2 + (w / 8) * (i + 0.5), 0, 0]} />)}</group>;
const Columns = ({ t, n, w, h, z }: { t: Tone; n: number; w: number; h: number; z: number }) => <>{Array.from({ length: n }, (_, i) => <Tube key={i} c={t("#fdf6e6")} s={[0.32, h, 0.32]} position={[-w / 2 + (w / (n - 1)) * i, h / 2 + 0.3, z]} />)}</>;

type Build = (p: { t: Tone; lit: number }) => ReactNode;
const DESIGN: Record<string, Build> = {
  OFFICE: ({ t, lit }) => <><Box c={t("#4f8fd9")} s={[3, 6.2, 2.8]} position={[-0.7, 3.1, 0]} /><Box c={t("#77b2ee")} s={[1.7, 4.2, 2.6]} position={[1.6, 2.1, 0.1]} /><Windows t={t} cols={3} rows={4} w={2.7} h={4} y={1.8} z={1.43} x={-0.7} lit={lit} /><Box c={t("#2c5b9a")} s={[3.2, 0.2, 3]} position={[-0.7, 6.3, 0]} /><Tube c={t("#c7d2ea")} s={[0.08, 1.2, 0.08]} position={[-0.7, 7, 0]} /><group position={[-0.7, 0, 0]}><Door t={t} z={1.45} c="#d8efff" w={1.2} /></group></>,
  LOGISTICS: ({ t, lit }) => <><Box c={t("#e8a13a")} s={[5, 2.7, 3.4]} position={[0, 1.35, 0]} /><Box c={t("#b9721c")} s={[5.3, 0.25, 3.7]} position={[0, 2.8, 0]} /><Box c={t("#6b7694")} s={[1.8, 1.9, 0.12]} position={[-1, 0.95, 1.72]} /><Windows t={t} cols={3} rows={2} w={1.7} h={1.5} y={0.9} z={1.72} x={1.4} lit={lit} />{[[1.5, 0.4, 2.5, "#c98a4b"], [2.3, 0.4, 2.3, "#b5783c"], [1.9, 1.15, 2.4, "#d99a5b"]].map(([x, y, z, c]) => <Box key={String(x)} c={t(c as string)} s={0.75} position={[x as number, y as number, z as number]} />)}</>,
  TOEIC: ({ t, lit }) => <><Box c={t("#f1e2c4")} s={[4.6, 2.8, 2.8]} position={[0, 1.7, -0.2]} /><Box c={t("#d9c9a6")} s={[5.2, 0.3, 4]} position={[0, 0.15, 0.2]} /><Columns t={t} n={4} w={4.2} h={2.8} z={1.7} /><Box c={t("#fdf6e6")} s={[5, 0.3, 4]} position={[0, 3.25, 0.1]} /><Pyramid c={t("#c8503f")} s={[5, 1.5, 4]} position={[0, 4.15, 0.1]} /><Windows t={t} cols={3} rows={2} w={3.8} h={1.7} y={1.2} z={1.22} lit={lit} /><Tube c={t("#ffc933")} glow={0.2} s={[0.5, 0.6, 0.5]} position={[0, 5.1, 0.1]} /></>,
  AIRPORT: ({ t, lit }) => <><Box c={t("#cfd6ee")} s={[4.6, 1.9, 2.6]} position={[-0.4, 0.95, 0]} /><Box c={t("#8c74e0")} s={[4.9, 0.25, 2.9]} position={[-0.4, 2, 0]} /><Windows t={t} cols={4} rows={1} w={4} h={1} y={0.5} z={1.33} x={-0.4} lit={lit} /><Tube c={t("#e9ecf8")} s={[0.8, 4.4, 0.8]} position={[2.2, 2.2, -0.4]} /><Tube c={t("#5f4bb8")} s={[1.7, 0.9, 1.7]} position={[2.2, 4.7, -0.4]} /><group position={[-0.8, 2.85, 0]} rotation={[0, 0.6, 0.12]}><Ball c={t("#ffffff")} s={[2.4, 0.55, 0.55]} /><Box c={t("#7250ff")} s={[0.55, 0.08, 2.4]} /><Box c={t("#7250ff")} s={[0.4, 0.65, 0.08]} position={[-1, 0.35, 0]} /></group></>,
  HOTEL: ({ t, lit }) => <><Box c={t("#ff8fc4")} s={[3.8, 5, 2.8]} position={[0, 2.5, 0]} /><Box c={t("#c9508c")} s={[4.1, 0.25, 3.1]} position={[0, 5.1, 0]} /><Windows t={t} cols={4} rows={3} w={3.4} h={3} y={1.9} z={1.43} lit={lit} /><Awning t={t} a="#ffffff" b="#c9508c" w={2.2} y={1.65} z={1.85} /><Door t={t} z={1.43} />{[-0.7, 0, 0.7].map((x) => <Ball key={x} c={t("#ffd45c")} glow={0.4} s={0.4} position={[x, 5.5, 0.9]} />)}</>,
  RESTAURANT: ({ t, lit }) => <><Box c={t("#ffd9a8")} s={[4, 2.2, 3]} position={[0, 1.1, 0]} /><Pyramid c={t("#e0653a")} s={[4.8, 1.7, 3.8]} position={[0, 3.05, 0]} /><Box c={t("#9b5a3c")} s={[0.5, 1.5, 0.5]} position={[1.2, 3.5, -0.4]} /><Awning t={t} a="#ffffff" b="#e0432f" w={3.8} y={1.75} z={1.9} /><Door t={t} z={1.52} /><Windows t={t} cols={1} rows={1} w={1} h={1.1} y={0.6} z={1.52} x={-1.25} lit={lit} /><Windows t={t} cols={1} rows={1} w={1} h={1.1} y={0.6} z={1.52} x={1.25} lit={lit > 0.5 ? 1 : 0} /></>,
  SHOPPING: ({ t, lit }) => <><Box c={t("#5fd3a2")} s={[4.8, 3.2, 3]} position={[0, 1.6, 0]} /><Box c={t("#1f9467")} s={[5.1, 0.6, 3.2]} position={[0, 3.4, 0]} /><Windows t={t} cols={4} rows={1} w={4.4} h={1.1} y={2} z={1.53} lit={lit} /><Awning t={t} a="#ffffff" b="#1f9467" w={4.6} y={1.75} z={1.9} /><Door t={t} z={1.52} c="#d8fff0" w={1.4} /></>,
  HEALTH: ({ t, lit }) => <><Box c={t("#f4fbff")} s={[4.2, 3.6, 2.8]} position={[0, 1.8, 0]} /><Box c={t("#5fd7e8")} s={[4.4, 0.3, 3]} position={[0, 3.7, 0]} /><Box c={t("#23b57f")} s={[0.4, 1.2, 0.14]} position={[0, 4.6, 0.6]} /><Box c={t("#23b57f")} s={[1.2, 0.4, 0.14]} position={[0, 4.6, 0.6]} /><Windows t={t} cols={4} rows={2} w={3.8} h={1.9} y={1.6} z={1.43} lit={lit} /><Door t={t} z={1.42} c="#5fd7e8" w={1.2} /></>,
  INTERVIEW: ({ t, lit }) => <><Tube c={t("#b48cf2")} s={[4.4, 2.6, 3.6]} position={[0, 1.3, 0]} /><Ball c={t("#7d52cf")} s={[4.4, 2.4, 3.6]} position={[0, 2.6, 0]} /><Tube c={t("#ffd45c")} s={[0.12, 0.9, 0.12]} position={[0, 4.1, 0]} /><Ball c={t("#ffd45c")} glow={0.4} s={0.45} position={[0, 4.6, 0]} /><Door t={t} z={1.8} w={1.1} /><Windows t={t} cols={1} rows={1} w={1} h={1} y={0.9} z={1.62} x={-1.1} lit={lit} /><Windows t={t} cols={1} rows={1} w={1} h={1} y={0.9} z={1.62} x={1.1} lit={lit > 0.5 ? 1 : 0} /></>,
};
/** Ba địa điểm ngoài vùng học: cửa hàng, nhà Lucy (tủ đồ), khu trò chơi. */
DESIGN["@SHOP"] = ({ t }) => <><Box c={t("#ff9fc6")} s={[4.6, 2.6, 3]} position={[0, 1.3, 0]} /><Box c={t("#fff4e0")} s={[4.9, 0.3, 3.3]} position={[0, 2.7, 0]} /><Awning t={t} a="#ffffff" b="#e2447f" w={4.4} y={2} z={1.95} /><Door t={t} z={1.52} c="#d8fff0" w={1.2} /><group position={[0, 3.9, 0]}><Box c={t("#ffd45c")} glow={0.2} s={[1.5, 1.3, 0.8]} /><Tube c={t("#c98a1c")} s={[0.8, 0.16, 0.8]} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.72, 0]} /></group></>;
DESIGN["@HOUSE"] = ({ t }) => <><Tube c={t("#9a6a3f")} s={[3.4, 3.4, 3.4]} position={[0, 1.7, 0]} /><Ball c={t("#4fae63")} s={[6, 3.8, 5.4]} position={[0, 4.6, -0.2]} /><Ball c={t("#66c477")} s={[3.2, 2.4, 3]} position={[-1.6, 5.7, 0.4]} /><Door t={t} z={1.68} c="#7250ff" w={1.1} />{[-0.95, 0.95].map((x) => <Ball key={x} c="#ffd86b" glow={0.7} s={[0.62, 0.62, 0.3]} position={[x, 2.4, 1.36]} />)}</>;
DESIGN["@ARCADE"] = ({ t }) => <><Tube c={t("#7a4fe0")} s={[4.4, 2.6, 4]} position={[0, 1.3, 0]} /><Tube c={t("#ffd45c")} glow={0.25} s={[4.7, 0.25, 4.3]} position={[0, 2.7, 0]} /><Ball c={t("#7fd0ff")} s={[2.2, 2.9, 2.2]} position={[0, 4.2, 0]} />{[[0.5, 4.9, 0.75], [-0.6, 4.1, 0.85], [0.2, 3.6, 0.98]].map(([x, y, z]) => <Ball key={String(y)} c="#ffffff" s={0.4} position={[x!, y!, z!]} />)}<Door t={t} z={1.98} c="#ff5fa8" w={1.3} />{[-1.5, 1.5].map((x) => <Ball key={x} c="#ff5fa8" glow={0.8} s={0.4} position={[x, 2, 1.55]} />)}</>;

/** Vùng quản trị viên thêm sau này chưa có thiết kế riêng → ngôi nhà mặc định. */
const House: Build = ({ t, lit }) => <><Box c={t("#cdbcf5")} s={[3.6, 2.4, 3]} position={[0, 1.2, 0]} /><Pyramid c={t("#6a4fd0")} s={[4.4, 1.8, 3.8]} position={[0, 3.3, 0]} /><Door t={t} z={1.52} /><Windows t={t} cols={1} rows={1} w={1} h={1} y={0.9} z={1.52} x={-1.1} lit={lit} /></>;

/** Khóa hay chưa có bài chỉ ảnh hưởng bài học (ghi trên nhãn): phòng bên trong vẫn vào được nên nhà nào cũng là nhà thật; vùng đang mở thì sáng đèn theo tiến độ. */
export function Building({ zone, state, lit }: { zone: string; state: PlotState; lit: number }) {
  const design = Object.hasOwn(DESIGN, zone) ? DESIGN[zone]! : House;
  return (
    <Fragment>
      <Disc c={state === "open" ? "#e6d3a3" : "#cfc8a0"} s={[7.4, 1, 6.6]} position={[0, 0.025, 0.6]} />
      <Blob r={3.1} />
      <Ink w={0.07}>
        {design({ t: same, lit })}
      </Ink>
    </Fragment>
  );
}
