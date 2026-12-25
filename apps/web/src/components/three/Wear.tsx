"use client";
import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { WornItem } from "@/components/ui/Mascot";
import { BABIES, Dragon, useSpine } from "./Dragon";
import { Eye, eyeRig, setEye } from "./Eye";
import { ARM_R, FORE, headAt, torsoAt, UPPER } from "./figure";
import { Fur } from "./Fur";
import { mat, natural, type Kind } from "./look";
import { Ball, Blob, Box } from "./parts";
import { oval, peltMap } from "./plumage";
import { Solid, turned, type Part, type V3 } from "./Solid";

/**
 * Quần áo, phụ kiện và thú cưng của Lucy theo sku; hình 2D tương ứng ở ui/Mascot.tsx. Khung avatar (FRAME_*) chỉ có ở bản 2D.
 * Món đội, đeo ở đầu: gốc = tâm đầu, dựng từ `headAt`. Món trên thân: gốc = giữa hai bàn chân, dựng từ `torsoAt`. Chỉnh số ở figure.ts thì mọi món tự vừa lại.
 */
type P2 = [number, number];
const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const kept = new Map<string, THREE.BufferGeometry>();
const once = (k: string, make: () => THREE.BufferGeometry) => { let g = kept.get(k); if (!g) kept.set(k, (g = make())); return g; };
/** Khối cầu nắn theo hàm. */
const bend = (k: string, f: (x: number, y: number, z: number) => V3, w = 40, h = 28) => once(k, () => { const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position!; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; });
/** Mặt cong theo lưới: `f(u, v)` với u, v từ 0 tới 1 (mặt ngoài là phía u × v). `tile` = số ô vân ngang, dọc. Hai mép trùng nhau thì nối liền pháp tuyến để không lộ đường may. */
const sheet = (k: string, f: (u: number, v: number) => V3, cols: number, rows: number, tile: P2 = [1, 1]) => once(k, () => {
  const p: number[] = [], uv: number[] = [], idx: number[] = [], w = cols + 1, at = (i: number, j: number) => i * w + j;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { p.push(...f(j / cols, i / rows)); uv.push((j / cols) * tile[0], (i / rows) * tile[1]); if (i < rows && j < cols) { const m = at(i, j), n = at(i + 1, j); idx.push(m, m + 1, n, n, m + 1, n + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal!, a = new THREE.Vector3(), b = new THREE.Vector3(), weld = (i: number, j: number) => { if (a.fromArray(p, i * 3).distanceTo(b.fromArray(p, j * 3)) > 1e-4) return; a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z); };
  for (let i = 0; i <= rows; i++) weld(at(i, 0), at(i, cols)); for (let j = 0; j <= cols; j++) weld(at(0, j), at(rows, j));
  return g;
});
/** Dây, viền chạy theo đường cong. */
const cord = (k: string, pts: () => V3[], r: number, closed = false, seg = 90, sides = 7) => once(k, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts().map((p) => new THREE.Vector3(...p)), closed), seg, r, sides, closed));
/** Hạt tròn nhỏ (ít mặt hơn BALL). */
const bead = () => once("bead", () => new THREE.SphereGeometry(0.5, 16, 12));
const Mesh = ({ g, c, m = "fabric", glow = 0, opacity = 1, ...p }: { g: THREE.BufferGeometry; c: string; m?: Kind; glow?: number; opacity?: number; position?: V3; rotation?: V3; scale?: V3 | number }) => <mesh geometry={g} material={mat(c, glow, opacity, m)} castShadow={opacity === 1} receiveShadow dispose={null} {...p} />;
const Skin = ({ g, m }: { g: THREE.BufferGeometry; m: THREE.Material }) => <mesh geometry={g} material={m} castShadow receiveShadow dispose={null} />;
const two = (f: (d: 1 | -1) => ReactNode) => <>{f(-1)}{f(1)}</>;

/* ---------- đo trên người ---------- */
/** Điểm trên mặt đầu: `a` = góc quanh đầu (0 = trước mặt, dương = sang phải cảnh), `q` = góc tính từ đỉnh đầu xuống. */
const skull = (a: number, q: number, grow: number): V3 => headAt(Math.sin(q) * Math.sin(a), Math.cos(q), Math.sin(q) * Math.cos(a), grow);
/** Mép mũ: cao ở trán (`f`), thấp dần về gáy (`b`); hai số từ −1 (cằm) tới 1 (đỉnh đầu). */
const brim = (a: number, f: number, b: number) => Math.acos((f + b) / 2 + ((f - b) / 2) * Math.cos(a));
/** Như `skull` nhưng dưới ngang tai thì rơi thẳng xuống, nằm ngoài tóc đang buông. */
const drop = (a: number, q: number, grow: number): V3 => { const p = skull(a, Math.min(q, Math.PI / 2), grow); return [p[0], q > Math.PI / 2 ? Math.cos(q) * 0.42 : p[1], p[2]]; };
/** Điểm trên ngực ở (x, y), nhô khỏi thân `g`; xuống dưới bụng thì vải rơi thẳng. */
const chest = (X: number, Y: number, g: number): V3 => { const y = Math.min(0.97, Math.max(-0.2, (Y - 0.625) / (0.31 + g))), x = X / torsoAt(1, y, 0, g)[0]; return [X, Y, torsoAt(x, y, Math.sqrt(Math.max(0, 1 - y * y - x * x)), g)[2]]; };
/** Điểm quanh thân ở độ cao Y, nới ra `g`; dưới eo thì vải rơi thẳng và xòe nhẹ chứ không ôm vào. */
const around = (a: number, Y: number, g: number, flare = 0.3): V3 => { const y0 = (Y - 0.625) / (0.31 + g), y = Math.min(0.97, Math.max(-0.2, y0)), r = Math.sqrt(1 - y * y), [x, , z] = torsoAt(Math.sin(a) * r, y, Math.cos(a) * r, g), k = 1 + flare * Math.max(0, -0.2 - y0); return [x * k, Y, z * k]; };

