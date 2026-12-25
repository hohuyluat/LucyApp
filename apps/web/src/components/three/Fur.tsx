"use client";
import { useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import { useTier } from "./look";
import { furMat } from "./plumage";

const at = new THREE.Vector3();
/** Khối phủ lông: lớp nền + nhiều lớp vỏ mỏng (một lệnh vẽ). Đứng xa thì vẽ ít lớp hơn; máy yếu chỉ còn lớp nền. */
export function Fur({ geo, id, map, color, len, dens = 74, droop, ...p }: Omit<ThreeElements["group"], "id"> & { geo: THREE.BufferGeometry; id: string; map?: THREE.Texture; color?: string; len: number; dens?: number; droop?: number }) {
  const q = useTier(), layers = q === 2 ? 12 : q === 1 ? 7 : 0, f = furMat(id, { map, color, len, dens, droop, layers }), ref = useRef<THREE.InstancedMesh>(null);
  useFrame(({ camera }) => { const m = ref.current; if (m) m.count = Math.max(3, Math.min(layers, Math.round((layers * 7) / Math.max(4, camera.position.distanceTo(at.setFromMatrixPosition(m.matrixWorld)))))); });
  return <group {...p}><mesh geometry={geo} material={f.base} castShadow receiveShadow />{layers > 0 && <instancedMesh ref={ref} key={layers} args={[geo, f.shell, layers]} receiveShadow frustumCulled={false} raycast={() => null} />}</group>;
}
