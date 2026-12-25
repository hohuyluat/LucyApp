"use client";
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, TorusGeometry, type Group } from "three";
import type { WornItem } from "@/components/ui/Mascot";
import { markView3DFailed } from "@/lib/view3d";
import { Building } from "./Buildings";
import { Motes, Party } from "./Env";
import { EGG, eggMat } from "./kit";
import { Blob, GEO, mat, View } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { Solid, turned, type Part } from "./Solid";
import { DaySky, useDay } from "./Weather";
import { Yard } from "./Yard";
import { Pet } from "./Wear";

export type ShowTheme = "shop" | "house" | "arcade";

/** Kệ gỗ bày hàng: mũ, khăn gấp, hộp quà, bình gốm. */
const SHELF = (): Part[] => [
  ...[-1, 1].map((d): Part => ({ c: "#7a4a2a", m: "wood", s: [0.12, 2.5, 0.8], p: [d * 1.05, 1.25, 0] })), ...[0.12, 0.92, 1.72, 2.46].map((y): Part => ({ c: "#a8693c", m: "wood", s: [2.2, 0.08, 0.8], p: [0, y, 0] })), { c: "#7a4a2a", m: "wood", s: [2.1, 2.4, 0.04], p: [0, 1.28, -0.38] }, { c: "#7a4a2a", m: "wood", s: [2.36, 0.14, 0.9], p: [0, 2.56, 0] },
  // khăn, áo gấp
  ...["#a5483f", "#d8c9a8", "#4f6f86", "#7f8f5c"].map((c, i): Part => ({ c, m: "fabric", s: [0.62, 0.11, 0.52], p: [-0.6 + (i % 2) * 0.02, 0.22 + i * 0.115, 0.05] })), ...["#e2d8c4", "#6b5a8a", "#c98a3c"].map((c, i): Part => ({ c, m: "fabric", s: [0.6, 0.11, 0.5], p: [0.14, 0.22 + i * 0.115, 0.05] })),
  { g: turned("jar", [[0, 0], [0.16, 0], [0.24, 0.14], [0.25, 0.28], [0.15, 0.42], [0.1, 0.5], [0.14, 0.56], [0.1, 0.54], [0, 0.5]]), c: "#3f7a8a", m: "gloss", s: 1, p: [0.74, 0.16, 0.05] },
  // mũ nỉ, mũ rơm
  ...[[-0.62, "#5a3f2e", "#c98a3c"], [0.62, "#d8bd84", "#a5483f"]].flatMap(([x, c, band]): Part[] => [{ g: turned("brim", [[0, 0], [0.38, 0], [0.4, 0.02], [0.38, 0.035], [0, 0.03]]), c: c as string, m: "fabric", s: 1, p: [x as number, 0.97, 0.06] }, { g: turned("felt", [[0.22, 0], [0.215, 0.12], [0.19, 0.2], [0.1, 0.23], [0, 0.21]]), c: c as string, m: "fabric", s: 1, p: [x as number, 0.99, 0.06] }, { g: "TUBE", c: band as string, m: "fabric", s: [0.455, 0.06, 0.455], p: [x as number, 1.04, 0.06] }]),
  { g: turned("glassball", [[0, 0], [0.1, 0.02], [0.17, 0.1], [0.19, 0.2], [0.16, 0.3], [0.08, 0.37], [0, 0.385]]), c: "#b8402f", m: "gloss", s: 1, p: [0, 0.96, 0.1] },
  // hộp quà
  ...[[-0.6, 0.46, "#5cc8f2", "#fff3d6"], [0.02, 0.36, "#ff6f8f", "#ffd84f"], [0.6, 0.5, "#fff0c9", "#9b7cf0"]].flatMap(([x, h, c, k]): Part[] => { const X = x as number, H = h as number; return [{ c: c as string, m: "card", s: [0.5, H, 0.46], p: [X, 1.76 + H / 2, 0.02] }, { c: k as string, m: "fabric", s: [0.09, H + 0.01, 0.475], p: [X, 1.76 + H / 2, 0.02] }, { c: k as string, m: "fabric", s: [0.515, H + 0.01, 0.09], p: [X, 1.76 + H / 2, 0.02] }, ...[-1, 1].map((d): Part => ({ g: "BALL", c: k as string, m: "fabric", s: [0.2, 0.09, 0.11], p: [X + d * 0.09, 1.8 + H, 0.02], r: [0, 0, d * -0.5] }))]; }),
];
const Rack = () => <>{[-3.4, 3.4].map((x) => <group key={x} position={[x, 0.02, -1.7]} rotation={[0, x > 0 ? -0.5 : 0.5, 0]}><Blob r={1.3} /><Solid id="shelf" parts={SHELF} /></group>)}</>;
/** Ổ rơm: các vòng rơm bện chồng nhau. */
const NEST = (): Part[] => Array.from({ length: 11 }, (_, i): Part => ({ g: new TorusGeometry(0.58 + (i % 3) * 0.07, 0.075, 6, 30), c: ["#ffd06b", "#f5b84f", "#ffe08f"][i % 3]!, m: "bark", s: 1, p: [((i * 7) % 5) * 0.012 - 0.024, 0.08 + i * 0.026, ((i * 3) % 5) * 0.012 - 0.024], r: [Math.PI / 2 + Math.sin(i * 2.1) * 0.09, Math.cos(i * 1.7) * 0.09, i] }));
const SHELLS: [string, string, string][] = [["#c9f0ff", "#4fb8f0", "#ffffff"], ["#e6d6ff", "#9b6cf0", "#ffffff"], ["#fff0b8", "#ffa93c", "#fff6dd"], ["#ffd6e4", "#ff6f9f", "#ffffff"]];
const Eggs = () => <>{SHELLS.map((c, i) => <group key={c[1]} position={[(i - 1.5) * 1.95, 0.02, -2.3 - (i % 2) * 0.7]}><Blob r={0.8} /><Solid id="nest" parts={NEST} /><mesh geometry={EGG} material={eggMat(...c)} scale={0.68} position={[0, 0.76, 0]} rotation={[0, i * 1.3, 0.1]} castShadow receiveShadow /></group>)}</>;
/** Bục đá tròn có gờ, mặt trải thảm. */
const PLINTH = (): Part[] => [{ g: turned("plinth", [[1.98, 0], [2, 0.05], [1.92, 0.1], [1.8, 0.13], [1.76, 0.28], [1.84, 0.33], [1.86, 0.38], [1.8, 0.4], [0, 0.4]], 56), c: "#fff0e0", m: "slab", s: 1 }, { g: "TUBE", c: "#ff8fb0", m: "fabric", s: [3.1, 0.03, 3.1], p: [0, 0.408, 0] }, { g: new TorusGeometry(1.55, 0.02, 8, 72).rotateX(Math.PI / 2), c: "#d9a63a", m: "metal", s: 1, p: [0, 0.42, 0] }];