/* ---------- chất liệu riêng ---------- */
const made = new Map<string, THREE.Material>();
const stuff = <M extends THREE.Material>(k: string, make: () => M): M => { let m = made.get(k) as M | undefined; if (!m) made.set(k, (m = make())); return m; };
const css = (c: string, k: number) => natural(c).multiplyScalar(k).getStyle();
/** Len đan thật: mỗi mũi là một chữ V nổi. `rows` = các hàng mũi từ dưới lên, mỗi ký tự một mũi, tra màu trong `pal`. */
const yarn = (rows: string[], pal: Record<string, string>) => stuff(`yarn${rows.join()}${Object.values(pal).join()}`, () => {
  const C = 16, W = rows[0]!.length * C, H = rows.length * C, paint = (tone: (ch: string, k: number) => string) => {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!; g.lineCap = "round";
    rows.forEach((row, r) => [...row].forEach((ch, i) => { g.fillStyle = tone(ch, 0); g.fillRect(i * C, H - (r + 1) * C, C, C); }));
    for (const [k, w] of [[1, 7.4], [2, 5], [3, 2.4]] as const) for (let r = -1; r <= rows.length; r++) [...rows[(r + rows.length) % rows.length]!].forEach((ch, i) => { const x = i * C, y = H - (r + 1) * C; g.strokeStyle = tone(ch, k); g.lineWidth = w; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + C / 2 + d * 5, y + 0.5); g.lineTo(x + C / 2 + d * 2.6, y + C - 0.5); g.stroke(); } });
    return c;
  };
  const wrap = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }, map = wrap(paint((ch, k) => css(pal[ch]!, [0.42, 0.78, 1, 1.12][k]!))); map.colorSpace = THREE.SRGBColorSpace;
  // độ nổi của mũi đan → hướng mặt
  const c = paint((_, k) => `rgb(${[30, 120, 200, 250].map((v) => [v, v, v].join())[k]!})`), g = c.getContext("2d")!, s = g.getImageData(0, 0, W, H).data, o = g.createImageData(W, H), h = (x: number, y: number) => s[(((y + H) % H) * W + ((x + W) % W)) * 4]! / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (h(x - 1, y) - h(x + 1, y)) * 1.3, b = (h(x, y + 1) - h(x, y - 1)) * 1.3, l = Math.hypot(a, b, 1), i = (y * W + x) * 4; o.data[i] = 127.5 + (a / l) * 127.5; o.data[i + 1] = 127.5 + (b / l) * 127.5; o.data[i + 2] = 127.5 + 127.5 / l; o.data[i + 3] = 255; }
  g.putImageData(o, 0, 0); return new THREE.MeshStandardMaterial({ map, normalMap: wrap(c), roughness: 0.96, envMapIntensity: 0.6 });
});
/** Nhung: tối ở mặt chính, sáng lên ở rìa. */
const velvet = (c: string, sheen: string, side: THREE.Side = THREE.FrontSide) => stuff(`velvet${c}${side}`, () => new THREE.MeshPhysicalMaterial({ color: natural(c), roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.42, side }));
/** Vật liệu ở look.ts nhưng nhìn thấy cả hai mặt (mặt trong của áo, của vương miện). */
const lined = (c: string, kind: Kind = "fabric") => stuff(`lined${c}${kind}`, () => { const src = mat(c, 0, 1, kind), m = src.clone(); m.side = THREE.DoubleSide; m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; return m; });

/* ---------- mũ, nơ, kính (gốc = tâm đầu) ---------- */
const CREAM = "#f6ead2", HEARTS = ["aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa", "abaabaabaaba", "aaaaaaaaaaaa", "aaabaaaaaaaa", "aabbbaaaacaa", "abbbbbaaccca", "bbbbbbbaacaa", "bbbbbbbaaaaa", "abbabbaaaaaa", "aaaaaaaaaaaa", "abaabaabaaba", ...Array.from({ length: 8 }, () => "aaaaaaaaaaaa")];
/** Mũ len đan hình trái tim, gấu gập dày, quả bông. */
const Beanie = () => <group>
  <Skin g={sheet("beanie", (u, v) => { const a = u * TAU; return skull(a, (brim(a, 0.46, 0.04) - 0.12) * (1 - v), 0.17 + 0.07 * smooth(0.25, 1, v)); }, 80, 24, [8, 1])} m={yarn(HEARTS, { a: "#4f93c9", b: CREAM, c: "#f29ab2" })} />
  <Skin g={sheet("cuff", (u, v) => { const a = u * TAU, fat = Math.sqrt(Math.sin(Math.PI * v)); return skull(a, brim(a, 0.46, 0.04) + 0.03 - 0.3 * v, 0.12 + 0.12 * fat + 0.013 * fat * Math.cos(a * 42)); }, 168, 10, [84, 7])} m={yarn(["a"], { a: CREAM })} />
  <Fur geo={bend("pom", (x, y, z) => [x * 0.1, y * 0.1, z * 0.1], 18, 12)} id="pompom" color={CREAM} len={0.07} dens={60} position={[0, headAt(0, 1, 0, 0.24)[1] + 0.07, 0]} />
