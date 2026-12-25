"use client";
import type { ReactNode } from "react";
import type { ActId } from "./acting";
import { Round } from "./kit";
import { Ball, Box, Cone, Tube } from "./parts";

/** Dụng cụ Lucy cầm khi làm việc; gốc tọa độ = chỗ cầm. */
const Guitar = () => <group rotation={[0.1, 0.1, 1.15]}><Ball c="#c4742a" m="wood" s={[0.52, 0.5, 0.15]} position={[0, -0.18, 0]} /><Ball c="#c4742a" m="wood" s={[0.4, 0.36, 0.15]} position={[0, 0.13, 0]} /><Tube c="#241208" s={[0.17, 0.152, 0.17]} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} /><Box c="#4a2a18" m="wood" s={[0.08, 0.72, 0.05]} position={[0, 0.56, 0.05]} /><Box c="#4a2a18" m="wood" s={[0.13, 0.17, 0.05]} position={[0, 0.98, 0.04]} />{[-0.02, 0, 0.02].map((x) => <Box key={x} c="#e9ecf8" m="metal" s={[0.005, 1.1, 0.005]} position={[x, 0.33, 0.085]} />)}</group>;
export const OpenBook = () => <group>{[-1, 1].map((d) => <group key={d} rotation={[0, 0, d * 0.14]}><Round c="#a8342f" s={[0.3, 0.025, 0.4]} r={0.01} position={[d * 0.15, 0, 0]} /><Round c="#fbf5e6" s={[0.28, 0.035, 0.37]} r={0.012} m="matte" position={[d * 0.145, 0.025, 0]} />{[-0.12, -0.06, 0, 0.06, 0.12].map((z) => <Box key={z} c="#8b8494" s={[0.2, 0.004, 0.012]} position={[d * 0.145, 0.045, z]} />)}</group>)}</group>;
export const TOOLS: Partial<Record<ActId, ReactNode>> = {
  sing: <group rotation={[0.3, 0, 0]}><Tube c="#2b2d3a" s={[0.055, 0.24, 0.055]} position={[0, -0.12, 0]} /><Ball c="#b9c3dd" s={0.11} position={[0, 0.04, 0]} /></group>,
  read: <OpenBook />,
  study: <group rotation={[0, 0, 0.25]}><Tube c="#2f6fd0" s={[0.035, 0.3, 0.035]} position={[0, 0.02, 0]} /><Cone c="#f3dcae" m="wood" s={[0.035, 0.06, 0.035]} rotation={[Math.PI, 0, 0]} position={[0, -0.16, 0]} /></group>,
  sweep: <group><Tube c="#c98650" s={[0.055, 1.35, 0.055]} position={[0, 0.12, 0]} /><Round c="#a86f3a" s={[0.36, 0.1, 0.13]} r={0.03} position={[0, -0.56, 0]} />{Array.from({ length: 11 }, (_, i) => <Cone key={i} c={i % 2 ? "#dcb558" : "#c99d42"} m="matte" s={[0.05, 0.28, 0.1]} rotation={[Math.PI, 0, (i - 5) * 0.035]} position={[(i - 5) * 0.03, -0.7, 0]} />)}</group>,
  guitar: <Guitar />,
  brush: <group><Round c="#3d8fd6" s={[0.028, 0.34, 0.028]} r={0.012} position={[0, -0.12, 0]} /><Round c="#ffffff" s={[0.034, 0.11, 0.05]} r={0.01} m="matte" position={[0, 0.07, 0.02]} />{[[0, 0.1, 0.05, 0.06], [0.03, 0.06, 0.06, 0.045], [-0.03, 0.08, 0.06, 0.05]].map(([x, y, z, q]) => <Ball key={x} c="#ffffff" m="gloss" s={q!} position={[x!, y!, z!]} />)}</group>,
  wash: <group>{[[0, 0, 0, 0.13], [0.09, 0.03, 0.02, 0.09], [-0.09, 0.02, 0.03, 0.1], [0.03, 0.08, 0, 0.08], [-0.04, 0.07, 0.05, 0.07], [0.12, -0.03, 0.05, 0.06]].map(([x, y, z, q]) => <Ball key={`${x}${y}`} c="#ffffff" m="gloss" s={q!} position={[x!, y!, z!]} />)}</group>,
  bath: null,
  clean: <Round c="#f2c53d" m="fabric" s={[0.26, 0.09, 0.18]} r={0.035} />,
  cook: <group><Tube c="#a86f3a" s={[0.035, 0.3, 0.035]} position={[0, 0.08, 0]} /><Round c="#8d94ad" s={[0.12, 0.16, 0.02]} r={0.01} position={[0, -0.14, 0]} /></group>,
  press: <group><Round c="#23252f" s={[0.09, 0.03, 0.26]} r={0.014} />{[-0.07, -0.02, 0.03].map((z, i) => <Tube key={z} c={i ? "#cfd6e6" : "#e2314b"} s={[0.03, 0.02, 0.03]} position={[0, 0.018, z]} />)}</group>,
  water: <group><Tube c="#4f9e8b" m="metal" s={[0.3, 0.28, 0.3]} position={[0, -0.02, 0]} /><Tube c="#4f9e8b" m="metal" s={[0.05, 0.42, 0.05]} rotation={[1.05, 0, 0]} position={[0, 0.04, 0.28]} /><Cone c="#4f9e8b" m="metal" s={[0.13, 0.08, 0.13]} rotation={[-2, 0, 0]} position={[0, 0.15, 0.47]} /></group>,
};
