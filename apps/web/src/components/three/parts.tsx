"use client";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree, type CanvasProps, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { grain, lowerTier, mat, useTier, type Kind } from "./look";

/**
 * Khối dựng hình dùng chung cho mọi cảnh 3D: ghép từ hình cơ bản + chất liệu ở look.ts (không tải model; GLB có texture nhúng cần nới CSP, Draco/KTX2 cần WASM).
 * Geometry/material dùng lại toàn cục; cảnh bọc `dispose={null}` để R3F không giải phóng đồ dùng chung.
 */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const BALL = new THREE.SphereGeometry(0.5, 36, 24);
// ống có mép vê: cạnh bắt sáng như đồ thật
const TUBE = new THREE.LatheGeometry([[0, -0.5], [0.465, -0.5], [0.49, -0.488], [0.5, -0.46], [0.5, 0.46], [0.49, 0.488], [0.465, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
const CONE = new THREE.ConeGeometry(0.5, 1, 32);
const PYRAMID = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).toNonIndexed(); PYRAMID.computeVertexNormals();
const DISC = new THREE.CircleGeometry(0.5, 72).rotateX(-Math.PI / 2);
export const GEO = { BOX, BALL, TUBE, CONE, PYRAMID, DISC };
export { mat } from "./look";

type V3 = [number, number, number];
interface PrimProps extends Omit<ThreeElements["mesh"], "geometry" | "material" | "scale"> { c: string; s: V3 | number; glow?: number; opacity?: number; /** chất liệu; bỏ trống = đoán theo màu */ m?: Kind }
const prim = (geometry: THREE.BufferGeometry, cast = true) => function Prim({ c, s, glow, opacity, m, children, ...rest }: PrimProps) {
  const v: V3 = typeof s === "number" ? [s, s, s] : s, solid = !glow && (opacity ?? 1) === 1;
  return <mesh geometry={geometry} material={mat(c, glow, opacity, m, grain(v))} scale={s} castShadow={cast && solid} receiveShadow={solid} {...rest}>{children}</mesh>;
};
export const Ball = prim(BALL), Tube = prim(TUBE), Cone = prim(CONE), Pyramid = prim(PYRAMID), Disc = prim(DISC, false);

const rounds = new Map<string, THREE.BufferGeometry>();
/** Hộp bo góc theo đúng kích thước (geometry dùng lại). */
export function roundGeo(s: V3, r: number, seg = 3): THREE.BufferGeometry { const k = `${s}|${r}|${seg}`; let g = rounds.get(k); if (!g) { g = new RoundedBoxGeometry(...s, seg, Math.min(r, Math.min(...s) * 0.49)); rounds.set(k, g); } return g; }
/** Hộp: mép vê nhẹ để cạnh bắt sáng, không sắc lẹm như khối đồ chơi. */
export function Box({ c, s, glow, opacity, m, children, ...rest }: PrimProps) {
  const v: V3 = typeof s === "number" ? [s, s, s] : s, low = Math.min(...v), solid = !glow && (opacity ?? 1) === 1;
  return <mesh geometry={roundGeo(v, Math.min(0.03, low * 0.22), 2)} material={mat(c, glow, opacity, m, grain(v))} castShadow={solid} receiveShadow={solid} {...rest}>{children}</mesh>;
}

let soft: THREE.MeshBasicMaterial | null = null;
/** Bóng tiếp xúc: vệt tối mềm ngay dưới vật (bóng đổ thật do đèn lo). */
function softShade() {
  if (soft) return soft;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.45, "rgba(255,255,255,.62)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (soft = new THREE.MeshBasicMaterial({ color: "#1a1208", alphaMap: null, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
export const Blob = ({ r = 1, x = 0, z = 0 }: { r?: number; x?: number; z?: number }) => <mesh geometry={DISC} material={softShade()} scale={r * 2.5} position={[x, 0.03, z]} renderOrder={1} />;

/** Đèn chính đổ bóng, vùng bóng bám theo `focus` (mặc định gốc cảnh). `area` = nửa cạnh vùng có bóng (mét). */
export function Sun({ light, area = 14, focus }: { light: RefObject<THREE.DirectionalLight | null>; area?: number; focus?: RefObject<{ x: number; z: number }> }) {
  const q = useTier(), aim = useMemo(() => new THREE.Object3D(), []), size = q === 2 ? 2048 : 1024;
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target = aim; l.castShadow = q > 0; l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.035; l.shadow.radius = 2.2; l.shadow.intensity = 0.86;
    const c = l.shadow.camera; c.left = c.bottom = -area; c.right = c.top = area; c.near = 1; c.far = 90; c.updateProjectionMatrix();
  }, [light, aim, area, q, size]);
  const odd = useRef(0);
  useFrame(({ gl }) => {
    const l = light.current, f = focus?.current; if (!l) return;
    // bóng vẽ lại cách khung một lần: mắt không nhận ra mà nhẹ máy hẳn
    gl.shadowMap.autoUpdate = false; if (odd.current++ % 2 === 0) gl.shadowMap.needsUpdate = true;
    // bước theo cỡ điểm bóng để viền bóng không rung khi đi
    if (f) { const k = (area * 2) / size * 8, x = Math.round(f.x / k) * k, z = Math.round(f.z / k) * k, dx = x - aim.position.x, dz = z - aim.position.z; if (dx || dz) { aim.position.set(x, 0, z); l.position.x += dx; l.position.z += dz; } }
    aim.updateMatrixWorld();
  });
  return <primitive object={aim} />;
}
export function Lights({ sky, ground, sun = "#fff3d8", power = 1, area, focus }: { sky: string; ground: string; sun?: string; power?: number; area?: number; focus?: RefObject<{ x: number; z: number }> }) {
  const key = useRef<THREE.DirectionalLight>(null);
  return <><hemisphereLight args={[sky, ground, 1.15 * power]} /><directionalLight ref={key} position={[9, 15, 10]} intensity={2.5 * power} color={sun} /><Sun light={key} area={area} focus={focus} /></>;
}

const rooms = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Ánh sáng phản chiếu quanh cảnh (kim loại, kính, mắt long lanh). `k` = độ mạnh. */
export function Reflect({ k = 0.45 }: { k?: number }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useEffect(() => {
    let t = rooms.get(gl);
    if (!t) { const g = new THREE.PMREMGenerator(gl), room = new RoomEnvironment(); t = g.fromScene(room, 0.04).texture; room.dispose(); g.dispose(); rooms.set(gl, t); }
    scene.environment = t; scene.environmentIntensity = k;
    return () => { scene.environment = null; };
  }, [gl, scene, k]);
  return null;
}
/** Khung cảnh 3D dùng chung: màu phim, đổ bóng, phản chiếu, tự hạ chất lượng, báo khi WebGL hỏng. */
export function View({ children, onSlow, onLost, reflect, ...rest }: Omit<CanvasProps, "gl" | "dpr" | "shadows" | "flat"> & { onSlow?: () => void; onLost: () => void; reflect?: number }) {
  return <Canvas shadows="percentage" dpr={startDpr()} gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }} {...rest} onCreated={(s) => { s.gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; /* kiểm lỗi shader buộc máy chờ GPU: chỉ bật khi viết code */ rest.onCreated?.(s); }}><Reflect k={reflect} />{children}<PerfGuard onSlow={onSlow} /><ContextGuard onLost={onLost} /></Canvas>;
}