</group>;
/** Nơ lụa hai cánh phồng, buộc lệch một bên tóc. */
const Bow = () => { const [x, y, z] = headAt(0.56, 0.74, 0.37, 0.1); return <group position={[x, y, z]} rotation={[-0.5, 0.42, -0.62]}><Solid id="bow" parts={() => {
  const loop = bend("loop", (x, y, z) => { const t = (x + 1) / 2, w = 0.24 + 0.76 * Math.sin(Math.min(1, t * 1.08) * 2.2) ** 0.75, crease = 0.014 * Math.cos(y * 8) * (1 - t); return [t * 0.2, y * 0.115 * w * (1 + 0.12 * t), z * (0.062 * w + 0.012) + crease * Math.sign(z)]; }, 28, 20);
  const tail = bend("tail", (x, y, z) => { const t = (1 - y) / 2, w = 0.028 + t * 0.042; return [x * w + t * 0.07, -t * (0.2 - 0.045 * (1 - Math.abs(x)) * smooth(0.7, 1, t)), z * 0.01 + 0.016 * Math.sin(t * 5)]; }, 16, 14);
  return [0, Math.PI].flatMap((r, i): Part[] => [{ g: loop, c: "#f2799f", m: "enamel", s: 1, p: [i ? -0.02 : 0.02, 0, 0.012], r: [0, r, i ? -0.1 : 0.1] }, { g: tail, c: "#dd6089", m: "enamel", s: 1, p: [0, -0.02, -0.012], r: [0, r, 0] }]).concat({ g: bend("knot", (x, y, z) => [x * 0.04, y * 0.052, z * 0.05 + 0.004 * Math.cos(x * 7)], 18, 14), c: "#dd6089", m: "enamel", s: 1, p: [0, 0, 0.016] });
}} /></group>; };
/** Mũ giấy hình nón: chấm tròn và sọc xoắn, viền xếp nếp, quả bông. */
const paper = () => stuff("paper", () => {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d")!, C = ["#ffd36b", "#7ccbf2", "#ff8fb3", "#fff6e4"];
  for (let i = -2; i < 10; i++) { g.fillStyle = C[(i + 4) % 4]!; g.beginPath(); g.moveTo(i * 64, 256); g.lineTo(i * 64 + 64, 256); g.lineTo(i * 64 + 192, 0); g.lineTo(i * 64 + 128, 0); g.closePath(); g.fill(); }
  g.fillStyle = "#ffffff"; g.globalAlpha = 0.85; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 83 + (i % 3) * 17) % 512, 30 + ((i * 47) % 210), 7, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, side: THREE.DoubleSide });
});
const PartyHat = () => { const y = headAt(0, 1, 0, 0.09)[1]; return <group>
  <group position={[0.03, y - 0.06, 0]} rotation={[-0.08, 0, -0.12]}>
    <Skin g={sheet("cone", (u, v) => { const a = u * TAU, r = 0.2 * (1 - v) + 0.004; return [Math.sin(a) * r, v * 0.5, Math.cos(a) * r]; }, 48, 6, [2, 1])} m={paper()} />
    <Solid id="ruff" parts={() => [{ g: sheet("frill", (u, v) => { const a = u * TAU, r = 0.19 + 0.05 * Math.sin(v * Math.PI) + 0.014 * Math.sin(a * 16); return [Math.sin(a) * r, 0.045 * (v - 0.5) * 1.6 + 0.012 * Math.cos(a * 16), Math.cos(a) * r]; }, 128, 6), c: "#fff3dc", m: "card", s: 1, p: [0, 0.01, 0] }]} />
    <Fur geo={bend("pom2", (x, y, z) => [x * 0.05, y * 0.05, z * 0.05], 16, 10)} id="pom2" color="#ff7fa9" len={0.05} dens={70} position={[0, 0.52, 0]} />
  </group>
</group>; };
/** Mũ phi công bằng da có hai tai che, lót lông cừu, kính bay đẩy lên trán. */
const flap = (a: number, add = 0) => { const side = Math.exp(-(((Math.abs(a > Math.PI ? a - TAU : a) - 1.62) / 0.4) ** 2)); return Math.acos(Math.max(-0.8, 0.04 + 0.32 * Math.cos(a) - 0.62 * side)) + add; };
/** Độ phồng của mũ da: tai che loe ra ngoài tóc mai. */
const ear = (a: number, q: number) => 0.165 + 0.055 * smooth(0.5, -0.4, Math.cos(q));
const PilotCap = () => <group>
  <Solid id="pilot" parts={() => {
    const ring = (id: string, at: (a: number) => V3, r: number, seg = 120) => cord(id, () => Array.from({ length: 72 }, (_, i) => at((i / 72) * TAU)), r, true, seg);
    const goggle = (d: number): Part[] => { const p = skull(d * 0.36, 1.02, 0.2), r: V3 = [-0.52, d * 0.36, 0]; return [{ g: once("rim2", () => new THREE.TorusGeometry(0.095, 0.022, 10, 32)), c: "#c9a468", m: "metal", s: 1, p, r }, { g: bead(), c: "#6fb7cf", m: "gloss", s: [0.19, 0.19, 0.06], p, r }]; };
    return [
      { g: sheet("pilotcap", (u, v) => { const a = u * TAU; return drop(a, flap(a) * (1 - v), ear(a, flap(a) * (1 - v))); }, 96, 26), c: "#8a5c3c", m: "enamel", s: 1 },
      { g: sheet("strap", (u, v) => { const a = u * TAU, b = v * TAU, q = mix(1.02, 1.3, (1 - Math.cos(a)) / 2) + 0.055 * Math.sin(b); return skull(a, q, ear(a, q) + 0.018 + 0.014 * Math.cos(b)); }, 72, 8), c: "#4f3423", m: "fabric", s: 1 },
      { g: ring("fleece", (a) => drop(a, flap(a, 0.005), ear(a, flap(a)) - 0.005), 0.036, 150), c: CREAM, m: "fabric", s: 1 },
      ...goggle(-1), ...goggle(1), { g: bead(), c: "#c9a468", m: "metal", s: [0.06, 0.03, 0.03], p: skull(0, 1.02, 0.22) },
      ...[-1, 1].map((d): Part => ({ g: bead(), c: "#c9a468", m: "metal", s: [0.02, 0.045, 0.045], p: drop(d * 1.62, 1.8, 0.222), r: [0, 0, 0] })),
    ];
  }} />
