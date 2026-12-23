"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Vector3, type Group, type InstancedMesh, Object3D } from "three";
import { t } from "@/i18n";
import type { WornItem } from "@/components/ui/Mascot";
import type { ZoneInfo } from "@/components/ZoneMap";
import { ICON } from "@/components/zone-icons";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { markView3DFailed, setViewPref } from "@/lib/view3d";
import { Building, type PlotState } from "./Buildings";
import { autoSpeed, byUnlock, clampToPlaza, plots, stepToward, type Plot, type Vec2 } from "./layout";
import { Owl, Pet, type OwlMotion } from "./Owl";
import { Ball, Blob, Box, ContextGuard, Cone, Disc, GEO, Lights, mat, PerfGuard, startDpr, Tube } from "./parts";

interface Spot { zone: ZoneInfo; plot: Plot; state: PlotState; lit: number }
const stateOf = (z: ZoneInfo): PlotState => (z.lesson_count === 0 ? "soon" : z.unlocked ? "open" : "locked");
const START: Vec2 = { x: 0.8, z: 6 };
const NEAR = 3;
/** Nhớ chỗ đứng để học xong quay lại thị trấn vẫn ở trước tòa nhà vừa vào. */
let lastPos: Vec2 = START;

/** Điều khiển trong cảnh; ghi thẳng vào ref để không render lại React mỗi khung hình. */
interface Ctl { pos: Vec2; face: number; target: Vec2 | null; speed: number; keys: Set<string>; onArrive: (() => void) | null }

const KEYS: Record<string, [number, number]> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };

function Player({ ctl, equipped, spots, onNear }: { ctl: RefObject<Ctl>; equipped: WornItem[]; spots: Spot[]; onNear: (id: string | null) => void }) {
  const hero = useRef<Group>(null), pet = useRef<Group>(null), mark = useRef<Group>(null);
  const motion = useRef<OwlMotion>({ run: 0, air: false, mood: "idle" });
  const near = useRef<string | null>(null);
  const look = useRef(new Vector3(ctl.current.pos.x, 1.4, ctl.current.pos.z - 3));
  const petPos = useRef<Vec2>({ x: ctl.current.pos.x + 1, z: ctl.current.pos.z + 0.6 });
  const { camera, size } = useThree();
  const first = useRef(true);
  useFrame((st, raw) => {
    const c = ctl.current, dt = Math.min(raw, 0.1);
    let kx = 0, kz = 0;
    for (const k of c.keys) { kx += KEYS[k]![0]; kz += KEYS[k]![1]; }
    const before = c.pos;
    if (kx || kz) {
      c.target = null; c.onArrive = null;
      const n = Math.hypot(kx, kz);
      c.pos = clampToPlaza({ x: c.pos.x + (kx / n) * 7.5 * dt, z: c.pos.z + (kz / n) * 7.5 * dt });
    } else if (c.target) {
      c.pos = stepToward(c.pos, c.target, c.speed * dt);
      if (Math.hypot(c.target.x - c.pos.x, c.target.z - c.pos.z) < 0.05) { const cb = c.onArrive; c.target = null; c.onArrive = null; cb?.(); }
    }
    const mx = c.pos.x - before.x, mz = c.pos.z - before.z, moved = Math.hypot(mx, mz);
    if (moved > 1e-4) c.face = Math.atan2(mx, mz);
    motion.current.run += ((moved > 1e-4 ? 1 : 0) - motion.current.run) * Math.min(1, dt * 12);
    lastPos = c.pos;
    if (hero.current) {
      hero.current.position.set(c.pos.x, 0, c.pos.z);
      const d = Math.atan2(Math.sin(c.face - hero.current.rotation.y), Math.cos(c.face - hero.current.rotation.y));
      hero.current.rotation.y += d * Math.min(1, dt * 12);
    }
    if (pet.current) {
      const p = petPos.current, dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > 1.3) { const k = Math.min(1, dt * 4) * ((d - 1.3) / d); p.x += dx * k; p.z += dz * k; pet.current.rotation.y = Math.atan2(dx, dz); }
      pet.current.position.set(p.x, 0, p.z);
    }
    if (mark.current) {
      mark.current.visible = !!c.target;
      if (c.target) { mark.current.position.set(c.target.x, 0.06, c.target.z); mark.current.scale.setScalar(1 + Math.sin(st.clock.elapsedTime * 8) * 0.15); }
    }
    // Camera hướng cố định, đi theo nhân vật; màn hình dọc thì lùi xa hơn để thấy đủ hai bên
    const portrait = size.width / size.height < 1, far = portrait ? 1.28 : 1, k = first.current ? 1 : Math.min(1, dt * 4);
    first.current = false;
    camera.position.x += (c.pos.x * 0.8 - camera.position.x) * k;
    camera.position.y += (9.5 * far - camera.position.y) * k;
    camera.position.z += (c.pos.z * 0.8 + 13 * far - camera.position.z) * k;
    look.current.x += (c.pos.x * 0.8 - look.current.x) * k;
    look.current.z += (c.pos.z * 0.8 - 3.2 - look.current.z) * k;
    look.current.y = portrait ? 2.8 : 1.4;
    camera.lookAt(look.current);
    let best: string | null = null, bd = NEAR;
    for (const s of spots) { const d = Math.hypot(s.plot.door.x - c.pos.x, s.plot.door.z - c.pos.z); if (d < bd) { bd = d; best = s.zone.zone_id; } }
    if (best !== near.current) { near.current = best; onNear(best); }
  });
  return (
    <>
      <group ref={hero} position={[ctl.current.pos.x, 0, ctl.current.pos.z]}><Blob r={0.75} /><Owl motion={motion} items={equipped} /></group>
      <group ref={pet}><Pet items={equipped} /></group>
      <group ref={mark} visible={false}><Disc c="#ffd35c" glow={0.6} s={0.9} opacity={0.65} /></group>
    </>
  );
}