/**
 * Tự hạ độ nét khi máy không theo kịp (đo mỗi 2 giây). Đã ở mức thấp nhất mà vẫn < 18 hình/giây → `onSlow` để gợi ý bản 2D.
 */
/** Các nấc hạ dần: độ nét trước, rồi bóng đổ và lông, độ nét nữa… */
const DOWN: readonly (number | "tier")[] = [1.25, "tier", 1, 0.8, "tier", 0.66];
export const startDpr = () => Math.min(window.devicePixelRatio || 1, 1.75);
export function PerfGuard({ onSlow }: { onSlow?: () => void }) {
  const setDpr = useThree((s) => s.setDpr);
  const st = useRef({ t: 0, n: 0, dpr: startDpr(), at: 0, warm: 0, slow: 0, told: false });
  useFrame((_, dt) => {
    const s = st.current;
    if (dt > 0.5) { s.t = 0; s.n = 0; return; } // vừa quay lại tab: bỏ mẫu này
    s.t += dt; s.n++;
    if (s.t < 2) return;
    const fps = s.n / s.t;
    s.t = 0; s.n = 0;
    if (s.warm++ === 0) return; // 2 giây đầu còn biên dịch shader
    while (fps < 32 && s.at < DOWN.length) {
      const d = DOWN[s.at++]!;
      if (d === "tier" ? lowerTier() : d < s.dpr - 0.01) { if (d !== "tier") { s.dpr = d; setDpr(d); } s.warm = 0; return; }
    }
    s.slow = fps < 18 && s.at >= DOWN.length ? s.slow + 1 : 0;
    if (s.slow >= 2 && !s.told) { s.told = true; onSlow?.(); }
  });
  return null;
}

/** Trình duyệt thu hồi WebGL (hết bộ nhớ, driver lỗi) → báo ra ngoài để chuyển bản 2D. Gỡ trước khi Canvas tự hủy context. */
export function ContextGuard({ onLost }: { onLost: () => void }) {
  const el = useThree((s) => s.gl.domElement);
  const cb = useRef(onLost);
  cb.current = onLost;
  useEffect(() => {
    const h = () => cb.current();
    el.addEventListener("webglcontextlost", h);
    return () => el.removeEventListener("webglcontextlost", h);
  }, [el]);
  return null;
}

/** Biển chữ trong cảnh (vẽ bằng canvas 2D). Người dùng trình đọc màn hình dùng các nút HTML tương đương. */
export function useSign(text: string, bg: string, struck = false) {
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 216;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(4, 4, 504, 208, 44); g.fill();
    g.fillStyle = bg; g.beginPath(); g.roundRect(18, 18, 476, 180, 34); g.fill();
    let px = 104;
    const font = () => { g.font = `900 ${px}px "Nunito Variable", ui-rounded, system-ui, sans-serif`; };
    font();
    while (px > 30 && g.measureText(text).width > 440) { px -= 4; font(); }
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffffff"; g.strokeStyle = "#0009"; g.lineWidth = 8; g.lineJoin = "round";
    g.strokeText(text, 256, 112); g.fillText(text, 256, 112);
    if (struck) { g.strokeStyle = "#ff4d67"; g.lineWidth = 16; g.beginPath(); g.moveTo(40, 112); g.lineTo(472, 112); g.stroke(); }
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    return tx;
  }, [text, bg, struck]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}
