"use client";
import { useMemo } from "react";
import { Bushes, Flowers, Land, landY, Mountains, ring, Trees, Tufts, type TreeAt, type V3 } from "./Nature";

const FLAT = 24, HILL = 7;
/**
 * Vườn cây, đồi và núi quanh một căn phòng mở mặt trước: nhìn qua cửa sổ hay qua đầu tường đều thấy cảnh thật.
 * `y` = mặt đất, `half` = nửa rộng và nửa sâu của nền phòng. Phía trước (z dương) là chỗ đặt máy quay nên không trồng cây.
 */
export function Yard({ y = -0.9, half = [11, 8.6], night, mid, near }: { y?: number; half?: [number, number]; night: boolean; mid: string; /** cây đặt riêng (thấy qua cửa sổ) */ near?: TreeAt[] }) {
  const [w, d] = half, dark = night ? "#9fb4ff" : undefined;
  const g = useMemo(() => {
    const front = (x: number, z: number) => z > -1 && Math.abs(x) < 9 + z * 0.9, room = (x: number, z: number, m: number) => Math.abs(x) < w + m && z > -d - m && z < d + m, up = (x: number, z: number) => landY(x, z, FLAT, HILL);
    const trees = ring(64, 13, 62, 5, (x, z) => front(x, z) || room(x, z, 2.6)).map(({ x, z, i }): TreeAt => ({ x, z, y: up(x, z), s: 1.25 + ((i * 7) % 5) * 0.17, k: (i * 5) % 4, c: dark }));
    const low = (n: number, r1: number, seed: number, m: number) => ring(n, 9, r1, seed, (x, z) => room(x, z, m) || z > 15);
    return {
      trees: near ? [...near.map((t) => ({ ...t, c: dark ?? t.c })), ...trees.filter((t) => near.every((q) => Math.hypot(q.x - t.x, q.z - t.z) > 3.4))] : trees,
      bushes: low(20, 20, 3, 0.7).map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.8 + (i % 3) * 0.22 })), tufts: low(260, 22, 8, 0.25).map(({ x, z, i }) => ({ p: [x, 0, z] as V3, s: 0.8 + (i % 4) * 0.14 })), flowers: low(46, 19, 12, 0.4).map(({ x, z }): V3 => [x, 0, z]),
    };
  }, [w, d, dark, near]);
  return (
    <group position={[0, y, 0]} dispose={null}>
      <Land flat={FLAT} amp={HILL} c={night ? "#6fd0a0" : undefined} /><Mountains c={mid} /><Trees at={g.trees} cast={false} sway={0.02} /><Bushes at={g.bushes} c={night ? "#7fd4a8" : undefined} /><Tufts at={g.tufts} c={night ? "#93dcae" : undefined} />{!night && <Flowers at={g.flowers} />}
    </group>
  );
}
