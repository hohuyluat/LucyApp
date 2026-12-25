"use client";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group, type Object3D } from "three";
import { Ball } from "./parts";

/** Vật chạm được: chạm vào là học từ `w`. `at` cho biết vật nằm đâu để Lucy đi tới. */
export interface TouchApi { hit: (word: string) => void; at: Map<string, Object3D>; /** giấu chấm sáng gợi ý */ quiet?: boolean }
const WHERE = new Vector3();
/** Tên nhóm chấm sáng: không tính vào cỡ của vật. */
export const SPARK = "spark";
export const TouchCtx = createContext<TouchApi | null>(null);

export function Touch({ w, dot, children }: { w: string; /** chấm sáng gợi ý chạm, ở độ cao này */ dot?: number | [number, number, number]; children: ReactNode }) {
  const api = useContext(TouchCtx), ref = useRef<Group>(null), spark = useRef<Group>(null);
  useEffect(() => {
    const at = api?.at, o = ref.current;
    if (!at || !o || at.has(w)) return;
    at.set(w, o);
    return () => { at.delete(w); };
  }, [api, w]);
  useFrame(({ clock, camera }) => { if (spark.current) { spark.current.visible = !api?.quiet && spark.current.getWorldPosition(WHERE).distanceTo(camera.position) > 5; const k = 1 + Math.sin(clock.elapsedTime * 3 + w.length) * 0.35; spark.current.scale.setScalar(k); } });
  if (!api) return <>{children}</>;
  return (
    <group ref={ref} onClick={(e) => { if (e.delta > 12) return; e.stopPropagation(); api.hit(w); }} onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
      {children}
      {dot !== undefined && <group ref={spark} name={SPARK} position={typeof dot === "number" ? [0, dot, 0] : dot}><Ball c="#ffe27a" glow={1} s={0.16} /><Ball c="#ffffff" glow={1} s={0.34} opacity={0.28} /></group>}
    </group>
  );
}
