"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Khối dựng hình dùng chung cho mọi cảnh 3D. Mọi vật đều ghép từ hình cơ bản + màu phẳng (không tải model/texture):
 * nhẹ, không vướng giấy phép, và không cần nới CSP (GLB có texture nhúng cần blob:, Draco/KTX2 cần WASM).
 * Geometry/material dùng lại toàn cục; cảnh bọc `dispose={null}` để R3F không giải phóng đồ dùng chung.
 */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const BALL = new THREE.SphereGeometry(0.5, 20, 14);
const TUBE = new THREE.CylinderGeometry(0.5, 0.5, 1, 18);
const CONE = new THREE.ConeGeometry(0.5, 1, 18);
const PYRAMID = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
const DISC = new THREE.CircleGeometry(0.5, 72).rotateX(-Math.PI / 2);
export const GEO = { BOX, BALL, TUBE, CONE, PYRAMID, DISC };

const mats = new Map<string, THREE.MeshLambertMaterial>();
/** Material theo màu, tạo một lần. `glow` = tự phát sáng (cửa sổ sáng đèn, đèn đường…). */
export function mat(color: string, glow = 0, opacity = 1): THREE.MeshLambertMaterial {
  const k = `${color}|${glow}|${opacity}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, emissive: glow ? color : "#000000", emissiveIntensity: glow, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
    mats.set(k, m);
  }
  return m;
}

type V3 = [number, number, number];
interface PrimProps extends Omit<ThreeElements["mesh"], "geometry" | "material" | "scale"> { c: string; s: V3 | number; glow?: number; opacity?: number }
const prim = (geometry: THREE.BufferGeometry) => function Prim({ c, s, glow, opacity, ...rest }: PrimProps) {
  return <mesh geometry={geometry} material={mat(c, glow, opacity)} scale={s} {...rest} />;
};
export const Box = prim(BOX), Ball = prim(BALL), Tube = prim(TUBE), Cone = prim(CONE), Pyramid = prim(PYRAMID), Disc = prim(DISC);

/** Bóng đổ giả bằng đĩa tối: rẻ hơn nhiều so với shadow map trên điện thoại. */
export const Blob = ({ r = 1, x = 0, z = 0 }: { r?: number; x?: number; z?: number }) => <Disc c="#0b1024" s={r * 2} opacity={0.22} position={[x, 0.03, z]} />;

export function Lights({ sky, ground }: { sky: string; ground: string }) {
  return <><hemisphereLight args={[sky, ground, 2.1]} /><directionalLight position={[7, 14, 9]} intensity={2.2} color="#fff3d8" /></>;
}

/**
 * Tự hạ độ nét khi máy không theo kịp (đo mỗi 2 giây). Đã ở mức thấp nhất mà vẫn < 18 hình/giây → `onSlow` để gợi ý bản 2D.
 */
const DPR_STEPS = [1.75, 1.25, 1, 0.75];
export const startDpr = () => Math.min(window.devicePixelRatio || 1, DPR_STEPS[0]!);
export function PerfGuard({ onSlow }: { onSlow?: () => void }) {
  const setDpr = useThree((s) => s.setDpr);
  const st = useRef({ t: 0, n: 0, dpr: startDpr(), warm: 0, slow: 0, told: false });
  useFrame((_, dt) => {
    const s = st.current;
    if (dt > 0.5) { s.t = 0; s.n = 0; return; } // vừa quay lại tab: bỏ mẫu này
    s.t += dt; s.n++;
    if (s.t < 2) return;
    const fps = s.n / s.t;
    s.t = 0; s.n = 0;
    if (s.warm++ === 0) return; // 2 giây đầu còn biên dịch shader
    const lower = DPR_STEPS.find((d) => d < s.dpr - 0.01);
    if (fps < 32 && lower) { s.dpr = lower; setDpr(lower); return; }
    s.slow = fps < 18 && !lower ? s.slow + 1 : 0;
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
