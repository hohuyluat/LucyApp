"use client";
import { useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FeelingId } from "@lucy/game-engine";
import type { WornItem } from "@/components/ui/Mascot";
import { blendRig, ease, rest, rigAt, type ActId, type Rig, type V3 } from "./acting";
import { Cloth } from "./Clothes";
import { ANKLE, ARM_R, FORE, HEAD_UP, HIP, LEG_R, NECK, SHIN, SHOULDER, THIGH, UPPER, type Look } from "./figure";
import { FACE, Glasses, makeFace, setFace } from "./Face";
import { Hair } from "./Hair";
import { mat } from "./look";
import { Ball, Tube } from "./parts";
import { hero3d } from "./people";
import { TOOLS } from "./Tools";
import { SLEEVES, WEAR } from "./Wear";

/** Dáng gọi tắt ở thị trấn và phòng chủ đề; nhà Lucy dùng thẳng `act`. `null` = đứng/đi bình thường. */
export type Pose = "sit" | "sleep" | "dance" | "sing" | "eat" | "work" | "wash" | "wave" | null;
/** Chuyển động đọc theo từng khung hình (đổi trực tiếp, không render lại). `run` 0–1, `air` = đang nhảy. */
export interface Motion { run: number; air: boolean; mood: "idle" | "cheer" | "sad"; pose?: Pose; talk?: boolean; /** việc đang làm (thay cho `pose`) */ act?: ActId | null; posture?: "STAND" | "SIT" | "LIE"; /** nằm gối cao đầu: góc nâng (rad) */ prop?: number; feel?: FeelingId; /** nhìn vào điểm này (tọa độ cảnh) */ gaze?: THREE.Vector3 | null }
const FROM_POSE: Record<Exclude<Pose, null>, ActId> = { sit: "sit", sleep: "sleep", dance: "dance", sing: "sing", eat: "eat", work: "study", wash: "wash", wave: "wave" };
const ON_HEAD = /^(HAT|CROWN|GLASSES)/, HATS = /^(HAT|CROWN)/, DOWN = new THREE.Vector3(0, -1, 0);
const d1 = new THREE.Vector3(), pole = new THREE.Vector3(), el = new THREE.Vector3(), a1 = new THREE.Vector3(), eyeAt = new THREE.Vector3(), q = new THREE.Quaternion();
/** Hai đoạn (bắp tay + cẳng tay) với tới điểm `p` (tọa độ thân); khuỷu gập ra ngoài và xuống. */
function reach(up: THREE.Group, fore: THREE.Group, side: 1 | -1, p: V3) {
  d1.set(p[0] - side * SHOULDER[0], p[1] - SHOULDER[1], p[2] - SHOULDER[2]);
  const L = UPPER + FORE, dist = Math.max(0.12, d1.length()), k = Math.max(1, Math.min(1.35, dist / (L * 0.98))), u = UPPER * k, f = FORE * k, d = Math.min(dist, (u + f) * 0.999); d1.normalize();
  const cos = Math.max(-1, Math.min(1, (u * u + d * d - f * f) / (2 * u * d))), h = u * Math.sqrt(1 - cos * cos);
  pole.set(side * 0.8, -0.7, -0.5); pole.addScaledVector(d1, -pole.dot(d1)).normalize(); el.copy(d1).multiplyScalar(u * cos).addScaledVector(pole, h);
  up.quaternion.setFromUnitVectors(DOWN, a1.copy(el).normalize()); up.scale.setScalar(1); up.scale.y = k; fore.position.set(0, -UPPER, 0);
  a1.copy(d1).multiplyScalar(d).sub(el).normalize().applyQuaternion(q.copy(up.quaternion).invert()); fore.quaternion.setFromUnitVectors(DOWN, a1);
}
const both = (f: (d: 1 | -1) => ReactNode) => <>{f(-1)}{f(1)}</>;