</group>;
/** Vương miện vàng: thành uốn cong lên thành mũi nhọn, đá quý, lót nhung đỏ. */
const Crown = () => <group position={[0, headAt(0, 0.8, 0, 0.07)[1], -0.02]} rotation={[-0.06, 0, -0.05]}>
  <mesh geometry={sheet("crownwall", (u, v) => { const a = u * TAU, k = Math.abs(Math.cos(a * 4)), h = 0.1 + 0.115 * k ** 2.2 * (Math.cos(a * 4) > 0 ? 1 : 0.62), r = 1 + 0.06 * v; return [Math.sin(a) * 0.262 * r, v * h, Math.cos(a) * 0.245 * r]; }, 128, 8)} material={lined("#e6b23c", "metal")} castShadow receiveShadow dispose={null} />
  <Solid id="crown" parts={() => [
    ...[[0, 0.262, 0.016], [0.085, 0.27, 0.011]].map(([y, r, t]): Part => ({ g: once(`hoop${y}`, () => new THREE.TorusGeometry(1, t! / r!, 10, 64).rotateX(Math.PI / 2)), c: "#e6b23c", m: "metal", s: [r!, r!, r! * 0.94], p: [0, y!, 0] })),
    ...Array.from({ length: 8 }, (_, i): Part[] => { const a = (i * Math.PI) / 4, tall = i % 2 === 0, x = Math.sin(a), z = Math.cos(a), y = tall ? 0.222 : 0.176, k = 1.055; return [
      // thân mũi nhọn có bề dày để nhìn nghiêng hạt vẫn dính liền vành
      { g: bead(), c: "#e6b23c", m: "metal", s: tall ? [0.075, 0.23, 0.04] : [0.06, 0.17, 0.036], p: [x * 0.262 * 1.03, y * 0.55, z * 0.245 * 1.03], r: [0, a, 0] },
      { g: bead(), c: tall ? "#e6b23c" : "#f7efe0", m: tall ? "metal" : "gloss", s: tall ? 0.05 : 0.04, p: [x * 0.262 * k, y, z * 0.245 * k] },
      { g: bead(), c: ["#e0425f", "#3f8fd0", "#3fae7d", "#8a5bd0"][i % 4]!, m: "gloss", s: tall ? [0.062, 0.062, 0.03] : [0.045, 0.045, 0.024], p: [x * 0.274, 0.043, z * 0.257], r: [0, a, 0] }]; }).flat(),
    { g: bend("puff", (x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(x, z); return [x * 0.245, Math.max(0, y) * 0.15 * (1 + 0.1 * Math.cos(a * 8) * r), z * 0.23]; }, 48, 16), c: "#b52f4c", m: "fabric", s: 1 },
  ]} />
</group>;
/** Kính râm tròng chuyển màu, gọng đồi mồi, càng kính vòng qua tai. */
const lens = () => stuff("lens", () => { const c = document.createElement("canvas"); c.width = 8; c.height = 64; const g = c.getContext("2d")!, r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, "rgb(38,26,58)"); r.addColorStop(1, "rgb(150,96,150)"); g.fillStyle = r; g.fillRect(0, 0, 8, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, envMapIntensity: 1.6 }); });
const EYE: P2 = [0.16, -0.06];
const Shades = () => <group>
  <Solid id="shades" parts={() => { const c = "#5a3420", face = headAt(0, -0.1, 1)[2] + 0.05; return [
    ...[-1, 1].flatMap((d): Part[] => { const r: V3 = [0, d * 0.24, 0], p: V3 = [d * (EYE[0] + 0.004), EYE[1], face - 0.012]; return [
      { g: once("rim", () => { const s = new THREE.TorusGeometry(0.122, 0.016, 10, 44), q = s.attributes.position!; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setXY(i, x * 1.07, y * (y > 0 ? 0.9 : 0.98)); } s.computeVertexNormals(); return s; }), c, m: "gloss", s: 1, p, r },
      { g: cord(`arm${d}`, () => [[d * 0.285, 0.0, face - 0.045], [d * 0.4, 0.01, face - 0.13], [headAt(d, 0, 0, 0.055)[0], 0.0, 0.1], [headAt(d, 0, 0, 0.055)[0], -0.02, -0.03]], 0.011, false, 24), c, m: "gloss", s: 1 }]; }),
    { g: cord("bridge", () => [[-0.045, EYE[1] + 0.03, face + 0.012], [0, EYE[1] + 0.05, face + 0.022], [0.045, EYE[1] + 0.03, face + 0.012]], 0.012, false, 12), c, m: "gloss", s: 1 }]; }} />
  {two((d) => <mesh key={d} geometry={bend("glass", (x, y, z) => [x * 0.128, y * (y > 0 ? 0.108 : 0.118), Math.max(0, z) * 0.022], 28, 18)} material={lens()} position={[d * (EYE[0] + 0.004), EYE[1], headAt(0, -0.1, 1)[2] + 0.036]} rotation={[0, d * 0.24, 0]} renderOrder={3} dispose={null} />)}
</group>;

/* ---------- khăn, vest, áo choàng (gốc = chân nhân vật) ---------- */
/** Một vòng khăn quanh cổ, vải cuộn có nếp dọc. */
const loop = (k: string, y: number, rx: number, rz: number, fat: number, tilt: number, ph: number) => sheet(k, (u, v) => { const a = v * TAU, b = -u * TAU, r = fat * (1 + 0.1 * Math.cos(3 * b + a * 2 + ph) + 0.05 * Math.sin(5 * a + ph)), o = Math.cos(b) * r; return [Math.sin(a) * (rx + o), y + Math.sin(b) * r * 0.95 + tilt * Math.sin(a) - 0.018 * Math.cos(a), Math.cos(a) * (rz + o) + 0.012]; }, 18, 84, [14, 40]);
/** Một đầu khăn buông trước ngực. */
const drape = (k: string, x: number, top: number, len: number, lean: number) => sheet(k, (u, v) => { const b = -u * TAU, X = x + lean * (1 - v) + Math.cos(b) * 0.066, Y = top - len * (1 - v), [, , z] = chest(X, Y, 0.045 + 0.045 * smooth(0.55, 1, v)); return [X, Y, z + Math.sin(b) * -0.017 + 0.006 * Math.sin(v * 9 + x * 20)]; }, 20, 18, [9, 1]);
const STRIPES = ["a", "a", "b", "b", "a", "a", "b", "b", "a", "a", "a", "a", "a", "a", "a", "a"], RED = { a: "#d9485a", b: CREAM };
const Scarf = () => <group>
  <Skin g={once("wraps", () => mergeGeometries([loop("wrap1", 0.866, 0.172, 0.152, 0.056, 0.012, 0), loop("wrap2", 0.918, 0.15, 0.13, 0.05, -0.014, 2)])!)} m={yarn(["a"], RED)} />
  <Skin g={once("ends", () => mergeGeometries([drape("end1", 0.075, 0.86, 0.33, 0.035), drape("end2", 0.13, 0.85, 0.24, 0.07)])!)} m={yarn(STRIPES, RED)} />
  <Solid id="fringe" parts={() => { const strand = once("strand", () => new THREE.ConeGeometry(0.0095, 0.07, 6, 1).rotateX(Math.PI)); return [[0.11, 0.53], [0.2, 0.61]].flatMap(([x, y]) => Array.from({ length: 7 }, (_, i): Part => { const X = x! + (i - 3) * 0.018, q = chest(X, y!, 0.045); return { g: strand, c: i % 2 ? CREAM : "#d9485a", m: "fabric", s: 1, p: [X + (i - 3) * 0.002, y! - 0.03, q[2]], r: [0, 0, (i - 3) * 0.05] }; })); }} />
