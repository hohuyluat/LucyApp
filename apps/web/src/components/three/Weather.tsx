"use client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gameClock, weatherAt, type Weather } from "@lucy/game-engine";
import { lifeNow } from "@/lib/use-life";
import { Glow, Sky, type SkyLook } from "./kit";
import { dayLook, type DayLook } from "./layout";
import { Ball, GEO, Sun } from "./parts";
import { Touch } from "./Touch";

export interface Day extends DayLook { hour: number; weather: Weather }
/** Bầu trời lúc này; cập nhật mỗi vài giây, cảnh tự chuyển màu mượt giữa hai lần. */
export function useDay(): Day {
  const read = () => { const now = lifeNow(), hour = gameClock(now).hour, weather = weatherAt(now); return { ...dayLook(hour, weather), hour, weather }; };
  const [d, set] = useState<Day>(read);
  useEffect(() => { const id = setInterval(() => set(read()), 2_500); return () => clearInterval(id); }, []);
  return d;
}

/** Trời, ánh sáng, mặt trời/mặt trăng chuyển dần theo giờ. */
const COVER: Record<Weather, number> = { SUNNY: 0.46, WINDY: 0.56, CLOUDY: 0.82, RAINY: 0.97 };
export function DaySky({ day, near = 45, far = 125, touch = true, indoor = false, dim, area = 24, focus }: { day: Day; near?: number; far?: number; touch?: boolean; /** nửa cạnh vùng có bóng đổ, và điểm vùng đó bám theo */ area?: number; focus?: RefObject<{ x: number; z: number }>; /** trong nhà luôn có đèn: ánh sáng ấm, đêm chỉ dịu đi */ indoor?: boolean; /** mức sáng trong nhà ban đêm (0–1): chưa bật đèn thì tối hẳn */ dim?: number }) {
  const L = indoor ? { light: "#fff8ee", ground: day.night ? "#e0b8c4" : "#ffdcbc", key: day.night ? (dim !== undefined && dim < 0.7 ? "#d6d2ff" : "#ffe9c4") : "#fff6e2", power: day.night ? dim ?? 0.95 : 1.05 } : day;
  const look = useMemo<SkyLook>(() => ({ top: day.top, mid: day.mid, low: day.low, sun: day.sun, sunAt: day.sunAt, stars: day.stars, cover: COVER[day.weather] }), [day]);
  const hemi = useRef<THREE.HemisphereLight>(null), key = useRef<THREE.DirectionalLight>(null), orb = useRef<THREE.Group>(null), c = useMemo(() => new THREE.Color(), []), v = useMemo(() => new THREE.Vector3(), []), first = useRef(true);
  useFrame(({ camera, scene }, raw) => {
    const k = first.current ? 1 : Math.min(1, Math.min(raw, 0.1) * 0.8); first.current = false;
    if (hemi.current) { hemi.current.color.lerp(c.set(L.light), k); hemi.current.groundColor.lerp(c.set(L.ground), k); hemi.current.intensity += (1.15 * L.power - hemi.current.intensity) * k; }
    if (key.current) { key.current.color.lerp(c.set(L.key), k); key.current.intensity += ((indoor ? 2.1 : 2.8) * L.power - key.current.intensity) * k;
      // trong nhà: nắng chếch từ phía trước; ngoài trời: theo mặt trời, bóng dài ngắn theo giờ
      const f = focus?.current; if (indoor) v.set(-9, 15, 13); else v.set(day.sunAt[0] * 15 + (f?.x ?? 0), 15, 11 + (f?.z ?? 0)); key.current.position.lerp(v, k); }
    if (dim !== undefined) scene.environmentIntensity += (0.45 * (day.night ? dim : 1) - scene.environmentIntensity) * k;
    if (orb.current) orb.current.position.copy(camera.position).add(v.set(...day.sunAt).normalize().multiplyScalar(72));
  });
  const night = day.night, show = day.weather === "SUNNY" || day.weather === "WINDY", disc = <><Ball c={night ? "#f4f1ff" : "#ffd35c"} glow={1} s={night ? 7 : 9} /><Glow c={night ? "#aebcff" : "#ffd98a"} s={night ? 16 : 26} opacity={0.5} /></>;
  return (
    <>
      <Sky look={look} near={near} far={far} speed={0.8} />
      <hemisphereLight ref={hemi} /><directionalLight ref={key} /><Sun light={key} area={area} focus={focus} />
      <group ref={orb} visible={show}>{show && (touch ? <Touch key={night ? "moon" : "sun"} w={night ? "moon" : "sun"}>{disc}</Touch> : disc)}</group>
    </>
  );
}

/** Mưa: một lệnh vẽ, hạt rơi quanh camera và quay vòng. */
export function Rain({ n = 320 }: { n?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), o = useMemo(() => new THREE.Object3D(), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#cfe6ff", transparent: true, opacity: 0.55, depthWrite: false, fog: false }), []);
  const p = useMemo(() => Array.from({ length: n }, (_, i) => { const x = ((i * 7.31) % 36) - 18, z = ((i * 13.17) % 36) - 18, near = Math.hypot(x, z) < 5; return { x: near ? x + 9 : x, z: near ? z - 9 : z, y: (i * 3.77) % 16, v: 17 + (i % 7) }; }), [n]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ camera }, raw) => {
    const im = ref.current, dt = Math.min(raw, 0.1);
    if (!im) return;
    p.forEach((d, i) => { d.y -= d.v * dt; if (d.y < 0) d.y += 16; o.position.set(camera.position.x + d.x - 1 * (d.y / 16), d.y, camera.position.z + d.z); o.rotation.z = 0.06; o.scale.set(0.025, 0.7, 0.025); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.BOX, mat, n]} frustumCulled={false} raycast={() => null} />;
}
/** Gió: lá bay ngang thị trấn. */
export function Leaves({ n = 46 }: { n?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), o = useMemo(() => new THREE.Object3D(), []), mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffb04a", side: THREE.DoubleSide }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    const im = ref.current, e = clock.elapsedTime;
    if (!im) return;
    for (let i = 0; i < n; i++) { const x = ((i * 5.7 + e * (5 + (i % 5))) % 48) - 24; o.position.set(x, 0.8 + ((i * 1.9) % 6) + Math.sin(e * 2 + i) * 0.6, ((i * 11.3) % 40) - 20); o.rotation.set(e * 3 + i, e * 2, i); o.scale.set(0.26, 0.03, 0.17); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.BALL, mat, n]} frustumCulled={false} raycast={() => null} />;
}
export const WeatherFx = ({ weather }: { weather: Weather }) => (weather === "RAINY" ? <Rain /> : weather === "WINDY" ? <Leaves /> : null);
