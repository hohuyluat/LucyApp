"use client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { findPath, type FeelingId, type Spot2 } from "@lucy/game-engine";
import type { WornItem } from "@/components/ui/Mascot";
import { shot } from "@/lib/foley";
import { actNow, arrived, type HouseState } from "@/lib/home-store";
import { AT_BEAK, BITE, ease, SIP } from "./acting";
import { Dish, Food, isDrink, Morsel, onDish } from "./Foods";
import { AT, FLOOR, ground, LAP, LAP_VIEW, MARKS, seatOf, TV_TALL, TV_VIEWS, WIDE, type P3, type Seat } from "./house-plan";
import { Broom } from "./HouseSet";
import { Blob } from "./parts";
import { hero3d } from "./people";
import { Person, type Motion } from "./Person";
import { usePanelView, type Speaking } from "./RoomStage";
import { OpenBook, TOOLS } from "./Tools";
import { Pet } from "./Wear";

export interface Eating { act: "eat" | "drink"; w: string; /** phần còn lại của từng món */ left: { w: string; left: number }[]; full: boolean }
/** Ăn từng miếng thật: mỗi lần đưa lên mỏ thì món vơi đi một phần. Bữa ăn thì lần lượt từng món, đồ uống sau cùng. */
export function useEating(h: HouseState): Eating | null {
  const p = h.play, on = !!p && h.on && !h.over && (p.did.act === "eat" || p.did.act === "drink"), n = p?.n ?? 0, [k, setK] = useState(0);
  const plan = useMemo(() => {
    if (!p || !on) return [];
    const many = p.food.length > 1; let t = 0;
    return [...p.food].sort((a, b) => Number(isDrink(a)) - Number(isDrink(b))).flatMap((w) => { const d = isDrink(w), bites = d ? (many ? 1 : 2) : many ? 2 : 3; return Array.from({ length: bites }, (_, i) => { const at = t + (d ? 0.9 : AT_BEAK); t += d ? SIP : BITE; return { w, at, end: t, left: 1 - (i + 1) / bites }; }); });
  }, [n, on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setK(0); const ids = plan.map((b, i) => setTimeout(() => setK(i + 1), b.at * 1000)); return () => ids.forEach(clearTimeout); }, [plan]);
  const [part, setPart] = useState(0);
  useEffect(() => { setPart(0); const ids = plan.map((b, i) => setTimeout(() => setPart(i + 1), b.end * 1000)); return () => ids.forEach(clearTimeout); }, [plan]);
  if (!plan.length) return null;
  const now = plan[Math.min(part, plan.length - 1)]!, left = new Map(plan.map((b) => [b.w, 1])); plan.slice(0, k).forEach((b) => left.set(b.w, b.left));
  return { act: isDrink(now.w) ? "drink" : "eat", w: now.w, left: [...left].map(([w, l]) => ({ w, left: l })), full: k <= part };
}

/* ---------- ký hiệu bay trên đầu ---------- */
const glyphs = new Map<string, THREE.Texture>();
const glyph = (s: string, c: string) => {
  const k = s + c; let t = glyphs.get(k); if (t) return t;
  const cv = document.createElement("canvas"); cv.width = cv.height = 96; const g = cv.getContext("2d")!; g.font = '900 72px "Nunito Variable", ui-rounded, system-ui, sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 10; g.lineJoin = "round"; g.strokeStyle = "rgba(30,20,50,.55)"; g.strokeText(s, 48, 52); g.fillStyle = c; g.fillText(s, 48, 52);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; glyphs.set(k, t); return t;
};
const EMOTE: Record<string, [string, string]> = { sleep: ["Z", "#dfe6ff"], music: ["♪", "#ffe08a"], love: ["♥", "#ff8fa3"], think: ["?", "#ffffff"] };
export function Emotes({ kind, position, s = 0.42 }: { kind: string | null; position?: P3; s?: number }) {
  const g = useRef<THREE.Group>(null), last = useRef("sleep"); if (kind) last.current = kind;
  const [ch, c] = EMOTE[last.current]!, k = useRef(0), mats = useMemo(() => [0, 1, 2].map(() => new THREE.SpriteMaterial({ map: glyph(ch, c), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })), [ch, c]);
  useFrame(({ clock }, dt) => { k.current += ((kind ? 1 : 0) - k.current) * Math.min(1, dt * 4); if (!g.current) return; g.current.visible = k.current > 0.02; g.current.children.forEach((o, i) => { const q = (clock.elapsedTime * 0.36 + i / 3) % 1; o.position.set(0.25 + Math.sin(q * 5 + i * 2) * 0.16 + q * 0.3, q * 1.1, 0); o.scale.setScalar(s * (0.5 + q * 0.6)); mats[i]!.opacity = k.current * Math.sin(Math.PI * q); }); });
  return <group ref={g} position={position} visible={false}>{mats.map((m, i) => <sprite key={i} material={m} raycast={() => null} />)}</group>;
}
const emoteOf = (act: string, feel: FeelingId): string | null => (act === "sleep" ? "sleep" : ["sing", "guitar", "dance", "listen"].includes(act) ? "music" : act === "hug" || act === "cheer" ? "love" : act === "think" ? "think" : act === "idle" && feel === "SLEEPY" ? "sleep" : null);