</group>;
/** Khe hở trước của áo vest: khép ở cúc, mở thành chữ V lên cổ, tách nhẹ ở gấu (nửa góc theo độ cao). */
const HEM = 0.4, BUTTON = 0.56, TOP = 0.905;
const gap = (Y: number) => 0.03 + 0.72 * smooth(BUTTON, TOP, Y) ** 0.9 + 0.3 * smooth(BUTTON - 0.02, HEM - 0.02, Y);
const Suit = () => <group>
  <mesh geometry={sheet("shirt", (u, v) => around(mix(-1.05, 1.05, u), mix(0.52, 0.915, v), 0.04), 30, 14)} material={lined("#fdf8ee")} receiveShadow dispose={null} />
  <mesh geometry={sheet("coat", (u, v) => { const s = smooth(0.84, 1, v), Y = mix(HEM, TOP, Math.min(1, v / 0.88)) + 0.022 * s, o = gap(Math.min(TOP, Y)); return around(mix(o, TAU - o, u), Y, 0.062 - 0.052 * s); }, 72, 30)} material={lined("#3d5488")} castShadow receiveShadow dispose={null} />
  {two((d) => <mesh key={d} geometry={sheet(`lapel${d}`, (u, v) => { const k = d > 0 ? u : 1 - u, Y = mix(BUTTON + 0.01, TOP + 0.012, v), w = 0.34 * Math.sin(Math.min(1, v * 1.15) * 1.7) * (v > 0.7 && v < 0.79 ? 0.66 : 1); const s = smooth(0.8, 1, v); return around(d * (gap(Y) - 0.02 + w * k), Y - 0.02 * k * s, 0.072 - 0.026 * s + 0.012 * Math.sin(k * Math.PI)); }, 6, 22)} material={lined("#2f426f")} castShadow receiveShadow dispose={null} />)}
  <Solid id="suit" parts={() => { const at = (x: number, y: number, g: number) => chest(x, y, g); return [
    { g: bend("tieknot", (x, y, z) => [x * (0.03 + 0.008 * y), y * 0.028, z * 0.022]), c: "#e0577c", m: "enamel", s: 1, p: at(0, 0.868, 0.062) },
    { g: sheet("tie", (u, v) => { const Y = mix(0.555, 0.85, v), w = mix(0.043, 0.022, v), p = at((u - 0.5) * 2 * w, Y, 0.05); return [p[0], p[1], p[2] + 0.006 * Math.cos((u - 0.5) * 3)]; }, 6, 12), c: "#e0577c", m: "enamel", s: 1 },
    ...[0.55, 0.475].map((y): Part => ({ g: bead(), c: "#f0c14f", m: "metal", s: [0.036, 0.036, 0.018], p: at(0.018, y, 0.07) })),
    { c: "#2f426f", m: "fabric", s: [0.085, 0.016, 0.012], p: at(0.135, 0.735, 0.068), r: [0, 0.6, 0.05] }, { g: "PYRAMID", c: "#ffd9e6", m: "fabric", s: [0.05, 0.04, 0.012], p: [at(0.135, 0.752, 0.066)[0], 0.755, at(0.135, 0.752, 0.066)[2]], r: [0, 0.6, 0] },
    ...[-1, 1].map((d): Part => { const p = around(d * 0.95, 0.5, 0.068); return { c: "#2f426f", m: "fabric", s: [0.12, 0.035, 0.014], p, r: [0, d * 0.95, 0] }; }),
  ]; }} />
