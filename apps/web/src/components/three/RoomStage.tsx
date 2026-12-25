"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Box3, PerspectiveCamera, Vector3, type Group, type Object3D } from "three";
import { npcById, type Npc } from "@lucy/game-engine";
import type { WornItem } from "@/components/ui/Mascot";
import { Neighbor, type FolkMotion } from "./Folk";
import { Blob } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion, type Pose } from "./Person";
import { SPARK } from "./Touch";
import { Pet } from "./Wear";

export interface Stop { at: [number, number]; cam: [number, number, number]; look: [number, number, number]; /** cao hơn sàn (nằm trên giường, ngồi trong bồn tắm) */ lift?: number }
/** Ai đang nói, cảnh diễn theo. */
export type Speaking = "npc" | "you" | null;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Góc máy khi Lucy tới xem một vật: đứng lệch về phía giữa phòng, máy quay nhìn vào vật. Vật nhỏ (bút, vé, chìa khóa) thì máy lại gần. */
export function stopAt(o: Object3D, centre: [number, number] = [0, 2.4]): Stop {
  // vật đứng trong một nhóm lớn nên phải lấy hộp bao của chính nó
  const b = new Box3(); o.children.forEach((c) => { if (c.name !== SPARK) b.union(new Box3().setFromObject(c)); }); const s = b.isEmpty() ? new Vector3(2, 2, 2) : b.getSize(new Vector3()), p = b.isEmpty() ? o.getWorldPosition(new Vector3()) : b.getCenter(new Vector3()), big = Math.max(s.x, s.y, s.z), far = Math.max(3.7, Math.min(7.6, 3.1 + big * 1.7)), small = far < 5.4;
  const dx = centre[0] - p.x, dz = centre[1] - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, y = small ? p.y + 0.12 : Math.max(1, Math.min(4.6, p.y)), side = small ? 1.45 : 1.6;
  // đứng chếch sang bên để không che vật
  return { at: [p.x + ux * 1.7 - uz * side, p.z + uz * 1.7 + ux * side], cam: [p.x + ux * far, y + far * 0.36, p.z + uz * far], look: [p.x, y, p.z] };
}

/** Bảng nội dung che bên phải (máy tính) hoặc nửa dưới (điện thoại): dời tâm khung hình về phần còn thấy. Trả về có phải màn rộng không. */
export function usePanelView(): boolean {
  const { camera, size } = useThree(), wide = size.width >= 1024;
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = wide ? 46 : size.width < size.height ? 62 : 52; camera.setViewOffset(size.width, size.height, wide ? size.width * 0.22 : 0, wide ? 0 : size.height * 0.26, size.width, size.height); camera.updateProjectionMatrix();
  }, [camera, size, wide]);
  return wide;
}

/** Lucy đi trong phòng tới `stop`, máy quay theo; đứng yên thì giữ dáng `pose`. Dùng chung cho phòng chủ đề và nhà Lucy. */
export function Walker({ stop, items, pose = null, face, speaking = null }: { stop: Stop; items: WornItem[]; pose?: Pose; /** nhìn về điểm này khi đã tới nơi */ face?: [number, number] | null; speaking?: Speaking }) {
  const camera = useThree((s) => s.camera), wide = usePanelView(), hero = useRef<Group>(null), motion = useRef<Motion>({ run: 0, air: false, mood: "idle" });
  // vào từ cửa phía trước phòng
  const pos = useRef({ x: 0, z: 7 }), eye = useRef(new Vector3(0, 7, 17)), look = useRef(new Vector3(0, 2.2, -1)), a = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.1), p = pos.current, dx = stop.at[0] - p.x, dz = stop.at[1] - p.z, d = Math.hypot(dx, dz), step = Math.min(d, dt * Math.max(4, d * 2.2)), k = 1 - Math.exp(-dt * 2.8), H = hero.current, m = motion.current;
    if (d > 0.02) { p.x += (dx / d) * step; p.z += (dz / d) * step; }
    m.run += ((d > 0.15 ? 1 : 0) - m.run) * Math.min(1, dt * 10); m.pose = pose; m.talk = speaking === "you";
    if (H) {
      const f = d > 0.15 ? Math.atan2(dx, dz) : face ? Math.atan2(face[0] - p.x, face[1] - p.z) : Math.atan2(eye.current.x - p.x, eye.current.z - p.z);
      H.position.set(p.x, H.position.y + ((d < 0.15 ? stop.lift ?? 0 : 0) - H.position.y) * Math.min(1, dt * 8), p.z); H.rotation.y += turn(f - H.rotation.y) * Math.min(1, dt * 9);
    }
    const e = clock.elapsedTime;
    eye.current.lerp(a.set(stop.cam[0] + Math.sin(e * 0.3) * 0.25, stop.cam[1], stop.cam[2] + (wide ? 0 : 2.4)), k); look.current.lerp(a.set(...stop.look), k);
    camera.position.copy(eye.current); camera.lookAt(look.current);
  });
  return <group ref={hero} position={[0, 0, 7]} rotation={[0, Math.PI, 0]}><Blob r={0.55} /><Person motion={motion} look={hero3d()} items={items} /><group position={[0.9, 0, -0.1]}><Pet items={items} /></group></group>;
}

/** Người làm ở phòng này: vẫy tay chào, quay ra nói chuyện khi được hỏi. */
export function Host({ npc, at, ry = 0, talking, speaking, onMeet }: { npc: Npc; at: [number, number]; ry?: number; talking: boolean; speaking: Speaking; onMeet: () => void }) {
  const motion = useRef<FolkMotion>({ run: 0, talk: false, wave: false });
  useFrame(({ clock }) => { const m = motion.current; m.talk = speaking === "npc"; m.wave = !talking && Math.floor(clock.elapsedTime) % 5 === 1; });
  return <group position={[at[0], 0, at[1]]} rotation={[0, ry, 0]} scale={1.12} onClick={(e) => { if (e.delta > 12) return; e.stopPropagation(); onMeet(); }} onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}><Neighbor npc={npc} motion={motion as RefObject<FolkMotion>} /></group>;
}
/** Chủ nhà của phòng (theo nơi làm việc). */
export const HOST_OF: Record<string, string> = { HOTEL: "MIA", AIRPORT: "ZOE", RESTAURANT: "LEO", SHOPPING: "NORA", HEALTH: "PAM", INTERVIEW: "FINN", OFFICE: "MAX", LOGISTICS: "BEN", TOEIC: "KIKI", HOME: "MOM" };
export const hostOf = (place: string): Npc | undefined => npcById(HOST_OF[place] ?? "");