/** Đặt nhãn HTML lên đầu tòa nhà: chữ luôn nét ở mọi độ phân giải. Chỉ trang trí, danh sách nút thật nằm dưới khung cảnh. */
function LabelSync({ spots, els }: { spots: Spot[]; els: RefObject<Map<string, HTMLElement>> }) {
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const s of spots) {
      const el = els.current.get(s.zone.zone_id);
      if (!el) continue;
      v.set(s.plot.x * 0.93, 4.4, s.plot.z * 0.93).project(camera);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1;
      el.style.visibility = on ? "visible" : "hidden";
      if (on) el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${Math.max(34, ((1 - v.y) / 2) * size.height)}px)`;
    }
  });
  return null;
}

/** Cây quanh thị trấn: InstancedMesh nên cả rừng chỉ tốn 2 lệnh vẽ. */
function Trees() {
  const trunk = useRef<InstancedMesh>(null), leaf = useRef<InstancedMesh>(null);
  const spots = useMemo(() => Array.from({ length: 54 }, (_, i) => {
    const a = i * 2.399963, r = 23 + ((i * 7) % 15); // góc vàng: rải đều mà không cần số ngẫu nhiên
    return { x: Math.sin(a) * r, z: -Math.cos(a) * r, s: 0.8 + ((i * 13) % 10) / 12 };
  }).filter((p) => p.z < 12), []);
  useEffect(() => {
    const o = new Object3D();
    spots.forEach((p, i) => {
      o.position.set(p.x, 0.6 * p.s, p.z); o.scale.set(0.4 * p.s, 1.2 * p.s, 0.4 * p.s); o.updateMatrix(); trunk.current?.setMatrixAt(i, o.matrix);
      o.position.set(p.x, 2.3 * p.s, p.z); o.scale.set(2.2 * p.s, 2.6 * p.s, 2.2 * p.s); o.updateMatrix(); leaf.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [trunk.current, leaf.current]) if (m) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }, [spots]);
  return <><instancedMesh ref={trunk} args={[GEO.TUBE, mat("#8a5a34"), spots.length]} /><instancedMesh ref={leaf} args={[GEO.BALL, mat("#3f9f5c"), spots.length]} /></>;
}

function Plaza({ spots }: { spots: Spot[] }) {
  const water = useRef<Group>(null);
  useFrame((st) => { if (water.current) water.current.scale.y = 1 + Math.sin(st.clock.elapsedTime * 5) * 0.08; });
  return (
    <>
      <Disc c="#7ccb70" s={120} position={[0, -0.02, 0]} />
      <Disc c="#ead9ae" s={19} position={[0, 0.005, 0]} />
      <Disc c="#f5e8c6" s={11} position={[0, 0.012, 0]} />
      {spots.map((s) => <Box key={s.zone.zone_id} c="#ead9ae" s={[2, 0.02, 4]} position={[s.plot.x * 0.71, -0.012, s.plot.z * 0.71]} rotation={[0, s.plot.ry, 0]} />)}
      <Blob r={2.4} />
      <Tube c="#b9c3dd" s={[4, 0.5, 4]} position={[0, 0.25, 0]} />
      <Tube c="#5cc8f2" glow={0.15} s={[3.5, 0.1, 3.5]} position={[0, 0.5, 0]} />
      <Tube c="#dfe5f5" s={[0.6, 1.6, 0.6]} position={[0, 0.9, 0]} />
      <Tube c="#b9c3dd" s={[1.6, 0.2, 1.6]} position={[0, 1.7, 0]} />
      <group ref={water} position={[0, 1.8, 0]}><Cone c="#bdeeff" glow={0.2} opacity={0.8} s={[0.9, 1, 0.9]} position={[0, 0.5, 0]} /></group>
      {[0.9, 2.2, 4.1, 5.4].map((a) => <group key={a} position={[Math.sin(a) * 8.6, 0, -Math.cos(a) * 8.6]}><Tube c="#4a5478" s={[0.14, 2.6, 0.14]} position={[0, 1.3, 0]} /><Ball c="#ffe9a8" glow={0.8} s={0.5} position={[0, 2.75, 0]} /></group>)}
    </>
  );
}

export interface TownProps { zones: ZoneInfo[]; busy: boolean; onPick: (zone: string) => void; myLevel: number; current?: string | null; equipped: WornItem[] }

/**
 * Thị trấn Lucy: mỗi vùng học là một tòa nhà. Chạm mặt đất để đi, chạm tòa nhà (hoặc nút vùng bên dưới) để tới đó và vào bài;
 * máy tính: bấm vào khung cảnh rồi dùng WASD/phím mũi tên, Enter để vào. Chỉ là lớp hiển thị: bài học vẫn do server chọn và chấm.
 */
export default function Town({ zones, busy, onPick, myLevel, current, equipped }: TownProps) {
  const spots = useMemo<Spot[]>(() => {
    const sorted = byUnlock(zones), ps = plots(sorted.length);
    return sorted.map((zone, i) => ({ zone, plot: ps[i]!, state: stateOf(zone), lit: zone.lesson_count ? (zone.played ?? 0) / zone.lesson_count : 0 }));
  }, [zones]);
  const ctl = useRef<Ctl>({ pos: lastPos, face: 0, target: null, speed: 7, keys: new Set(), onArrive: null });
  const els = useRef(new Map<string, HTMLElement>());
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [going, setGoing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [slow, setSlow] = useState(false);
  const [visible, setVisible] = useState(true);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  // Cuộn khỏi khung cảnh thì ngừng vẽ cho đỡ tốn pin
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting));
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const cancelTrip = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; ctl.current.onArrive = null; setGoing(null); }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const walk = useCallback((to: Vec2, onArrive: (() => void) | null = null) => {
    const c = ctl.current, target = clampToPlaza(to);
    c.target = target; c.onArrive = onArrive;
    c.speed = onArrive ? autoSpeed(Math.hypot(target.x - c.pos.x, target.z - c.pos.z)) : 7.5;
  }, []);
  const visit = useCallback((s: Spot) => {
    if (busy) return;
    cancelTrip();
    if (s.state !== "open") {
      setNote(s.state === "locked" ? t("world.locked", { zone: s.zone.name_vi, lv: s.zone.min_level, now: myLevel }) : t("world.soon", { zone: s.zone.name_vi }));
      walk(s.plot.door);
      return;
    }
    setNote(""); setGoing(s.zone.name_vi);
    const arrive = () => { cancelTrip(); pickRef.current(s.zone.zone_id); };
    walk(s.plot.door, arrive);
    timer.current = setTimeout(arrive, 3_500); // khung cảnh đang ngoài màn hình (ngừng vẽ) hoặc máy quá chậm vẫn vào được bài
  }, [busy, cancelTrip, myLevel, walk]);

  const nearSpot = spots.find((s) => s.zone.zone_id === near);
  const enter = nearSpot?.state === "open" && !going ? nearSpot : null;
  const tapGround = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 10 || busy) return; cancelTrip(); setNote(""); walk({ x: e.point.x, z: e.point.z }); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const k = e.key.toLowerCase();
    if (k in KEYS) { e.preventDefault(); if (going) cancelTrip(); ctl.current.keys.add(k); }
    else if (e.key === "Enter" && enter) { e.preventDefault(); visit(enter); }
  };

  return (
    <section className="town" aria-labelledby="zones-h">
      <div ref={box} className="town-view" tabIndex={0} role="group" aria-label={t("world.canvas")} aria-describedby="town-hint"
        onKeyDown={onKey} onKeyUp={(e) => ctl.current.keys.delete(e.key.toLowerCase())} onBlur={() => ctl.current.keys.clear()}>
        <Canvas flat dpr={startDpr()} frameloop={visible ? "always" : "never"} camera={{ fov: 46, near: 2, far: 90, position: [lastPos.x * 0.8, 9.5, lastPos.z * 0.8 + 13] }} gl={{ antialias: true, powerPreference: "low-power" }} aria-hidden>
          <color attach="background" args={["#8fd3ff"]} />
          <fog attach="fog" args={["#8fd3ff", 34, 72]} />
          <Lights sky="#e6f6ff" ground="#6aa860" />
          <group dispose={null}>
            <mesh geometry={GEO.DISC} scale={90} visible={false} onClick={tapGround} />
            <Plaza spots={spots} />
            <Trees />
            {spots.map((s) => (
              <group key={s.zone.zone_id} position={[s.plot.x, 0, s.plot.z]} rotation={[0, s.plot.ry, 0]} onClick={(e) => { if (e.delta > 10) return; e.stopPropagation(); visit(s); }}
                onPointerOver={() => { if (box.current) box.current.style.cursor = "pointer"; }} onPointerOut={() => { if (box.current) box.current.style.cursor = ""; }}>
                <Building zone={s.zone.zone_id} state={s.state} lit={s.lit} />
              </group>
            ))}
            <Player ctl={ctl} equipped={equipped} spots={spots} onNear={setNear} />
          </group>
          <LabelSync spots={spots} els={els} />
          <PerfGuard onSlow={() => setSlow(true)} />
          <ContextGuard onLost={markView3DFailed} />
        </Canvas>
        <div className="town-labels" aria-hidden>
          {spots.map((s) => (
            <span key={s.zone.zone_id} ref={(el) => { if (el) els.current.set(s.zone.zone_id, el); else els.current.delete(s.zone.zone_id); }} className={`town-label ${s.state} ${current === s.zone.zone_id ? "current" : ""}`} style={{ ["--zc" as string]: `var(--zone-${s.zone.zone_id.toLowerCase()}, var(--violet))` }}>
              {s.zone.name_vi}{s.state === "locked" && <small>{t("world.need_lv", { lv: s.zone.min_level })}</small>}
            </span>
          ))}
        </div>
        <div className="town-status">
          <p role="status" className={going || note ? "town-toast" : "sr-only"}>{going ? t("world.going", { zone: going }) : note}</p>
          {enter && <GameButton variant="warn" loading={busy} onClick={() => visit(enter)}>{t("world.enter", { zone: enter.zone.name_vi })}</GameButton>}
        </div>
      </div>
      {slow && <p role="status" className="card inset text-sm flex items-center justify-between gap-3 flex-wrap">{t("world.slow")}<GameButton size="sm" variant="alt" onClick={() => setViewPref("2d")}>{t("world.to_2d")}</GameButton></p>}
      <p id="town-hint" className="text-xs muted text-center">{t("world.hint")}</p>
      <ol className="town-chips" aria-label={t("home.zones")}>
        {spots.map((s) => (
          <li key={s.zone.zone_id}>
            <button className={`town-chip ${s.state} ${current === s.zone.zone_id && s.state === "open" ? "current" : ""}`} style={{ ["--zc" as string]: `var(--zone-${s.zone.zone_id.toLowerCase()}, var(--violet))` }} disabled={busy} onClick={() => visit(s)}>
              <Art emoji={s.state === "locked" ? "🔒" : ICON[s.zone.zone_id] ?? "🗺️"} size={30} />
              <span className="min-w-0"><span className="block font-extrabold">{s.zone.name_vi}</span>
                <span className="block text-xs muted">{s.state === "soon" ? t("home.soon") : s.state === "locked" ? t("home.unlock_at", { lv: s.zone.min_level }) : s.zone.played ? t("home.zone_progress", { a: s.zone.played, b: s.zone.lesson_count }) : t("home.lessons_n", { n: s.zone.lesson_count })}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
