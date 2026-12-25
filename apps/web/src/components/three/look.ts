"use client";
import { useSyncExternalStore } from "react";
import { themeHue } from "@/lib/style";
import * as THREE from "three";

/**
 * Chất liệu của mọi cảnh 3D: màu + loại bề mặt (gỗ, vải, tường, kim loại…). Vân lấy từ ảnh chụp thật (public/tex, CC0, dựng bằng `tex:build`)
 * và phủ theo ba hướng nên khối nào cũng dùng được, không cần UV. Sửa ở đây là đổi cả game.
 */
export const TEXTURES = ["floor", "wood", "plaster", "fabric", "tiles", "grass", "stone", "roof", "bark", "brick", "blocks", "paving", "slab", "asphalt", "dirt"] as const;
type Tex = (typeof TEXTURES)[number];
interface Look { tex?: Tex; /** số lần lặp mỗi mét */ rep?: number; /** độ gồ ghề (mét) */ bump?: number; /** độ đậm của vân, 0–1 */ amt?: number; rough: number; metal?: number; /** thêm lớp vân to để không thấy lặp ở mặt rộng */ wide?: boolean; /** kéo màu về tông có thật ngoài đời: [màu, mức 0–1] */ tone?: [string, number] }
const LOOKS = {
  paint: { rough: 0.58 }, matte: { rough: 0.95 }, gloss: { rough: 0.2 }, metal: { rough: 0.32, metal: 0.62 }, glass: { rough: 0.05 }, card: { rough: 0.9, tex: "plaster", rep: 0.8, amt: 0.5 },
  wood: { tex: "wood", rep: 0.42, bump: 0.006, amt: 0.7, rough: 0.52 }, floor: { tex: "floor", rep: 0.24, bump: 0.014, amt: 0.7, rough: 0.42 }, bark: { tex: "bark", rep: 0.5, bump: 0.05, amt: 1, rough: 0.95 },
  fabric: { tex: "fabric", rep: 2, bump: 0.005, amt: 0.42, rough: 0.96 }, plaster: { tex: "plaster", rep: 0.16, bump: 0.01, amt: 0.35, rough: 0.92 }, tiles: { tex: "tiles", rep: 0.32, bump: 0.01, amt: 0.6, rough: 0.28 },
  grass: { tex: "grass", rep: 0.27, bump: 0.035, amt: 0.4, rough: 1, wide: true, tone: ["#83cf66", 0.72] }, stone: { tex: "stone", rep: 0.2, bump: 0.05, amt: 0.5, rough: 0.9, wide: true }, roof: { tex: "roof", rep: 0.3, bump: 0.06, amt: 0.6, rough: 0.8 },
  brick: { tex: "brick", rep: 0.5, bump: 0.03, amt: 0.95, rough: 0.9 }, blocks: { tex: "blocks", rep: 0.3, bump: 0.05, amt: 0.6, rough: 0.92 }, paving: { tex: "paving", rep: 0.3, bump: 0.016, amt: 0.45, rough: 0.9, wide: true }, roofz: { tex: "roof", rep: 0.3, bump: 0.06, amt: 0.6, rough: 0.8 }, slab: { tex: "slab", rep: 0.24, bump: 0.006, amt: 0.2, rough: 0.5 }, asphalt: { tex: "asphalt", rep: 0.2, bump: 0.014, amt: 0.6, rough: 0.95, wide: true }, cliff: { tex: "bark", rep: 0.07, bump: 0.3, amt: 0.75, rough: 1, wide: true }, dirt: { tex: "dirt", rep: 0.17, bump: 0.05, amt: 0.95, rough: 1, wide: true }, enamel: { rough: 0.34 },
  leaf: { tex: "grass", rep: 0.42, bump: 0.1, amt: 0.9, rough: 0.95, tone: ["#6fd04a", 0.4] }, petal: { tex: "grass", rep: 0.6, bump: 0.08, amt: 0.6, rough: 0.95 },
} satisfies Record<string, Look>;
export type Kind = keyof typeof LOOKS;

