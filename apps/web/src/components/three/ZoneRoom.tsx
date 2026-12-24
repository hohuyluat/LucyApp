"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace, type Group } from "three";
import type { Npc } from "@lucy/game-engine";
import { t } from "@/i18n";
import type { WornItem } from "@/components/ui/Mascot";
import { markView3DFailed } from "@/lib/view3d";
import type { ZoneSpace, ZoneTab } from "@/lib/zone-space";
import { Animal } from "./Animal";
import { Clouds } from "./Env";
import { Glow, Round } from "./kit";
import type { Pose } from "./Owl";
import { Ball, Box, Cone, ContextGuard, Disc, Lights, PerfGuard, startDpr, Tube } from "./parts";
import { roomOf } from "./RoomProps";
import { Host, hostOf, stopAt, Walker, type Speaking, type Stop } from "./RoomStage";
import { Touch, TouchCtx, type TouchApi } from "./Touch";

type Draw = (g: CanvasRenderingContext2D, img: HTMLImageElement | null) => void;
/** Texture vẽ bằng canvas, vẽ lại khi ảnh tải xong. `key` đổi thì dựng texture mới. */
function useCanvasTex(w: number, h: number, key: string, src: string | null, draw: Draw) {
  const paint = useRef(draw); paint.current = draw;
  const tex = useMemo(() => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; x.anisotropy = 4; paint.current(c.getContext("2d")!, null); return x; }, [w, h, key]);
  useEffect(() => {
    if (!src) return;
    let live = true; const img = new Image();
    img.onload = () => { if (!live) return; paint.current((tex.image as HTMLCanvasElement).getContext("2d")!, img); tex.needsUpdate = true; };
    img.src = src; return () => { live = false; };
  }, [tex, src]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}
const cover = (g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) => { const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k; g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h); };
const FONT = '"Nunito Variable", ui-rounded, system-ui, sans-serif';
const fit = (g: CanvasRenderingContext2D, s: string, max: number, px: number, weight = 900) => { do { g.font = `${weight} ${px}px ${FONT}`; px -= 2; } while (px > 16 && g.measureText(s).width > max); };
function wrapText(g: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, lh: number, lines: number) { let line = "", n = 0; for (const w of s.split(" ")) { if (g.measureText(`${line} ${w}`).width > max && line) { g.fillText(++n === lines ? `${line}…` : line, x, y); if (n === lines) return; y += lh; line = w; } else line = line ? `${line} ${w}` : w; } g.fillText(line, x, y); }
const Panel = ({ tex, w, h, position }: { tex: CanvasTexture; w: number; h: number; position?: [number, number, number] }) => <mesh position={position}><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} /></mesh>;