</group>;
/** Tay áo vest: ống tay, cổ tay sơ mi trắng, cúc nhỏ. Gốc ở khớp, đoạn chạy xuống −y. */
const sleeve = (id: string, len: number, r0: number, r1: number, cap: number) => once(id, () => new THREE.LatheGeometry([...Array.from({ length: 7 }, (_, i): P2 => [r0 * Math.sin((i / 6) * 1.5708), cap * Math.cos((i / 6) * 1.5708)]), [mix(r0, r1, 0.5) * 1.02, -len / 2], [r1, -len], [r1 * 0.86, -len - 0.004]].map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x!), y!)).reverse(), 24));
/** Tay áo của món mặc trên thân: Person gắn vào gốc bắp tay (`upper`) và gốc cẳng tay (`fore`) thay cho tay áo của bộ đồ bên trong. */
export const SLEEVES: Record<string, Record<"upper" | "fore", ReactNode>> = { SUIT_OFFICE: {
  upper: <Solid id="sleeveU" parts={() => [{ g: sleeve("slu", UPPER + 0.015, ARM_R * 1.46, ARM_R * 1.28, 0.092), c: "#3d5488", m: "fabric", s: 1 }]} />,
  fore: <Solid id="sleeveF" parts={() => [{ g: sleeve("slf", FORE * 0.86, ARM_R * 1.28, ARM_R * 1.24, 0.07), c: "#3d5488", m: "fabric", s: 1 }, { g: sleeve("slc", FORE * 0.95, ARM_R * 1.05, ARM_R * 1.12, 0.02), c: "#fdf8ee", m: "fabric", s: 1 }, ...[0, 1].map((i): Part => ({ g: bead(), c: "#f0c14f", m: "metal", s: 0.018, p: [0, -FORE * 0.74 + i * 0.03, -ARM_R * 1.27] }))]} />,
} };
/** Áo choàng nhung: rủ sau lưng, xòe xa chân ở gấu, viền vàng, sao và trăng thêu, cổ choàng trên vai, khóa cài. */
const KEYS: [t: number, y: number, rx: number, rz: number][] = [[0, 0.9, 0.19, 0.17], [0.2, 0.78, 0.265, 0.255], [0.55, 0.5, 0.33, 0.335], [1, 0.15, 0.41, 0.43]];
const capeAt = (ph: number, t: number, out = 0): V3 => { let i = 0; while (i < 2 && t > KEYS[i + 1]![0]) i++; const A = KEYS[i]!, B = KEYS[i + 1]!, k = (t - A[0]) / (B[0] - A[0]), m = (j: 1 | 2 | 3) => mix(A[j], B[j], k), f = 1 + 0.05 * smooth(0.12, 1, t) * Math.cos(ph * 10); return [Math.sin(ph) * (m(2) * f + out), m(1), -Math.cos(ph) * (m(3) * f + out)]; };
const collarAt = (ph: number, t: number): V3 => { const r = Math.sin(t * 1.5708); return [Math.sin(ph) * mix(0.125, 0.3, r), 0.93 - 0.085 * t * t, -Math.cos(ph) * mix(0.115, 0.245, r) * (1 + 0.02 * Math.cos(ph * 12) * t)]; };
const starlet = () => once("starlet", () => { const q = new THREE.Shape(); for (let i = 0; i < 10; i++) { const e = (i / 10) * TAU, l = i % 2 ? 0.46 : 1; if (i) q.lineTo(Math.sin(e) * l, Math.cos(e) * l); else q.moveTo(0, 1); } return new THREE.ExtrudeGeometry(q, { depth: 0.12, bevelEnabled: false }); });
const CLASP = chest(0, 0.828, 0.05)[2];
const Cape = () => { const g = sheet("cape", (u, v) => capeAt(mix(1.22, -1.22, u), 1 - v), 80, 22), c = sheet("collar", (u, v) => collarAt(mix(2.72, -2.72, u), 1 - v), 72, 8); return <group dispose={null}>
  <mesh geometry={g} material={velvet("#5546a8", "#b9a6ff")} castShadow receiveShadow /><mesh geometry={g} material={velvet("#c9a9ee", "#ffffff", THREE.BackSide)} receiveShadow />
  <mesh geometry={c} material={velvet("#5546a8", "#b9a6ff", THREE.DoubleSide)} castShadow receiveShadow />
  <Solid id="capegold" parts={() => [
    { g: cord("capetrim", () => [...Array.from({ length: 14 }, (_, i) => capeAt(1.22, i / 14)), ...Array.from({ length: 60 }, (_, i) => capeAt(mix(1.22, -1.22, i / 59), 1)), ...Array.from({ length: 14 }, (_, i) => capeAt(-1.22, 1 - (i + 1) / 14))], 0.011, false, 220, 6), c: "#f0c14f", m: "metal", s: 1 },
    { g: cord("collartrim", () => Array.from({ length: 60 }, (_, i) => collarAt(mix(2.72, -2.72, i / 59), 1)), 0.01, false, 120, 6), c: "#f0c14f", m: "metal", s: 1 },
    ...([[-0.5, 0.42, 0.05], [0.32, 0.36, 0.036], [0.62, 0.66, 0.05], [-0.18, 0.62, 0.062], [-0.72, 0.8, 0.038], [0.22, 0.86, 0.042]] as const).map(([a, t, s]): Part => ({ g: starlet(), c: "#ffdf86", m: "metal", s, p: capeAt(a, t, 0.012), r: [0.2, Math.PI - a, 0.2] })),
    // dây nối hai vạt cổ, khóa nằm sát ngực
    { g: cord("capetie", () => [collarAt(2.72, 1), [0.06, 0.832, CLASP - 0.004], [0, 0.828, CLASP], [-0.06, 0.832, CLASP - 0.004], collarAt(-2.72, 1)], 0.011, false, 24, 6), c: "#f0c14f", m: "metal", s: 1 },
    { g: bead(), c: "#f0c14f", m: "metal", s: [0.075, 0.075, 0.03], p: [0, 0.828, CLASP + 0.004] }, { g: bead(), c: "#e0577c", m: "gloss", s: [0.042, 0.042, 0.03], p: [0, 0.828, CLASP + 0.014] },
  ]} />
</group>; };

export const WEAR: Record<string, ReactNode> = { HAT_WOOL: <Beanie />, HAT_BOW: <Bow />, HAT_PARTY: <PartyHat />, HAT_PILOT: <PilotCap />, CROWN_GOLD: <Crown />, SCARF_RED: <Scarf />, SUIT_OFFICE: <Suit />, CAPE_WIZARD: <Cape />, GLASSES_SUN: <Shades /> };

