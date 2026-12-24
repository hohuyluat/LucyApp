"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, type Group } from "three";
import type { WornItem } from "@/components/ui/Mascot";
import { markView3DFailed } from "@/lib/view3d";
import { Building } from "./Buildings";
import { Clouds, Island, Motes, Party, SkyIslands } from "./Env";
import { skyAt } from "./layout";
import { Owl, Pet, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, Disc, Ink, Lights, PerfGuard, startDpr, Tube } from "./parts";

export type ShowTheme = "shop" | "house" | "arcade";

function Rack() {
  return <Ink>
    {[-3.3, 3.3].map((x) => <group key={x} position={[x, 0, -1.6]} rotation={[0, x > 0 ? -0.5 : 0.5, 0]}>
      <Box c="#b9824f" s={[2.2, 0.16, 0.8]} position={[0, 0.7, 0]} /><Box c="#b9824f" s={[2.2, 0.16, 0.8]} position={[0, 1.7, 0]} />{[-1, 1].map((d) => <Box key={d} c="#8a5a34" s={[0.16, 2.5, 0.8]} position={[d, 1.25, 0]} />)}
      <Ball c="#3aa6e8" s={0.6} position={[-0.5, 1.02, 0]} /><Cone c="#ffc22e" s={[0.5, 0.7, 0.5]} position={[0.35, 1.13, 0]} /><Tube c="#e0314b" s={[0.7, 0.24, 0.7]} position={[-0.4, 1.92, 0]} /><Ball c="#43c97a" s={0.55} position={[0.45, 2.05, 0]} />
    </group>)}
  </Ink>;
}
function Eggs() {
  return <Ink>{["#ff8fb8", "#7fd0ff", "#ffd45c", "#a6e86a"].map((c, i) => <group key={c} position={[(i - 1.5) * 1.9, 0, -2.2 - (i % 2) * 0.7]}><Tube c="#d9b46a" s={[1.3, 0.3, 1.3]} position={[0, 0.15, 0]} /><Ball c={c} s={[1.1, 1.45, 1.1]} position={[0, 0.95, 0]} /><Ball c="#ffffff" s={0.28} position={[0.2, 1.1, 0.42]} /><Ball c="#ffffff" s={0.2} position={[-0.25, 0.8, 0.44]} /></group>)}</Ink>;
}

function Turntable({ theme, items, spin, cheer }: { theme: ShowTheme; items: WornItem[]; spin: React.RefObject<{ v: number; hold: boolean }>; cheer: number }) {
  const table = useRef<Group>(null), hop = useRef(0), fire = useRef(0), first = useRef(true);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" });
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
      <Island r={9} />
      <Disc c="#ead9ae" s={7} position={[0, 0.004, 0]} />
      <Ink w={0.06}><Tube c="#7250ff" s={[3.5, 0.3, 3.5]} position={[0, 0.15, 0]} /><Tube c="#c79bff" glow={0.2} s={[3.1, 0.12, 3.1]} position={[0, 0.34, 0]} /></Ink>
      <group ref={table}><Blob r={0.8} /><Owl motion={motion} items={items} /><group position={[1.15, 0, 0.25]}><Pet items={items} /></group></group>
      <group position={[0, 1.4, 0]}><Party fire={fire} /></group>
      {theme === "shop" ? <Rack /> : theme === "arcade" ? <Eggs /> : null}
      <group position={[0, 0, -7]}><Building zone={theme === "shop" ? "@SHOP" : theme === "arcade" ? "@ARCADE" : "@HOUSE"} state="open" lit={1} /></group>
    </group>
  );
}

/** Sân khấu 3D cho cửa hàng, tủ đồ, khu trò chơi và hồ sơ: Lucy đứng trên bàn xoay, kéo để ngắm; đổi `items` là đổi đồ ngay (thử đồ chỉ ở máy người chơi). */
export default function Showroom({ theme, items, cheer = 0 }: { theme: ShowTheme; items: WornItem[]; cheer?: number }) {
  const sky = useMemo(() => skyAt(new Date().getHours()), []);
  const spin = useRef({ v: 0.35, hold: false }), x = useRef(0);
  const [grab, setGrab] = useState(false);
  const end = () => { spin.current.hold = false; setGrab(false); };
  return (
    <div className="stage3d" style={{ cursor: grab ? "grabbing" : "grab", touchAction: "pan-y" }} aria-hidden
      onPointerDown={(e) => { x.current = e.clientX; spin.current = { v: 0, hold: true }; setGrab(true); }}
      onPointerMove={(e) => { if (!spin.current.hold) return; spin.current.v += (e.clientX - x.current) * 0.012; x.current = e.clientX; }}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
      <Canvas flat dpr={startDpr()} camera={{ fov: 40, near: 0.3, far: 130, position: [0, 2.9, 8.6] }} gl={{ antialias: true }}>
        <color attach="background" args={[sky.sky]} />
        <fog attach="fog" args={[sky.sky, 40, 110]} />
        <Lights sky={sky.light} ground={sky.ground} sun={sky.sun} power={sky.power} />
        <Turntable theme={theme} items={items} spin={spin} cheer={cheer} />
        <Clouds night={sky.night} y={9} /><SkyIslands night={sky.night} /><Motes n={24} r={8} color={sky.night ? "#d8ff9a" : "#fffbe0"} />
        <PerfGuard />
        <ContextGuard onLost={markView3DFailed} />
      </Canvas>
    </div>
  );
}