function Frame({ src, w, x, y, tilt }: { src: string; w: number; x: number; y: number; tilt: number }) {
  const h = w * 0.68, tex = useCanvasTex(720, 490, src, src, (g, img) => { g.fillStyle = "#c9d3ea"; g.fillRect(0, 0, 720, 490); if (img) cover(g, img, 0, 0, 720, 490); });
  return <group position={[x, y, 0.1]} rotation={[0, 0, tilt]}><Round c="#a8693c" s={[w + 0.34, h + 0.34, 0.16]} r={0.06} /><Box c="#fff8ea" s={[w + 0.12, h + 0.12, 0.18]} /><Panel tex={tex} w={w} h={h} position={[0, 0, 0.1]} /></group>;
}
function News({ data }: { data: ZoneSpace }) {
  const a = data.articles[0], src = data.photos[1]?.src ?? data.photos[0]?.src ?? null;
  const tex = useCanvasTex(620, 820, `${a?.title}${src}`, src, (g, img) => {
    g.fillStyle = "#fffaf0"; g.fillRect(0, 0, 620, 820); g.fillStyle = "#1d2748"; g.textAlign = "center"; fit(g, a?.title ?? "", 540, 84); g.fillText(a?.title ?? "", 310, 104);
    g.fillRect(40, 134, 540, 5); g.fillRect(40, 144, 540, 2); g.fillStyle = "#d5dcec"; g.fillRect(40, 168, 540, 300); if (img) cover(g, img, 40, 168, 540, 300);
    g.fillStyle = "#1d2748"; g.textAlign = "left"; g.font = `700 25px ${FONT}`; wrapText(g, a?.text[0] ?? "", 40, 512, 540, 35, 8);
  });
  return <group><Round c="#8a5a34" s={[3.3, 4.2, 0.18]} r={0.08} position={[0, 2.9, 0]} /><Panel tex={tex} w={2.9} h={3.83} position={[0, 2.9, 0.12]} />{[-1.3, 1.3].map((x) => <Box key={x} c="#6b4326" s={[0.18, 3, 0.18]} position={[x, 1.4, -0.12]} />)}<Ball c="#ff4d67" s={0.22} position={[0, 4.85, 0.15]} /></group>;
}
function Chalk({ data }: { data: ZoneSpace }) {
  const G = data.grammar.slice(0, 3);
  const tex = useCanvasTex(900, 600, JSON.stringify(G), null, (g) => {
    g.fillStyle = "#1f5a49"; g.fillRect(0, 0, 900, 600); g.textAlign = "left";
    G.forEach((r, i) => {
      const y = 92 + i * 186, u = r.uses[0]!, words = `${u.before} ${u.target}`.trim().split(" ").slice(-5), last = words.length - 1;
      g.fillStyle = "#ffe08a"; fit(g, t(`zone.rule.${r.rule}`), 800, 50); g.fillText(t(`zone.rule.${r.rule}`), 50, y);
      g.font = `700 42px ${FONT}`; let x = 50; words.forEach((w, k) => { g.fillStyle = k === last ? "#7dffc9" : "#ffffff"; g.fillText(w, x, y + 66); const m = g.measureText(`${w} `).width; if (k === last) g.fillRect(x, y + 78, m - 12, 5); x += m; });
    });
  });
  return <group><Round c="#a8693c" s={[5, 3.5, 0.18]} r={0.08} position={[0, 3.1, 0]} /><Panel tex={tex} w={4.7} h={3.13} position={[0, 3.12, 0.12]} /><Box c="#c98650" s={[4.6, 0.12, 0.36]} position={[0, 1.38, 0.2]} />{["#ffffff", "#ffd35c", "#ff8fb4"].map((c, i) => <Tube key={c} c={c} s={[0.09, 0.42, 0.09]} rotation={[0, 0, Math.PI / 2]} position={[-1.2 + i * 0.6, 1.49, 0.24]} />)}</group>;
}
function WordCard({ w, i, n, on }: { w: ZoneSpace["words"][number]; i: number; n: number; on: boolean }) {
  const ref = useRef<Group>(null), src = w.photo?.src ?? null;
  const tex = useCanvasTex(420, 480, w.word, src, (g, img) => {
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 420, 480); g.fillStyle = "#e3e9fb"; g.fillRect(18, 18, 384, 330); g.textAlign = "center"; g.textBaseline = "alphabetic";
    if (img) cover(g, img, 18, 18, 384, 330); else { g.fillStyle = "#1d2748"; g.textBaseline = "middle"; const s = w.emoji ?? w.meaning_vi; if (w.emoji) g.font = "200px serif"; else fit(g, s, 340, 72); g.fillText(s, 210, 195); g.textBaseline = "alphabetic"; }
    g.fillStyle = "#1d2748"; fit(g, w.word, 380, 66); g.fillText(w.word, 210, 428);
  });
  useFrame(({ clock, camera }) => {
    const e = clock.elapsedTime * 0.22 + (i / n) * Math.PI * 2, g = ref.current; if (!g) return;
    g.position.set(Math.sin(e) * 2.35, 1.95 + Math.sin(clock.elapsedTime * 1.3 + i) * 0.1, Math.cos(e) * 2.35); g.lookAt(camera.position.x, g.position.y, camera.position.z); g.scale.setScalar(on ? 1.12 : 1);
  });
  return <group ref={ref}><Round c="#7250ff" s={[1.5, 1.7, 0.1]} r={0.05} /><Panel tex={tex} w={1.36} h={1.555} position={[0, 0, 0.07]} /></group>;
}