/* ---------- thú cưng ---------- */
/** Hai mắt nhỏ biết chớp. */
function Eyes({ y, z, d, r, lid, a, b, yaw = 0.35 }: { y: number; z: number; d: number; r: number; lid: string; a: string; b: string; yaw?: number }) {
  const rigs = useMemo(() => [eyeRig(), eyeRig()], []);
  useFrame(({ clock }) => { const e = clock.elapsedTime; for (const k of rigs) setEye(k, { lid: e % 3.7 < 0.14 ? 1 : 0.06, squint: 0.1, look: [0, Math.sin(e * 0.7) * 0.2] }); });
  return two((k) => <group key={k} position={[k * d, y, z]} rotation={[0, k * yaw, 0]}><Eye rig={rigs[k > 0 ? 1 : 0]!} r={r} position={[0, 0, 0]} lid={lid} a={a} b={b} /></group>);
}
function Kitten() {
  const tail = useRef<THREE.Group>(null), all = useRef<THREE.Group>(null), c = "#cf9550", light = "#fbeed8", map = peltMap(c, light, 1);
  useFrame(({ clock }) => { const e = clock.elapsedTime; tail.current?.rotation.set(-0.5, 0, Math.sin(e * 2) * 0.5); if (all.current) all.current.position.y = Math.abs(Math.sin(e * 5)) * 0.05; });
  return <group ref={all}><Fur geo={oval(0.17, 0.165, 0.28)} id="kitty" map={map} len={0.03} dens={92} position={[0, 0.27, -0.08]} /><Fur geo={oval(0.205, 0.185, 0.185)} id="kithead" map={map} len={0.026} dens={96} position={[0, 0.53, 0.2]} />
    {two((d) => <group key={d}><group position={[d * 0.125, 0.7, 0.17]} rotation={[-0.1, 0, -d * 0.24]}><Mesh g={once("catear", () => new THREE.ConeGeometry(0.075, 0.16, 20).scale(1, 1, 0.5))} c={c} m="matte" /><Mesh g={once("catear2", () => new THREE.ConeGeometry(0.045, 0.1, 16).scale(1, 1, 0.5))} c="#e0a596" m="matte" position={[0, -0.01, 0.024]} /></group>{[-0.1, 0.05].map((q) => <Box key={q} c="#f7f2ea" m="matte" s={[0.17, 0.004, 0.004]} position={[d * 0.15, 0.48 + q * 0.12, 0.35]} rotation={[0, d * 0.4, d * q]} />)}{[-0.24, 0.08].map((z) => <Fur key={z} geo={oval(0.055, 0.12, 0.06)} id="kitpaw" color={light} len={0.02} dens={96} position={[d * 0.1, 0.1, z]} />)}</group>)}
    <Eyes y={0.555} z={0.335} d={0.08} r={0.047} lid={c} a="#6fae4a" b="#cfe88a" /><Fur geo={oval(0.07, 0.045, 0.05)} id="kitmz" color={light} len={0.014} dens={99} position={[0, 0.48, 0.365]} /><Mesh g={oval(0.02, 0.015, 0.015)} c="#c77a72" m="gloss" position={[0, 0.505, 0.415]} />
    <group ref={tail} position={[0, 0.32, -0.33]}><Fur geo={oval(0.04, 0.22, 0.04)} id="kittail" map={map} len={0.03} dens={90} position={[0, 0.17, 0]} /></group></group>;
}
function Budgie() {
  const all = useRef<THREE.Group>(null), l = useRef<THREE.Group>(null), r = useRef<THREE.Group>(null), c = "#4f94bf";
  useFrame(({ clock }) => { const e = clock.elapsedTime, f = Math.sin(e * 15); if (all.current) all.current.position.y = 0.95 + Math.sin(e * 2.4) * 0.09; if (l.current) l.current.rotation.z = -0.35 - f * 0.75; if (r.current) r.current.rotation.z = 0.35 + f * 0.75; });
  const wing = bend("bwing", (x, y, z) => { const t = (x + 1) / 2, w = Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.7; return [t * 0.38, y * 0.014 * w, z * 0.12 * w - t * t * 0.1]; }, 24, 14);
  return <group ref={all} rotation={[-0.25, 0, 0]}><Fur geo={oval(0.13, 0.14, 0.2)} id="budgie" map={peltMap(c, "#e7dfc4", 1)} len={0.02} dens={90} droop={-0.5} /><Fur geo={oval(0.115, 0.11, 0.11)} id="budhead" color="#e6c84e" len={0.016} dens={99} position={[0, 0.13, 0.15]} />
    <group ref={r} position={[0.09, 0.05, 0.02]}><Mesh g={wing} c={c} m="matte" /></group><group ref={l} position={[-0.09, 0.05, 0.02]} rotation={[0, 0, 0]}><group scale={[-1, 1, 1]}><Mesh g={wing} c={c} m="matte" /></group></group>
    {[-0.03, 0, 0.03].map((x) => <Mesh key={x} g={oval(0.022, 0.008, 0.15)} c={x ? "#3d7ba6" : "#2f5f85"} m="matte" position={[x * 1.3, -0.02, -0.3 + Math.abs(x)]} rotation={[0.1, x * 4, 0]} />)}
    <Eyes y={0.155} z={0.225} d={0.062} r={0.027} lid="#c9ae3c" a="#4a2f1c" b="#7a5236" yaw={0.75} /><Mesh g={once("bbeak", () => new THREE.ConeGeometry(0.032, 0.075, 14).rotateX(Math.PI / 2 + 0.7))} c="#d9a24a" m="gloss" position={[0, 0.115, 0.265]} /></group>;
}
/** Bể cá tròn có nước, sỏi, rong và cá vàng bơi vòng. */
function FishBowl() {
  const fish = useRef<THREE.Group>(null), tail = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { const e = clock.elapsedTime, a = e * 0.9; if (fish.current) { fish.current.position.set(Math.sin(a) * 0.13, 0.35 + Math.sin(e * 1.4) * 0.04, Math.cos(a) * 0.13); fish.current.rotation.y = a + Math.PI / 2; } if (tail.current) tail.current.rotation.y = Math.sin(e * 9) * 0.55; });
  return <group><Solid id="gravel" parts={() => [{ g: turned("pebbles", [[0, 0.03], [0.2, 0.03], [0.27, 0.09], [0.24, 0.13], [0.1, 0.15], [0, 0.14]]), c: "#c9b48a", m: "dirt", s: 1 }, ...[[-0.12, 0.1, 0.05], [0.13, 0.12, -0.08], [0.02, 0.13, -0.14]].flatMap(([x, y, z], i): Part[] => [0, 1, 2].map((k): Part => ({ g: "BALL", c: k % 2 ? "#4f8a4a" : "#6fa04f", m: "gloss", s: [0.025, 0.26 + i * 0.04, 0.05], p: [x! + k * 0.02, y! + 0.12, z!], r: [k * 0.2, k, 0.12 - k * 0.14] })))]} />
    <group ref={fish}><Mesh g={bend("goldfish", (x, y, z) => { const t = (z + 1) / 2, w = Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.92)) ** 0.8; return [x * 0.045 * w, y * 0.062 * w, z * 0.095]; }, 26, 20)} c="#e0762a" m="gloss" /><Mesh g={oval(0.006, 0.045, 0.035)} c="#e89a4a" m="gloss" position={[0, 0.06, -0.01]} rotation={[-0.4, 0, 0]} />{two((d) => <group key={d}><Ball c="#14161c" m="gloss" s={0.022} position={[d * 0.034, 0.016, 0.062]} /><Mesh g={oval(0.028, 0.005, 0.02)} c="#e89a4a" m="gloss" position={[d * 0.055, -0.02, 0.01]} rotation={[0, d * 0.5, d * -0.5]} /></group>)}<group ref={tail} position={[0, 0, -0.085]}>{[0.5, -0.5].map((q) => <Mesh key={q} g={oval(0.006, 0.026, 0.06)} c="#e89a4a" m="gloss" position={[0, q * 0.05, -0.045]} rotation={[q, 0, 0]} />)}</group></group>
    <Mesh g={turned("fishwater", [[0, 0.03], [0.2, 0.03], [0.29, 0.14], [0.32, 0.28], [0.29, 0.43], [0, 0.43]])} c="#6fb4cc" m="glass" opacity={0.34} /><Mesh g={turned("bowl", [[0, 0], [0.19, 0], [0.3, 0.13], [0.335, 0.28], [0.3, 0.44], [0.23, 0.52], [0.25, 0.55]], 40)} c="#eaf6fa" m="glass" opacity={0.24} /><mesh geometry={once("lip", () => new THREE.TorusGeometry(0.245, 0.012, 8, 40))} material={mat("#f3fafc", 0, 0.7, "glass")} position={[0, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} /></group>;
}
function Turtle() {
  const head = useRef<THREE.Group>(null), legs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => { const e = clock.elapsedTime; if (head.current) { head.current.position.z = 0.36 + Math.sin(e * 0.8) * 0.025; head.current.rotation.y = Math.sin(e * 0.6) * 0.35; } legs.current.forEach((g, i) => { if (g) g.rotation.x = Math.sin(e * 3 + (i % 3 ? 0 : Math.PI)) * 0.3; }); });
  const skin = "#7c8a52";
  return <group><Solid id="turtle" parts={() => { const at = (a: number, q: number): Pick<Part, "p" | "r"> => { const s = Math.sin(q), c = Math.cos(q); return { p: [Math.sin(a) * s * 0.31, 0.17 + c * 0.235, Math.cos(a) * s * 0.35], r: [q * Math.cos(a), 0, -q * Math.sin(a)] }; }; return [{ g: "BALL", c: "#33260f", m: "matte", s: [0.64, 0.48, 0.72], p: [0, 0.17, 0] }, { g: "BALL", c: "#d2b87a", m: "matte", s: [0.58, 0.16, 0.64], p: [0, 0.13, 0] }, { g: "BALL", c: "#a5803e", m: "enamel", s: [0.25, 0.07, 0.26], ...at(0, 0) }, ...Array.from({ length: 6 }, (_, i): Part => ({ g: "BALL", c: i % 2 ? "#8f6c34" : "#7a5a2a", m: "enamel", s: [0.24, 0.07, 0.25], ...at(i * 1.047, 0.8) })), ...Array.from({ length: 12 }, (_, i): Part => ({ g: "BALL", c: i % 2 ? "#6b5230" : "#9a7a42", m: "enamel", s: [0.165, 0.09, 0.09], p: [Math.sin(i * 0.5236) * 0.31, 0.17, Math.cos(i * 0.5236) * 0.35], r: [0, i * 0.5236, 0] }))]; }} />
    <group ref={head} position={[0, 0.23, 0.36]}><Mesh g={oval(0.06, 0.055, 0.12)} c={skin} m="matte" position={[0, -0.01, -0.02]} rotation={[-0.35, 0, 0]} /><Mesh g={oval(0.088, 0.075, 0.1)} c={skin} m="matte" position={[0, 0.05, 0.09]} /><Eyes y={0.08} z={0.135} d={0.052} r={0.022} lid={skin} a="#5a3a1c" b="#a8783a" yaw={0.7} /></group>
    {[[-0.24, 0.23], [0.24, 0.23], [-0.24, -0.23], [0.24, -0.23]].map(([x, z], i) => <group key={i} ref={(g) => { legs.current[i] = g; }} position={[x!, 0.13, z!]}><Mesh g={oval(0.07, 0.085, 0.08)} c={skin} m="matte" position={[Math.sign(x!) * 0.02, -0.05, 0]} /></group>)}<Mesh g={oval(0.025, 0.02, 0.07)} c={skin} m="matte" position={[0, 0.11, -0.37]} /></group>;
}
function DragonPet() {
  const all = useRef<THREE.Group>(null), flap = useRef(0), spine = useSpine(1.8);
  useFrame(({ clock }) => { const e = clock.elapsedTime; flap.current = e * 11; if (all.current) all.current.position.y = 0.95 + Math.sin(e * 2.1) * 0.08; });
  return <group ref={all} rotation={[0.12, Math.PI, 0]} scale={0.2}><Dragon baby look={BABIES[2]!} spine={spine} flap={flap} /></group>;
}
export const PETS: Record<string, ReactNode> = { PET_FISH: <FishBowl />, PET_CAT: <Kitten />, PET_BIRD: <Budgie />, PET_TURTLE: <Turtle />, PET_DRAGON: <DragonPet /> };
/** Thú cưng đang trang bị (nếu có hình 3D). */
export function Pet({ items }: { items: WornItem[] }) {
  const pet = items.find((i) => i.slot === "PET" && PETS[i.sku]);
  return pet ? <><Blob r={0.42} /><group dispose={null}>{PETS[pet.sku]}</group></> : null;
}