/** Màu nào mặc định là chất liệu gì (ghi đè bằng thuộc tính `m` của khối). */
const OF: Record<string, Kind> = {};
for (const [k, list] of Object.entries({
  wood: "8a5a34 a8693c c98650 e9b27a b9824f 7a4726 7a4a2a 6b3f26 a86f3a 8a5527 6a3f1f d9822b c98b2b", metal: "8d94ad b9c3dd 5a6080 4a4d70 cfd6e6 5a6b8c 6b7694 ffc933 ffc93a c98a1c d9a63a", card: "d59a5b e8b678 f3dcae", floor: "c99a6b", grass: "7ccb70 5fae5a 7fd069 86d179 4d8f6d",
})) for (const c of list.split(" ")) OF[`#${c}`] = k as Kind;

const store = new Map<Tex, THREE.Texture>();
const texture = (n: Tex): THREE.Texture => {
  let t = store.get(n);
  if (!t) { t = new THREE.TextureLoader().load(`/tex/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; store.set(n, t); }
  return t;
};
/** Màu hồng của nhà cửa, đồ đạc và mặt đường: đổi sắc theo tông màu người chơi chọn. Màu của người, quần áo và đồ ăn không nằm ở đây. */
const PINKS = new Set("d8697a d9a3b4 dba0ab e05fa0 e2618f e85f86 e889a4 e9b8c4 efb3c6 f0507f f0708f ff5a6a ff5f6f ff5f7f ff6aa8 ff6f8f ff6f96 ff6f9f ff7ac0 ff7f9f ff7fa0 ff7fae ff7fb0 ff8fa8 ff8fb0 ff9bd2 ff9fb8 ffa3bd ffa9a9 ffa9c6 ffa9c9 ffa9cc ffb0c8 ffb3c4 ffb3c9 ffb8ce ffc2c8 ffc2d6 ffcdbd ffd3c2 ffd3e1 ffd6e4 ffe0d6 ffe0e6 ffe0ee ffe3ee ffe3f0".split(" "));
/** Tông tươi như đồ chơi của cả game: màu xỉn được làm no và sáng lên, màu tối bớt tối; xám thật và đen giữ nguyên. Sửa ở đây là đổi độ tươi của mọi cảnh. */
const hsl = { h: 0, s: 0, l: 0 };
export function natural(c: string): THREE.Color {
  const k = new THREE.Color(c); k.getHSL(hsl, THREE.SRGBColorSpace);
  const to = themeHue(); if (to !== null && PINKS.has(c.slice(1))) hsl.h = to / 360;
  const hue = Math.min(1, hsl.s / 0.1), up = Math.max(0, Math.min(1, (hsl.l - 0.08) / 0.3));
  return k.setHSL(hsl.h, hsl.s + (1 - hsl.s) * 0.3 * hue, hsl.l + (1 - hsl.l) * 0.17 * up, THREE.SRGBColorSpace);
}

const VERT = `{ vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vec3 tp = position, tn = normal;
#ifdef USE_INSTANCING
  tp = (instanceMatrix * vec4(position, 1.)).xyz; tn = mat3(instanceMatrix) * normal;
#endif
tp *= sc; tn /= sc;
vTp = uAx < .5 ? tp.zxy : uAx < 1.5 ? tp : uAx < 2.5 ? tp.xzy : tp.zyx; vTn = uAx < .5 ? tn.zxy : uAx < 1.5 ? tn : uAx < 2.5 ? tn.xzy : tn.zyx; }`;
// ảnh đã chuẩn hóa để trung bình mỗi kênh là 0.4 (scripts/tex-build.mjs) nên nhân vào không làm đổi màu gốc
// mặt nào gần như vuông góc với trục thì bỏ qua hướng đó: sàn, tường chỉ đọc ảnh một lần thay vì ba (nhẹ máy hẳn)
const FRAG = `vec3 tw = pow(abs(normalize(vTn)), vec3(5.)); tw /= tw.x + tw.y + tw.z; tw *= step(vec3(.03), tw); tw /= tw.x + tw.y + tw.z; vec3 tq = vTp * uRep, dx = dFdx(tq), dy = dFdy(tq), tx = vec3(0.);
if (tw.x > 0.) tx += textureGrad(uTex, tq.zy, dx.zy, dy.zy).rgb * tw.x; if (tw.y > 0.) tx += textureGrad(uTex, tq.xz, dx.xz, dy.xz).rgb * tw.y; if (tw.z > 0.) tx += textureGrad(uTex, tq.xy, dx.xy, dy.xy).rgb * tw.z; tx /= .4;
float tH = dot(tx, vec3(.3333));
if (uWide > .5) tx *= mix(vec3(1.), texture2D(uTex, tq.xz * .137 + .37).rgb / .4, .55);
diffuseColor.rgb *= mix(vec3(1.), tx, uAmt);`;
const BUMP = `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1) * faceDirection;
vec2 dh = vec2(dFdx(tH), dFdy(tH)) * uBump * (1. - smoothstep(10., 34., vViewPosition.z)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`;

/** Hướng thớ gỗ: dọc theo cạnh dài nhất của khối. */
export const grain = (s: readonly [number, number, number]) => (s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2);
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Vật liệu theo màu, tạo một lần rồi dùng chung. `glow` = tự phát sáng (đèn, cửa sổ sáng đèn…). */
export function mat(color: string, glow = 0, opacity = 1, kind?: Kind, ax = 1): THREE.MeshStandardMaterial {
  const name = kind ?? (opacity < 1 ? "glass" : glow ? "paint" : OF[color] ?? "paint"), L: Look = LOOKS[name], wooden = name === "wood" ? ax : name === "floor" ? 3 : name === "roofz" ? 0 : 1, k = `${color}|${glow}|${opacity}|${name}|${wooden}`;
  let m = mats.get(k);
  if (m) return m;
  const c = glow ? new THREE.Color(color) : natural(color); if (L.tone && !glow) c.lerp(new THREE.Color(L.tone[0]), L.tone[1]);
  m = new THREE.MeshStandardMaterial({ color: c, roughness: L.rough, metalness: L.metal ?? 0, emissive: glow ? color : "#000000", emissiveIntensity: glow, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  if (L.tex) {
    const u = { uTex: { value: texture(L.tex) }, uRep: { value: L.rep ?? 0.5 }, uAmt: { value: L.amt ?? 1 }, uBump: { value: L.bump ?? 0 }, uAx: { value: wooden }, uWide: { value: L.wide ? 1 : 0 } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uAx; varying vec3 vTp, vTn;").replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT}`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uTex; uniform float uRep, uAmt, uBump, uWide; varying vec3 vTp, vTn;").replace("#include <map_fragment>", FRAG).replace("#include <normal_fragment_maps>", BUMP);
    };
    m.customProgramCacheKey = () => "tri";
  }
  mats.set(k, m);
  return m;
}

/* ---------- Mức đồ họa ---------- */
/** 0 = máy yếu/không có GPU (không đổ bóng, lông thưa) · 1 = điện thoại · 2 = máy tính. Tự hạ khi máy không theo kịp. */
export type Tier = 0 | 1 | 2;
let tier: Tier | null = null;
const listeners = new Set<() => void>();
function guess(): Tier {
  if (typeof window === "undefined") return 1;
  let soft = false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2"), ext = gl?.getExtension("WEBGL_debug_renderer_info");
    if (gl && ext) soft = /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { /* không đọc được tên GPU thì coi như bình thường */ }
  if (soft || (navigator.hardwareConcurrency || 8) <= 2) return 0;
  return window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 600 ? 1 : 2;
}
export const getTier = (): Tier => (tier ??= guess());
/** Hạ một mức; trả về false nếu đã thấp nhất. */
export function lowerTier(): boolean { const t = getTier(); if (t === 0) return false; tier = (t - 1) as Tier; listeners.forEach((l) => l()); return true; }
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useTier = (): Tier => useSyncExternalStore(subscribe, getTier, () => 1 as Tier);
