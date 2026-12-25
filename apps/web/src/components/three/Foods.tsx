"use client";
import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Round } from "./kit";
import { mat } from "./look";
import { Ball, Box, Cone, Tube } from "./parts";

/**
 * Đồ ăn thức uống của Lucy, đáy ở y = 0, cỡ vừa tay. `left` = phần còn lại (1 → 0): cắn tới đâu vơi tới đó.
 * Đồ uống rót ra cốc; trong tủ lạnh thì còn nguyên hộp/chai (`Packed`).
 */
type V3 = [number, number, number];
const DRINK: Record<string, { c: string; mug?: boolean }> = { milk: { c: "#fbf7ee" }, juice: { c: "#f0932b" }, water: { c: "#cfeaf7" }, tea: { c: "#a5541e", mug: true }, coffee: { c: "#3f2415", mug: true } };
export const isDrink = (w: string) => w in DRINK;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Quả tròn: chỗ đã cắn lộ ruột (phía sau-trên là phía mỏ). */
const Fruit = ({ r, skin, flesh, left, children }: { r: number; skin: string; flesh: string; left: number; children?: ReactNode }) => (
  <group position={[0, r, 0]} scale={lerp(0.68, 1, left)}><Ball c={skin} m="gloss" s={r * 2} />{left < 0.99 && <Ball c={flesh} m="matte" s={r * 1.9} position={[0, r * lerp(0.42, 0.16, left), -r * lerp(0.62, 0.24, left)]} />}{children}</group>
);
const BANANA = new THREE.TorusGeometry(0.24, 0.055, 12, 26, 2.1).rotateZ(Math.PI + 0.52);
const Glass = ({ c, left }: { c: string; left: number }) => <group><Tube c="#dff2fb" opacity={0.34} s={[0.24, 0.36, 0.24]} position={[0, 0.18, 0]} />{left > 0.03 && <Tube c={c} m="gloss" s={[0.21, 0.3 * left, 0.21]} position={[0, 0.02 + 0.15 * left, 0]} />}<Tube c="#eaf6fc" m="glass" s={[0.24, 0.02, 0.24]} position={[0, 0.01, 0]} /></group>;
const RIM = new THREE.TorusGeometry(0.5, 0.07, 10, 40).rotateX(Math.PI / 2), HANDLE = new THREE.TorusGeometry(0.075, 0.018, 10, 24);
const Mug = ({ c, left }: { c: string; left: number }) => <group><Tube c="#3f78b5" m="gloss" s={[0.27, 0.28, 0.27]} position={[0, 0.14, 0]} /><mesh geometry={HANDLE} material={mat("#3f78b5", 0, 1, "gloss")} position={[0.16, 0.14, 0]} castShadow /><mesh geometry={RIM} material={mat("#3f78b5", 0, 1, "gloss")} scale={[0.245, 0.24, 0.245]} position={[0, 0.28, 0]} /><Tube c={left > 0.05 ? c : "#2c5788"} m="gloss" s={[0.22, 0.012, 0.22]} position={[0, 0.276, 0]} /></group>;
const BOWL = new THREE.LatheGeometry([[0, 0.02], [0.11, 0.02], [0.12, 0], [0.13, 0.02], [0.21, 0.09], [0.25, 0.19], [0.235, 0.19], [0.2, 0.1], [0.12, 0.045], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
const Bowl = ({ children }: { children: ReactNode }) => <group><mesh geometry={BOWL} material={mat("#f4efe6", 0, 1, "gloss")} castShadow receiveShadow />{children}</group>;
const Grill = ({ y, w }: { y: number; w: number }) => <>{[-0.09, 0, 0.09].map((x) => <Box key={x} c="#4a2414" m="matte" s={[0.018, 0.008, w]} position={[x, y, 0]} rotation={[0, 0.5, 0]} />)}</>;
/** Miếng dẹt: ăn dần từ phía mỏ (−z). */
const Slab = ({ left, d, children }: { left: number; d: number; children: ReactNode }) => <group position={[0, 0, (d / 2) * (1 - left)]} scale={[1, 1, Math.max(0.12, left)]}>{children}</group>;

export function Food({ w, cooked = false, left = 1 }: { w: string; cooked?: boolean; left?: number }) {
  const d = DRINK[w];
  if (d) return d.mug ? <Mug c={d.c} left={left} /> : <Glass c={d.c} left={left} />;
  if (left <= 0.02 && w !== "soup" && w !== "rice") return null;
  switch (w) {
    case "apple": return <Fruit r={0.15} skin="#c22f2b" flesh="#fbf1cf" left={left}><Tube c="#5b3a20" s={[0.018, 0.09, 0.018]} position={[0, 0.17, 0]} rotation={[0, 0, 0.2]} /><Ball c="#5d9a3c" m="leaf" s={[0.12, 0.02, 0.06]} position={[0.06, 0.19, 0]} rotation={[0, 0, 0.3]} /></Fruit>;
    case "orange": return <Fruit r={0.15} skin="#ee8a1d" flesh="#ffc46b" left={left}><Ball c="#5d7a2c" m="leaf" s={[0.04, 0.02, 0.04]} position={[0, 0.147, 0]} /></Fruit>;
    case "tomato": return <Fruit r={0.14} skin="#d43a24" flesh="#f08a6a" left={left}>{[0, 1, 2, 3, 4].map((i) => <Ball key={i} c="#4f8a3a" m="leaf" s={[0.11, 0.015, 0.035]} position={[Math.cos(i * 1.257) * 0.045, 0.137, Math.sin(i * 1.257) * 0.045]} rotation={[0, -i * 1.257, -0.2]} />)}</Fruit>;
    case "banana": return <group position={[0, 0.25, 0]} scale={[1, 1, 1]}><mesh geometry={BANANA} material={mat("#f0c93a", 0, 1, "gloss")} castShadow scale={[lerp(0.55, 1, left), 1, 1]} />{left < 0.99 && <Ball c="#fbf0cc" m="matte" s={[0.13, 0.17, 0.13]} position={[lerp(0.11, 0.2, left), lerp(-0.18, -0.1, left), 0]} rotation={[0, 0, -0.5]} />}<Ball c="#6b5320" m="matte" s={0.055} position={[lerp(-0.115, -0.21, left), -0.12, 0]} /></group>;
    case "bread": return <Slab left={left} d={0.32}><Round c="#b9753a" m="matte" s={[0.34, 0.08, 0.32]} r={0.035} position={[0, 0.045, 0]} /><Round c="#f4deb3" m="matte" s={[0.29, 0.085, 0.27]} r={0.03} position={[0, 0.047, 0]} />{[[-0.07, 0.05], [0.06, -0.06], [0.02, 0.08]].map(([x, z]) => <Ball key={x} c="#e2c48e" m="matte" s={[0.035, 0.01, 0.03]} position={[x!, 0.089, z!]} />)}</Slab>;
    case "cake": return <Slab left={left} d={0.3}><Round c="#d99a55" m="matte" s={[0.3, 0.09, 0.3]} r={0.02} position={[0, 0.045, 0]} /><Round c="#fbeef0" m="matte" s={[0.31, 0.045, 0.31]} r={0.02} position={[0, 0.11, 0]} /><Round c="#d99a55" m="matte" s={[0.3, 0.08, 0.3]} r={0.02} position={[0, 0.17, 0]} /><Round c="#f7b9c6" m="gloss" s={[0.32, 0.05, 0.32]} r={0.024} position={[0, 0.225, 0]} />{[-0.09, 0.09].map((x) => <Ball key={x} c="#fff6f3" m="matte" s={0.08} position={[x, 0.27, 0]} />)}<Ball c="#c81f33" m="gloss" s={0.08} position={[0, 0.3, 0.02]} /></Slab>;
    case "cheese": return <Slab left={left} d={0.32}><Round c="#f0bf3c" m="matte" s={[0.3, 0.16, 0.32]} r={0.025} position={[0, 0.08, 0]} />{[[-0.08, 0.16, 0.06, 0.07], [0.07, 0.16, -0.05, 0.09], [0.15, 0.08, 0.06, 0.07], [-0.02, 0.16, -0.11, 0.05], [0.15, 0.1, -0.09, 0.05]].map(([x, y, z, s]) => <Ball key={`${x}${z}`} c="#cf9420" m="matte" s={s!} position={[x!, y!, z!]} />)}</Slab>;
    case "egg": return cooked ? <Slab left={left} d={0.36}><Ball c="#fdfaf2" m="gloss" s={[0.4, 0.05, 0.36]} position={[0, 0.025, 0]} /><Ball c="#f6a81c" m="gloss" s={[0.16, 0.1, 0.16]} position={[0.03, 0.045, 0.02]} /></Slab> : <Ball c="#ecd2b2" m="matte" s={[0.2, 0.26, 0.2]} position={[0, 0.13, 0]} />;
    case "fish": { const c = cooked ? "#b3702c" : "#8fa7b8"; return <Slab left={left} d={0.3}><Ball c={c} m={cooked ? "matte" : "gloss"} s={[0.48, 0.13, 0.24]} position={[0.03, 0.07, 0]} /><Ball c={cooked ? "#e2b375" : "#e4edf2"} m="matte" s={[0.4, 0.08, 0.2]} position={[0.03, 0.045, 0.02]} /><Cone c={c} m="matte" s={[0.22, 0.17, 0.04]} rotation={[Math.PI / 2, 0, -Math.PI / 2]} position={[-0.26, 0.07, 0]} /><Ball c="#171b22" m="gloss" s={0.035} position={[0.21, 0.1, 0.06]} />{cooked && <><Grill y={0.135} w={0.18} /><Tube c="#f2d33c" m="gloss" s={[0.13, 0.03, 0.13]} position={[-0.1, 0.1, 0.13]} rotation={[0.5, 0, 0]} /></>}</Slab>; }
    case "chicken": { const c = cooked ? "#b0621f" : "#eab39c"; return <group rotation={[0, 0, 0.35]} position={[-0.05, 0.03, 0]}><Tube c="#f3ead6" m="matte" s={[0.055, 0.34, 0.055]} rotation={[0, 0, Math.PI / 2]} position={[-0.16, 0.12, 0]} />{[-0.02, 0.035].map((y) => <Ball key={y} c="#f3ead6" m="matte" s={0.075} position={[-0.33, 0.112 + y, 0]} />)}<group scale={lerp(0.5, 1, left)} position={[0.08, 0.12, 0]}><Ball c={c} m={cooked ? "gloss" : "matte"} s={[0.36, 0.25, 0.24]} />{left < 0.99 && <Ball c="#f1d3ae" m="matte" s={[0.24, 0.2, 0.2]} position={[0.07, 0.04, -0.05]} />}</group></group>; }
    case "meat": return <Slab left={left} d={0.3}><Ball c={cooked ? "#6f3a20" : "#b8343a"} m={cooked ? "matte" : "gloss"} s={[0.42, 0.11, 0.3]} position={[0, 0.055, 0]} /><Ball c={cooked ? "#c79a6b" : "#f3d9d0"} m="matte" s={[0.12, 0.112, 0.24]} position={[-0.15, 0.056, 0.01]} />{cooked && <Grill y={0.11} w={0.24} />}</Slab>;
    case "rice": return <Bowl>{left > 0.05 && <Ball c="#fbfaf5" m="matte" s={[0.42, 0.24 * left + 0.05, 0.42]} position={[0, 0.15, 0]} />}{left > 0.05 && Array.from({ length: 16 }, (_, i) => <Ball key={i} c="#ffffff" m="matte" s={[0.05, 0.025, 0.022]} position={[Math.cos(i * 2.4) * 0.03 * Math.sqrt(i) * 1.15, 0.15 + (0.12 * left + 0.022) * Math.sqrt(1 - (i / 17) * 0.62), Math.sin(i * 2.4) * 0.03 * Math.sqrt(i) * 1.15]} rotation={[0, i * 1.7, 0]} />)}</Bowl>;
    case "soup": return <Bowl>{left > 0.05 && <><Tube c="#d9722a" m="gloss" s={[lerp(0.3, 0.45, left), 0.012, lerp(0.3, 0.45, left)]} position={[0, lerp(0.07, 0.165, left), 0]} />{[["#e2542c", 0.08, 0.05], ["#5d9a3c", -0.07, 0.07], ["#f0c44a", 0.01, -0.09], ["#5d9a3c", 0.1, -0.06]].map(([c, x, z]) => <Ball key={`${x}`} c={c as string} m="matte" s={[0.06, 0.035, 0.05]} position={[(x as number) * left, lerp(0.075, 0.17, left), (z as number) * left]} />)}</>}</Bowl>;
    default: return <Ball c="#d9a55a" m="matte" s={0.26} position={[0, 0.13, 0]} />;
  }
}
/** Món bày trong tủ lạnh. */
export function Packed({ w }: { w: string }) {
  if (w === "milk") return <group><Round c="#f7f9fb" m="matte" s={[0.22, 0.36, 0.22]} r={0.012} position={[0, 0.18, 0]} /><Box c="#3f78b5" m="matte" s={[0.224, 0.13, 0.224]} position={[0, 0.15, 0]} /><Box c="#f7f9fb" m="matte" s={[0.22, 0.17, 0.03]} position={[0, 0.41, 0.045]} rotation={[-0.62, 0, 0]} /><Box c="#f7f9fb" m="matte" s={[0.22, 0.17, 0.03]} position={[0, 0.41, -0.045]} rotation={[0.62, 0, 0]} /></group>;
  if (w === "juice" || w === "water") return <group><Tube c={w === "juice" ? "#f0932b" : "#bfe4f4"} m="gloss" {...(w === "water" ? { opacity: 0.7 } : {})} s={[0.19, 0.34, 0.19]} position={[0, 0.17, 0]} /><Cone c={w === "juice" ? "#f0932b" : "#d9f0fa"} m="gloss" s={[0.18, 0.13, 0.18]} position={[0, 0.39, 0]} /><Tube c={w === "juice" ? "#3f8a3a" : "#2f6fb0"} m="gloss" s={[0.08, 0.06, 0.08]} position={[0, 0.45, 0]} /><Tube c="#fdf8ea" m="matte" s={[0.195, 0.12, 0.195]} position={[0, 0.17, 0]} /></group>;
  if (w === "egg") return <group>{[[-0.11, -0.06], [0.11, -0.06], [0, -0.06], [-0.11, 0.08], [0, 0.08], [0.11, 0.08]].map(([x, z]) => <Ball key={`${x}${z}`} c="#ecd2b2" m="matte" s={[0.1, 0.13, 0.1]} position={[x!, 0.09, z!]} />)}<Round c="#b9b2a4" m="matte" s={[0.36, 0.07, 0.26]} r={0.02} position={[0, 0.035, 0.01]} /></group>;
  return <Food w={w} />;
}
export const Dish = () => <group><Tube c="#fbf8f1" m="gloss" s={[0.62, 0.03, 0.62]} position={[0, 0.015, 0]} /><mesh geometry={RIM} material={mat("#7f9fc4", 0, 1, "gloss")} scale={[0.6, 0.3, 0.6]} position={[0, 0.032, 0]} /></group>;
/** Có cần đĩa không (cốc và bát tự đứng). */
export const onDish = (w: string) => !isDrink(w) && w !== "soup" && w !== "rice";
/** Miếng nhỏ trên nĩa/thìa khi ăn ở bàn. */
const BITE_C: Record<string, string> = { apple: "#fbf1cf", orange: "#ffc46b", tomato: "#e2614a", banana: "#fbf0cc", bread: "#f4deb3", cake: "#f7b9c6", cheese: "#f0bf3c", egg: "#f6a81c", fish: "#e2b375", chicken: "#d99a5a", meat: "#7f4527", rice: "#fbfaf5", soup: "#d9722a" };
export const Morsel = ({ w, full }: { w: string; full: boolean }) => <group rotation={[0.5, 0, 0]}><Round c="#cfd4dc" m="metal" s={[0.028, 0.02, 0.34]} r={0.008} position={[0, 0, 0.1]} />{w === "soup" || w === "rice" ? <Ball c="#cfd4dc" m="metal" s={[0.1, 0.035, 0.14]} position={[0, -0.005, -0.13]} /> : [-0.026, 0, 0.026].map((x) => <Box key={x} c="#cfd4dc" m="metal" s={[0.009, 0.009, 0.13]} position={[x, 0.002, -0.13]} />)}{full && <Ball c={BITE_C[w] ?? "#e2b375"} m="matte" s={[0.1, 0.065, 0.1]} position={[0, 0.03, -0.14]} />}</group>;

/* ---------- khói, hơi nước ---------- */
let puff: THREE.Texture | null = null;
const puffMap = () => {
  if (puff) return puff;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.5, "rgba(255,255,255,.32)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (puff = new THREE.CanvasTexture(c));
};
/** Hơi bốc lên; `on` tắt thì tan dần. */
export function Steam({ on, position, n = 7, s = 0.5, h = 1.1, c = "#ffffff" }: { on: boolean; position: V3; n?: number; s?: number; h?: number; c?: string }) {
  const g = useRef<THREE.Group>(null), k = useRef(0), mats = useMemo(() => Array.from({ length: n }, () => new THREE.SpriteMaterial({ map: puffMap(), color: c, transparent: true, opacity: 0, depthWrite: false })), [n, c]);
  useFrame(({ clock }, dt) => {
    k.current += ((on ? 1 : 0) - k.current) * Math.min(1, dt * 2.5); if (!g.current) return;
    g.current.visible = k.current > 0.02; if (!g.current.visible) return;
    g.current.children.forEach((o, i) => { const q = (clock.elapsedTime * 0.42 + i / n) % 1; o.position.set(Math.sin(i * 2.1 + q * 4) * 0.09 * (1 + q), q * h, Math.cos(i * 1.7 + q * 3) * 0.06); o.scale.setScalar(s * (0.45 + q * 0.9)); mats[i]!.opacity = k.current * 0.34 * Math.sin(Math.PI * Math.min(1, q * 1.15)); });
  });
  return <group ref={g} position={position} visible={false}>{mats.map((m, i) => <sprite key={i} material={m} raycast={() => null} />)}</group>;
}
