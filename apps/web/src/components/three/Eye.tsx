"use client";
import * as THREE from "three";
import { mat } from "./look";
import { IRIS, irisMap, LID, LOWLID, oval, PUPIL } from "./plumage";

/** Con mắt thật: tròng, con ngươi, giác mạc bóng, hai mí. Lucy và cư dân dùng chung. */
type Part = "ball" | "up" | "low" | "smile" | "sleep" | "shine";
export type EyeRig = Record<Part, THREE.Object3D | null>;
export const eyeRig = (): EyeRig => ({ ball: null, up: null, low: null, smile: null, sleep: null, shine: null });
const white = new THREE.MeshStandardMaterial({ color: "#fdf6e8", roughness: 0.2 }), black = new THREE.MeshStandardMaterial({ color: "#0b0710", roughness: 0.08 }), lash = new THREE.MeshStandardMaterial({ color: "#2a1d33", roughness: 0.6 }), shine = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const cornea = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, transparent: true, opacity: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false });
/** Đường mi nằm trên mặt mí: cong lên khi cười, cong xuống khi ngủ. */
const line = (up: 1 | -1) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 2.5, x = Math.sin(a) * 0.76, y = up * (Math.cos(a) * 0.46 - 0.28) - 0.12; return new THREE.Vector3(x, y, Math.sqrt(1.13 * 1.13 - x * x - y * y)); })), 26, 0.055, 7);
const SMILE = line(1), SLEEP = line(-1);
const irises = new Map<string, THREE.MeshStandardMaterial>();
const iris = (a: string, b: string) => { const k = a + b; let m = irises.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ map: irisMap(a, b), roughness: 0.25 }); irises.set(k, m); } return m; };

/** `r` = bán kính nhãn cầu, `lid` = màu mí. */
export function Eye({ rig, r, position, lid, a = "#ffb21f", b = "#ffe07a" }: { rig: EyeRig; r: number; position: [number, number, number]; lid: string; a?: string; b?: string }) {
  const skin = mat(lid, 0, 1, "matte"), ball = oval(1, 1, 1);
  return (
    <group position={position} scale={r}>
      <mesh geometry={ball} material={white} />
      <group ref={(g) => { rig.ball = g; }}><mesh geometry={IRIS} material={iris(a, b)} scale={1.015} /><mesh geometry={PUPIL} material={black} scale={1.036} /></group>
      <mesh geometry={ball} scale={1.066} material={cornea} renderOrder={2} />
      <group ref={(g) => { rig.shine = g; }}><mesh geometry={ball} scale={[0.17, 0.19, 0.07]} position={[0.3, 0.35, 0.95]} material={shine} /><mesh geometry={ball} scale={0.07} position={[-0.3, -0.33, 0.97]} material={shine} /></group>
      <group ref={(g) => { rig.up = g; }}><mesh geometry={LID} scale={1.11} material={skin} castShadow /></group>
      <group ref={(g) => { rig.low = g; }}><mesh geometry={LOWLID} scale={1.1} rotation={[Math.PI, 0, 0]} material={skin} /></group>
      <mesh ref={(g) => { rig.smile = g; }} geometry={SMILE} material={lash} visible={false} /><mesh ref={(g) => { rig.sleep = g; }} geometry={SLEEP} material={lash} visible={false} />
    </group>
  );
}
/** Đặt mí, hướng nhìn. Nhắm hẳn thì hiện đường mi. */
export function setEye(e: EyeRig, o: { lid: number; squint: number; look: [x: number, y: number]; pupil?: number; tilt?: number }) {
  const shut = Math.max(o.lid, o.squint > 0.9 ? 1 : 0);
  if (e.ball) { e.ball.rotation.set(o.look[0], o.look[1], 0); e.ball.children[1]!.scale.setScalar(1.036 * (o.pupil ?? 1)); e.ball.children[1]!.scale.z = 1.036; }
  if (e.up) e.up.rotation.set(-0.86 + shut * 1.42, 0, o.tilt ?? 0);
  if (e.low) e.low.rotation.x = 1.45 - o.squint * 0.86 * (1 - shut) - shut * 0.5;
  if (e.smile) e.smile.visible = shut > 0.93 && o.squint > 0.5; if (e.sleep) e.sleep.visible = shut > 0.93 && o.squint <= 0.5; if (e.shine) e.shine.visible = shut < 0.6;
}