function Turntable({ theme, items, spin, cheer, night, mid }: { theme: ShowTheme; items: WornItem[]; spin: React.RefObject<{ v: number; hold: boolean }>; cheer: number; night: boolean; mid: string }) {
  const table = useRef<Group>(null), hop = useRef(0), fire = useRef(0), first = useRef(true);
  const motion = useRef<Motion>({ run: 0, air: false, mood: "idle" });
  const { camera, size } = useThree();
  const key = items.map((i) => i.sku).join();
  useEffect(() => { if (first.current) { first.current = false; return; } hop.current = 1; }, [key]);
  useEffect(() => { if (cheer) fire.current++; }, [cheer]);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    // Bảng món đồ: bên phải trên máy tính, nửa dưới trên điện thoại
    const wide = size.width >= 1024;
    camera.fov = wide ? 40 : 46;
    camera.setViewOffset(size.width, size.height, wide ? size.width * 0.24 : 0, wide ? 0 : size.height * 0.27, size.width, size.height);
    camera.position.set(0, 2.9, wide ? 8.6 : 10.4); camera.lookAt(0, 1.25, 0); camera.updateProjectionMatrix();
  }, [camera, size]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), s = spin.current, t = table.current;
    if (!s.hold) s.v += (0.35 - s.v) * Math.min(1, dt * 1.5);
    hop.current = Math.max(0, hop.current - dt * 2);
    motion.current.air = hop.current > 0.05; motion.current.mood = hop.current > 0 ? "cheer" : "idle";
    if (t) { if (!s.hold) t.rotation.y += s.v * dt; else { t.rotation.y += s.v; s.v = 0; } t.position.y = 0.42 + Math.sin(Math.PI * (1 - hop.current)) * (hop.current > 0 ? 0.7 : 0); }
  });
  return (
    <group dispose={null}>
      <Yard y={-0.03} half={[5.2, 10]} night={night} mid={mid} />
      <mesh geometry={GEO.TUBE} material={mat("#ffd3c2", 0, 1, "slab")} scale={[10.4, 0.1, 10.4]} position={[0, -0.05, 0]} receiveShadow /><mesh geometry={GEO.TUBE} material={mat("#ffdcb8", 0, 1, "paving")} scale={[10, 0.12, 10]} position={[0, -0.05, 0]} receiveShadow />
      <Solid id="plinth" parts={PLINTH} />
      <group ref={table}><Blob r={0.55} /><Person motion={motion} look={hero3d()} items={items} /><group position={[0.95, 0, 0.2]}><Pet items={items} /></group></group>
      <group position={[0, 1.4, 0]}><Party fire={fire} /></group>
      {theme === "shop" ? <Rack /> : theme === "arcade" ? <Eggs /> : null}
      <group position={[0, 0, -7]}><Building zone={theme === "shop" ? "@SHOP" : theme === "arcade" ? "@ARCADE" : "@HOUSE"} state="open" lit={night ? 1 : 0.4} night={night} /></group>
    </group>
  );
}

/** Sân khấu 3D cho cửa hàng, tủ đồ, khu trò chơi và hồ sơ: Lucy đứng trên bàn xoay, kéo để ngắm; đổi `items` là đổi đồ ngay (thử đồ chỉ ở máy người chơi). */
export default function Showroom({ theme, items, cheer = 0 }: { theme: ShowTheme; items: WornItem[]; cheer?: number }) {
  const day = useDay();
  const spin = useRef({ v: 0.35, hold: false }), x = useRef(0);
  const [grab, setGrab] = useState(false);
  const end = () => { spin.current.hold = false; setGrab(false); };
  return (
    <div className="stage3d" style={{ cursor: grab ? "grabbing" : "grab", touchAction: "pan-y" }} aria-hidden
      onPointerDown={(e) => { x.current = e.clientX; spin.current = { v: 0, hold: true }; setGrab(true); }}
      onPointerMove={(e) => { if (!spin.current.hold) return; spin.current.v += (e.clientX - x.current) * 0.012; x.current = e.clientX; }}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
      <View camera={{ fov: 40, near: 0.3, far: 220, position: [0, 2.9, 8.6] }} onLost={markView3DFailed}>
        <DaySky day={day} touch={false} area={9} />
        <Turntable theme={theme} items={items} spin={spin} cheer={cheer} night={day.night} mid={day.mid} />
        {day.night && <Motes n={24} r={8} color="#d8ff9a" />}
      </View>
    </div>
  );
}