/* ---------- Lucy đi lại, ngồi, nằm và làm việc ---------- */
type Step = { k: "walk"; to: Spot2; v: number } | { k: "hop"; to: P3; ry: number | null; /** ghế sẽ ngồi khi nhảy tới */ onto: Seat | null };
interface Body { x: number; y: number; z: number; ry: number; steps: Step[]; hop: { x: number; y: number; z: number; ry: number; t: number } | null; /** ghế ĐANG ngồi (đã lên hẳn) */ seat: Seat | null; n: number; told: boolean; view: { cam: P3; aim: P3 }; exit: number }
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const TALK_VIEW: { cam: P3; aim: P3 } = { cam: [4.6, 2.7, 9.7], aim: [5.2, 1.4, 3.9] }, TALK_AT: Spot2 = [4.5, 4.2];
const SOCIAL = new Set(["idle", "smile", "wave", "laugh", "nod", "shake", "talk", "sing", "cry", "think", "cheer", "sit"]);

export function Actor({ house, items, feel, talking, speaking, sound, bubble, onOut }: { house: HouseState; items: WornItem[]; feel: FeelingId; talking: boolean; speaking: Speaking; sound: boolean; /** khung lời nói (HTML) bám theo đầu Lucy */ bubble: RefObject<HTMLDivElement | null>; onOut: () => void }) {
  const camera = useThree((s) => s.camera), size = useThree((s) => s.size), wide = usePanelView(), hero = useRef<THREE.Group>(null), motion = useRef<Motion>({ run: 0, air: false, mood: "idle" });
  const B = useRef<Body>({ x: 0, y: 0, z: 6.6, ry: Math.PI, steps: [{ k: "walk", to: [0, 4.3], v: 2.6 }], hop: null, seat: null, n: 0, told: true, view: WIDE, exit: 0 });
  const eye = useRef(new THREE.Vector3(...WIDE.cam)), look = useRef(new THREE.Vector3(...WIDE.aim)), V = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), gaze: new THREE.Vector3(), head: new THREE.Vector3() }), []);
  const eat = useEating(house), live = useRef({ house, feel, talking, speaking, sound, onOut, eat }); live.current = { house, feel, talking, speaking, sound, onOut, eat };
  const wasTalking = useRef(false);

  /** Lên kế hoạch đi: rời ghế, vòng qua đồ đạc, tới nơi, trèo lên ghế. */
  const plan = (b: Body, h: HouseState) => {
    const p = h.play!, did = p.did, seat = seatOf(did.home); b.n = p.n; b.told = false; b.exit = 0;
    if (!did.ok) { if (b.steps.length > 1 && !seat) b.steps = b.steps.slice(0, 1); return; }
    // đang nhảy dở thì nhảy cho xong rồi mới đi tiếp từ chỗ đáp
    const mid = b.hop && b.steps[0]?.k === "hop" ? b.steps[0] : null, S: Step[] = mid ? [mid] : [], old = mid ? mid.onto : b.seat;
    let here: Spot2 = mid ? [mid.to[0], mid.to[2]] : [b.x, b.z];
    if (old && old !== seat) { const same = seat && old.from[0] === seat.from[0] && old.from[1] === seat.from[1]; if (!same) { S.push({ k: "hop", to: [old.from[0], ground(...old.from), old.from[1]], ry: null, onto: null }); here = old.from; } }
    if (seat) { if (seat !== old) { if (Math.hypot(here[0] - seat.at[0], here[1] - seat.at[1]) > 0.8 && !(old && old.from[0] === seat.from[0])) for (const q of findPath(FLOOR, here, seat.from)) S.push({ k: "walk", to: q, v: 3.1 }); S.push({ k: "hop", to: [seat.at[0], seat.y, seat.at[1]], ry: seat.ry, onto: seat }); } b.view = seat; }
    else if (did.go === "around") { for (let i = 0, at = here; i < LAP.length; i++) { for (const q of findPath(FLOOR, at, LAP[i]!)) S.push({ k: "walk", to: q, v: did.act === "run" ? 5.4 : 2.5 }); at = LAP[i]!; } b.view = LAP_VIEW; }
    else if (did.go) { const m = MARKS[did.act === "sweep" ? "broom" : did.go] ?? MARKS.here!, at = did.go === "broom" && did.act !== "sweep" ? ([8.75, 3.3] as Spot2) : m.at; for (const q of findPath(FLOOR, here, at)) S.push({ k: "walk", to: q, v: 3.1 }); b.view = did.go === "broom" && did.act !== "sweep" ? { cam: [7.6, 2.8, 8.9], aim: [8.6, 1.2, 3.2] } : m; }
    else if (b.view === WIDE || b.view === LAP_VIEW) b.view = { cam: [here[0], 2.9, here[1] + 6.2], aim: [here[0], 1.15, here[1]] };
    b.steps = S;
  };

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.08), b = B.current, L = live.current, h = L.house, p = h.play, H = hero.current, m = motion.current;
    if (L.talking !== wasTalking.current) { wasTalking.current = L.talking; if (L.talking) { const mid = b.hop && b.steps[0]?.k === "hop" ? b.steps[0] : null, on = mid ? mid.onto : b.seat, out: Step[] = [...(mid ? [mid] : []), ...(on ? [{ k: "hop", to: [on.from[0], 0, on.from[1]], ry: null, onto: null } as Step] : [])], at: Spot2 = on ? on.from : mid ? [mid.to[0], mid.to[2]] : [b.x, b.z]; b.steps = [...out, ...findPath(FLOOR, at, TALK_AT).map((to) => ({ k: "walk", to, v: 3.4 }) as Step)]; } }
    if (p && p.n !== b.n) plan(b, h);
    const s = b.steps[0]; let run = 0, air = false;
    if (s?.k === "walk") {
      const dx = s.to[0] - b.x, dz = s.to[1] - b.z, d = Math.hypot(dx, dz), q = Math.min(d, dt * s.v);
      if (d > 0.03) { b.x += (dx / d) * q; b.z += (dz / d) * q; b.ry += turn(Math.atan2(dx, dz) - b.ry) * Math.min(1, dt * 10); run = s.v > 4 ? 1 : 0.72; }
      if (d - q < 0.05) b.steps.shift();
      b.y += (ground(b.x, b.z) - b.y) * Math.min(1, dt * 12);
    } else if (s) {
      b.seat = null; b.hop ??= (shot("hop", L.sound), { x: b.x, y: b.y, z: b.z, ry: b.ry, t: 0 });
      const o = b.hop, k = Math.min(1, (o.t += dt / 0.58)), e = ease(0, 1, k); air = k < 0.86;
      b.x = o.x + (s.to[0] - o.x) * e; b.z = o.z + (s.to[2] - o.z) * e; b.y = o.y + (s.to[1] - o.y) * e + Math.sin(Math.PI * k) * (0.42 + Math.abs(s.to[1] - o.y) * 0.25);
      b.ry = s.ry === null ? b.ry + turn(Math.atan2(s.to[0] - o.x, s.to[2] - o.z) - b.ry) * Math.min(1, dt * 9) : o.ry + turn(s.ry - o.ry) * e;
      if (k >= 1) { b.hop = null; b.y = s.to[1]; b.seat = s.onto; b.steps.shift(); }
    }
    const still = !b.steps.length;
    if (still && !b.told && p && !L.talking) { b.told = true; arrived(p.n); }
    // ra khỏi nhà: bước tiếp qua cửa rồi mới sang thị trấn
    if (still && h.on && p?.did.act === "out" && !h.over) { if (!b.exit) b.exit = clock.elapsedTime; b.steps = [{ k: "walk", to: [0.2, -10.5], v: 2.6 }]; }
    if (b.exit && clock.elapsedTime - b.exit > 1.1) { b.exit = -1; L.onOut(); }

    const act = L.talking ? "idle" : still || b.exit ? (h.on || h.over ? (L.eat?.act ?? actNow(h)) : "idle") : "idle", mark = !b.seat && p?.did.go && h.on && !h.over ? MARKS[p.did.act === "sweep" ? "broom" : p.did.go] : null;
    if (still && !b.seat) {
      const f: Spot2 = L.talking ? AT.mom : mark ? mark.face : [camera.position.x, camera.position.z];
      b.ry += turn(Math.atan2(f[0] - b.x, f[1] - b.z) - b.ry) * Math.min(1, dt * 6); b.y += (ground(b.x, b.z) - b.y) * Math.min(1, dt * 12);
    }
    m.run += (run - m.run) * Math.min(1, dt * 10); m.air = air; m.act = act; m.talk = L.speaking === "you"; m.feel = L.feel; m.posture = still && b.seat ? h.home.posture : "STAND"; m.prop = b.seat ? (h.home.seat === "bed" ? 0.3 : 0.2) : 0;
    m.gaze = !still ? null : act === "watch" ? V.gaze.set(-3.9, 1.65, 0.3) : L.talking ? V.gaze.set(AT.mom[0], 1.6, AT.mom[1]) : mark?.gaze ? V.gaze.set(...mark.gaze) : p?.did.act === "hug" && !h.over ? V.gaze.set(AT.mom[0], 1.7, AT.mom[1]) : SOCIAL.has(act) && m.posture !== "LIE" ? V.gaze.copy(camera.position) : null;
    if (H) { H.position.set(b.x, b.y, b.z); H.rotation.y = b.ry; }

    // máy quay: bám theo lúc đi, vào gần khi đang làm; xem ti vi thì đổi góc như phim
    const watch = act === "watch" && still, tall = size.width < size.height, near = { cam: [b.x * 0.8, 2.9, b.z + 5.4] as P3, aim: [b.x, 1.25, b.z] as P3 }, V1 = L.talking ? TALK_VIEW : watch ? (tall ? TV_TALL : TV_VIEWS)[Math.floor((clock.elapsedTime / 8) % 3)]! : p ? b.view : WIDE, V0 = tall && V1 === WIDE ? near : V1, far = still || V1 === WIDE && tall ? 0 : Math.min(1, Math.hypot(b.x - V0.aim[0], b.z - V0.aim[2]) / 6);
    const t = clock.elapsedTime, k = 1 - Math.exp(-dt * (still ? 2.6 : 2)), A = V.a.set(V0.aim[0] + (b.x - V0.aim[0]) * far * 0.62, V0.aim[1], V0.aim[2] + (b.z - V0.aim[2]) * far * 0.62), C = V.b.set(V0.cam[0] + Math.sin(t * 0.3) * 0.16, V0.cam[1] + far * 1.3, V0.cam[2] + far * 3.4);
    if (!wide) C.sub(A).multiplyScalar(tall ? (watch ? 1 : 1.1) : 1.05).add(A);
    eye.current.lerp(C, k); look.current.lerp(A, k); camera.position.copy(eye.current); camera.lookAt(look.current);
    // khung lời nói: bám trên đầu Lucy
    const el = bubble.current;
    if (el) { camera.updateMatrixWorld(); V.head.set(b.x, b.y + (m.posture === "LIE" ? 1.35 : m.posture === "SIT" ? 1.72 : 2.05), b.z).project(camera); const half = el.offsetWidth / 2, left = (size.width >= 768 ? 104 : 6) + half, right = (wide ? size.width * 0.46 : size.width - 6) - half, x = (V.head.x * 0.5 + 0.5) * size.width, y = (-V.head.y * 0.5 + 0.5) * size.height; el.style.transform = `translate(${Math.max(left, Math.min(right, x)).toFixed(1)}px, ${Math.max(70, y).toFixed(1)}px) translate(-50%, -100%)`; el.style.visibility = V.head.z < 1 ? "visible" : "hidden"; }
  });

  const act = actNow(house), hand = house.shown.hand, tool = act in TOOLS && TOOLS[act as keyof typeof TOOLS] && act !== "press" && (house.on || house.over), cooking = act === "cook" && !house.over;
  const hold = eat ? (house.play!.from === "table" ? (isDrink(eat.w) ? <Food w={eat.w} left={eat.left.find((x) => x.w === eat.w)!.left} /> : <Morsel w={eat.w} full={eat.full} />) : <Food w={eat.w} cooked left={eat.left.find((x) => x.w === eat.w)!.left} />)
    : act === "wash" && (house.play?.cmd.x === "plate" || house.play?.cmd.x === "cup") ? <group>{house.play.cmd.x === "plate" ? <group rotation={[1.1, 0, 0]} scale={0.85}><Dish /></group> : <Food w="tea" left={0} />}{TOOLS.wash}</group>
    : tool || cooking || !hand ? undefined : hand.w === "book" ? <OpenBook /> : hand.w === "broom" ? <group position={[0, -0.9, 0]} scale={0.62}><Broom /></group> : hand.w === "cup" ? <Food w="water" left={0} /> : <group position={[0, -0.08, 0]}>{hand.cooked && onDish(hand.w) && <Dish />}<group position={[0, hand.cooked && onDish(hand.w) ? 0.03 : 0, 0]}><Food w={hand.w} cooked={hand.cooked} /></group></group>;
  return <group ref={hero}><Blob r={0.7} /><Person motion={motion} look={hero3d()} items={items} hold={hold} /><group position={[1.05, 0, -0.3]}>{!house.home.seat && <Pet items={items} />}</group><Emotes kind={house.on || house.over ? emoteOf(act, feel) : null} position={[0.35, house.home.posture === "LIE" ? 1.15 : 1.75, house.home.posture === "LIE" ? -0.7 : 0]} /></group>;
}