const DOCTOR: Npc = { id: "DOC", name: "", species: "bear", color: "#c99a6b", work: "HEALTH", shift: 2 };
const STILL = { current: { run: 0, talk: false, wave: false } };
/** Chỗ Lucy đứng và góc máy của từng mục. */
const WIDE: Stop = { at: [0, 4.2], cam: [0, 8.2, 21], look: [0, 2.4, -1] };
const HOST_AT: [number, number] = [-3.6, 4.2];
const STOPS: Record<ZoneTab, Stop> = {
  explore: WIDE,
  talk: { at: [-1.5, 4.9], cam: [-1.6, 3.4, 11], look: [-2.6, 1.7, 3.6] },
  photos: { at: [0, -3], cam: [0, 4, 6.6], look: [0, 3.2, -6] },
  news: { at: [7.5, 1.6], cam: [0.9, 3.7, 4.6], look: [8.6, 2.7, -0.6] },
  words: { at: [2.9, 2.5], cam: [0, 4.4, 11], look: [0, 1.7, 0] },
  grammar: { at: [-7.2, 2.1], cam: [-0.6, 3.7, 4.8], look: [-8.6, 2.8, -0.6] },
  quiz: { at: [1.6, 3.6], cam: [0.4, 3.6, 10.4], look: [0.8, 1.9, 1] },
};

export interface ZoneRoomProps { data: ZoneSpace; tab: ZoneTab | null; items: WornItem[]; onPick: (t: ZoneTab) => void; /** từ đang xem ở mục Khám phá */ word: string | null; onWord: (w: string) => void; speaking: Speaking; pose: Pose; live: boolean }