/** Một người (Lucy, Mom, cư dân): khung ở figure.ts, diễn theo `motion` (acting.ts), tóc ở Hair, quần áo ở Clothes, phụ kiện ở Wear. */
export function Person({ motion, look: K = hero3d(), items = [], hold, extra }: { motion: RefObject<Motion>; look?: Look; items?: WornItem[]; hold?: ReactNode; extra?: ReactNode }) {
  const all = useRef<THREE.Group>(null), root = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null), hand = useRef<THREE.Group>(null), up = useRef<(THREE.Group | null)[]>([]), fore = useRef<(THREE.Group | null)[]>([]), legs = useRef<(THREE.Group | null)[]>([]), shins = useRef<(THREE.Group | null)[]>([]), tools = useRef(new Map<string, THREE.Group>());
  const seed = useMemo(() => Math.random() * 40, []), S = useRef<{ act: string; t0: number; from: Rig; cur: Rig; stride: number; lie: number; sit: number; look: [number, number] }>({ act: "idle", t0: 0, from: rest(), cur: rest(), stride: 0, lie: 0, sit: 0, look: [0, 0] });
  const worn = items.filter((i) => WEAR[i.sku]), sleeve = SLEEVES[worn.find((i) => SLEEVES[i.sku])?.sku ?? ""], face = useMemo(() => makeFace(K), [K]);
  useFrame((st, raw) => {
    const m = motion.current, s = S.current, t = st.clock.elapsedTime, dt = Math.min(raw, 0.06), busy = m.run > 0.2 || m.air;
    const act: ActId = busy ? "idle" : m.act ?? (m.pose ? FROM_POSE[m.pose] : m.mood === "cheer" ? "cheer" : m.mood === "sad" ? "mourn" : "idle");
    const lying = !busy && (m.posture ? m.posture === "LIE" : m.pose === "sleep"), sitting = !busy && !lying && (m.posture ? m.posture === "SIT" : m.pose === "sit"), key = `${act}${busy ? "b" : ""}${lying}${sitting}`;
    if (key !== s.act) { s.act = key; s.t0 = t; s.from = s.cur; }
    s.stride += dt * (4 + m.run * 9);
    const rig = rigAt({ act, t: t - s.t0, now: t + seed, feel: m.feel ?? "OK", run: m.run, stride: s.stride, air: m.air, talk: !!m.talk, sit: sitting, lie: lying, hold: !!hold }), r = (s.cur = blendRig(s.from, rig, ease(0, 0.38, t - s.t0)));
    const k = 1 - Math.exp(-dt * 9); s.lie += ((lying ? 1 : 0) - s.lie) * k; s.sit += ((sitting ? 1 : 0) - s.sit) * k;
    if (all.current) { all.current.position.set(0, r.y + s.lie * 0.2 - s.sit * 0.315, s.lie * 0.8); all.current.rotation.x = ((m.prop ?? 0) - Math.PI / 2) * s.lie; }
    if (root.current) root.current.rotation.set(r.pitch, r.yaw, r.roll);
    let gy = 0, gx = 0;
    if (m.gaze && root.current && act !== "sleep") { root.current.worldToLocal(eyeAt.copy(m.gaze)); const dy = eyeAt.y - 1.3; gy = Math.max(-1.2, Math.min(1.2, Math.atan2(eyeAt.x, eyeAt.z))); gx = Math.max(-0.5, Math.min(0.6, -Math.atan2(dy, Math.hypot(eyeAt.x, eyeAt.z)))); }
    s.look[0] += (gy - s.look[0]) * k * 0.7; s.look[1] += (gx - s.look[1]) * k * 0.7;
    if (head.current) head.current.rotation.set(r.hx + s.look[1] * 0.75, r.hy + s.look[0] * 0.8, r.hz, "YXZ");
    setFace(face, r, t, Math.max(-1, Math.min(1, s.look[0] * 0.9 + Math.sin(t * 0.5 + seed) * 0.25)), Math.max(-1, Math.min(1, -s.look[1] * 0.8 + Math.sin(t * 0.7 + seed) * 0.15)));
    for (const d of [-1, 1] as const) {
      const i = d > 0 ? 1 : 0, U = up.current[i], F = fore.current[i], leg = legs.current[i], shin = shins.current[i];
      if (U && F) reach(U, F, d, d < 0 ? r.l : r.r);
      const sw = Math.sin(s.stride) * m.run * d; if (leg && shin) { leg.rotation.x = sw * 0.62 - Math.max(0, m.run - 0.75) * 0.3 - s.sit * 1.5; shin.rotation.x = Math.max(0, -Math.cos(s.stride) * d) * (0.55 + m.run * 0.45) * m.run + s.sit * (1.42 + Math.sin(t * 2.2 + d) * 0.16) + (m.air ? 0.8 : 0); }
    }
    if (hand.current) { hand.current.position.set(...r.hold); hand.current.rotation.set(r.tip, 0, r.twist); }
    tools.current.forEach((g, name) => { g.visible = !hold && name === act; });
  });
  return (
    <group ref={all} scale={K.scale ?? 1}>
      <group ref={root}>
        <Cloth id={K.outfit} slot="torso" />
        <group ref={head} position={[0, NECK, 0]}>
          <group position={[0, HEAD_UP, 0]}>
            <mesh geometry={FACE} material={face} castShadow receiveShadow />{K.glasses && <Glasses />}
            <Hair style={K.hair} color={K.hairColor} hat={K.outfit === "warehouse" || worn.some((i) => HATS.test(i.sku))} /><Cloth id={K.outfit} slot="head" />
          </group>
          {worn.filter((i) => ON_HEAD.test(i.sku)).map((i) => <group key={i.sku} position={[0, HEAD_UP, 0]}>{WEAR[i.sku]}</group>)}
        </group>
        {both((d) => { const i = d > 0 ? 1 : 0; return (
          <group key={d} ref={(g) => { up.current[i] = g; }} position={[d * SHOULDER[0], SHOULDER[1], SHOULDER[2]]}>
            <Ball c={K.skin} m="matte" s={ARM_R * 2} /><Tube c={K.skin} m="matte" s={[ARM_R * 2, UPPER, ARM_R * 2]} position={[0, -UPPER / 2, 0]} /><Cloth id={K.outfit} slot="upper" side={d} />{sleeve?.upper}
            <group ref={(g) => { fore.current[i] = g; }}><Tube c={K.skin} m="matte" s={[ARM_R * 1.8, FORE, ARM_R * 1.8]} position={[0, -FORE / 2, 0]} /><Ball c={K.skin} m="matte" s={[0.115, 0.15, 0.135]} position={[0, -FORE - 0.045, 0]} /><Ball c={K.skin} m="matte" s={[0.05, 0.1, 0.052]} position={[-d * 0.012, -FORE - 0.03, 0.062]} rotation={[-0.6, 0, 0]} /><Ball c={K.skin} m="matte" s={ARM_R * 1.86} /><Cloth id={K.outfit} slot="fore" side={d} />{sleeve?.fore}</group>
          </group>); })}
        {both((d) => { const i = d > 0 ? 1 : 0; return (
          <group key={d} ref={(g) => { legs.current[i] = g; }} position={[d * HIP[0], HIP[1], HIP[2]]}>
            <Tube c={K.skin} m="matte" s={[LEG_R * 2, THIGH, LEG_R * 2]} position={[0, -THIGH / 2, 0]} /><Cloth id={K.outfit} slot="thigh" side={d} />
            <group ref={(g) => { shins.current[i] = g; }} position={[0, -THIGH, 0]}><Tube c={K.skin} m="matte" s={[LEG_R * 1.7, SHIN, LEG_R * 1.7]} position={[0, -SHIN / 2, 0]} /><Cloth id={K.outfit} slot="shin" side={d} /><group position={[0, -SHIN, 0]}><Cloth id={K.outfit} slot="foot" side={d} /></group></group>
          </group>); })}
        {worn.filter((i) => !ON_HEAD.test(i.sku)).map((i) => <group key={i.sku}>{WEAR[i.sku]}</group>)}{extra}
        <group ref={hand}>{hold ?? Object.entries(TOOLS).map(([a, n]) => <group key={a} visible={false} ref={(g) => { if (g) tools.current.set(a, g); else tools.current.delete(a); }}>{n}</group>)}</group>
      </group>
    </group>
  );
}
void ANKLE;