function Room({ data, tab, items, onPick, word, onWord, speaking, pose, live }: ZoneRoomProps) {
  const id = data.zone.zone_id, { look: L, items: deco } = roomOf(id), host = live ? hostOf(id) : undefined;
  const words = useMemo(() => [...data.words].sort((x, y) => Number(!!(y.photo || y.emoji)) - Number(!!(x.photo || x.emoji))).slice(0, 6), [data]), shots = data.photos.slice(0, 3);
  const api = useMemo<TouchApi>(() => ({ hit: () => {}, at: new Map() }), []); api.hit = onWord;
  const [spot, setSpot] = useState<Stop | null>(null);
  useEffect(() => { const o = word && (tab === "explore" || !tab) ? api.at.get(word) : null; setSpot(o ? stopAt(o) : null); }, [word, tab, api]);
  const stop = spot ?? (tab ? STOPS[tab] : WIDE), face: [number, number] | null = spot ? [spot.look[0], spot.look[2]] : tab === "talk" ? HOST_AT : null;
  const hit = (k: ZoneTab) => ({ onClick: (e: { stopPropagation: () => void; delta: number }) => { if (e.delta > 12) return; e.stopPropagation(); onPick(k); }, onPointerOver: () => { document.body.style.cursor = "pointer"; }, onPointerOut: () => { document.body.style.cursor = ""; } });
  useEffect(() => () => { document.body.style.cursor = ""; }, []);
  return (
    <group dispose={null}>
      <Box c={L.floor} s={[20, 0.4, 15]} position={[0, -0.2, 0]} /><Box c="#7a5a86" s={[20.6, 1.2, 15.6]} position={[0, -1, 0]} /><Cone c="#6a4d76" s={[19, 8, 15]} rotation={[Math.PI, 0, 0]} position={[0, -5.4, 0]} />
      {Array.from({ length: 9 }, (_, i) => <Box key={i} c={L.trim} opacity={0.14} s={[0.05, 0.02, 15]} position={[-8 + i * 2, 0.012, 0]} />)}
      <Disc c={L.rug} s={8.4} position={[0, 0.02, 0.2]} /><Disc c="#ffffff" opacity={0.35} s={7} position={[0, 0.03, 0.2]} />
      <Box c={L.wall} s={[20, 7, 0.4]} position={[0, 3.5, -7.3]} />{[-1, 1].map((d) => <Box key={d} c={L.wall} s={[0.4, 7, 9]} position={[d * 9.8, 3.5, -2.8]} />)}
      <Box c={L.trim} s={[20, 0.5, 0.5]} position={[0, 0.25, -7.2]} /><Box c={L.trim} s={[20.2, 0.3, 0.6]} position={[0, 7.05, -7.3]} />{[-1, 1].map((d) => <group key={d}><Box c={L.trim} s={[0.5, 0.5, 9]} position={[d * 9.7, 0.25, -2.8]} /><Box c={L.trim} s={[0.6, 0.3, 9]} position={[d * 9.8, 7.05, -2.8]} /></group>)}
      <TouchCtx.Provider value={live ? api : null}>
        {deco}
        {host && (id === "HEALTH" ? <Touch w="nurse"><Host npc={host} at={HOST_AT} ry={0.35} talking={tab === "talk"} speaking={speaking} onMeet={() => onPick("talk")} /></Touch> : <Host npc={host} at={HOST_AT} ry={0.35} talking={tab === "talk"} speaking={speaking} onMeet={() => onPick("talk")} />)}
        {live && id === "HEALTH" && <Touch w="doctor" dot={[5.2, 2.8, 4.4]}><group position={[5.2, 0, 4.4]} rotation={[0, -0.4, 0]}><Animal npc={DOCTOR} motion={STILL} /></group></Touch>}
      </TouchCtx.Provider>
      <group position={[0, 0, -7]} {...hit("photos")}>{shots[0] && <Frame src={shots[0].src} w={3.9} x={0} y={4.1} tilt={0} />}{shots[1] && <Frame src={shots[1].src} w={2.7} x={-3.75} y={4.5} tilt={0.03} />}{shots[2] && <Frame src={shots[2].src} w={2.7} x={3.75} y={4.5} tilt={-0.03} />}</group>
      <group position={[8.75, 0, -0.6]} rotation={[0, -Math.PI / 2 + 0.25, 0]} {...hit("news")}><News data={data} /></group>
      <group position={[-8.75, 0, -0.6]} rotation={[0, Math.PI / 2 - 0.25, 0]} {...hit("grammar")}><Chalk data={data} /></group>
      <group {...hit("words")}><Tube c={L.trim} s={[3.4, 0.3, 3.4]} position={[0, 0.15, 0]} /><Tube c="#ffffff" s={[2.9, 0.14, 2.9]} position={[0, 0.36, 0]} /><Glow c="#ffe9a8" s={6} opacity={0.35} position={[0, 1.2, 0]} />{/* đang xem một vật thì cất vòng thẻ từ đi cho khỏi che */ !spot && words.map((w, i) => <WordCard key={w.word} w={w} i={i} n={words.length} on={tab === "words"} />)}</group>
      <Walker stop={stop} items={items} pose={pose} face={face} speaking={speaking} />
    </group>
  );
}

/** Phòng chủ đề 3D của một vùng học: đồ vật đúng chủ đề, tường tranh, giá báo, bảng phấn ngữ pháp và vòng thẻ từ. Chạm vào đâu Lucy tới đó và mở mục ấy ở bảng HTML bên cạnh. */
export default function ZoneRoom(p: ZoneRoomProps) {
  const { data } = p, { look } = roomOf(data.zone.zone_id), [ready, setReady] = useState(false);
  useEffect(() => { document.fonts?.ready.then(() => setReady(true), () => setReady(true)); }, []); // chữ trên bảng vẽ bằng font của app
  return (
    <div className="stage3d" aria-hidden style={{ touchAction: "pan-y" }}>
      <Canvas flat dpr={startDpr()} camera={{ fov: 46, near: 0.3, far: 140, position: [0, 7, 17] }} gl={{ antialias: true }}>
        <color attach="background" args={[look.sky]} /><fog attach="fog" args={[look.sky, 45, 110]} /><Lights sky={look.light} ground={look.wall} />
        {ready && <Room {...p} />}<Clouds r={34} y={8} />
        <PerfGuard /><ContextGuard onLost={markView3DFailed} />
      </Canvas>
    </div>
  );
}
