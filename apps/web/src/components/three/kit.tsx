"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getTier, grain, natural, type Kind } from "./look";
import { GEO, mat, roundGeo } from "./parts";

/** Bộ dựng hình cho các game và không gian chủ đề: vòm trời, ánh sáng lóe, hạt, khối bo góc, đá, trứng. Vẫn 100% dựng bằng code, không tải model. */

export interface SkyLook { top: string; mid: string; low: string; sun: string; sunAt: [number, number, number]; stars: number; /** lượng mây 0–1 */ cover?: number }
const SKY_FRAG = `
uniform vec3 top, mid, low, sunCol, sunDir; uniform float stars, cover, time; varying vec3 vDir;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < OCT; i++) { s += a * noise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir), sd = normalize(sunDir); float h = d.y;
  vec3 c = h > 0. ? mix(mid, top, smoothstep(0., .62, h)) : mix(mid, low, smoothstep(0., .3, -h));
  float s = max(0., dot(d, sd));
  c += sunCol * (pow(s, 7.) * .24 + pow(s, 60.) * .5);
  c = mix(c, vec3(1., .98, .9), smoothstep(.9962, .9976, s));
  if (stars > 0. && h > 0.) { vec3 g = floor(d * 90.); float r = hash(g); vec3 f = fract(d * 90.) - .5; c += stars * step(.985, r) * smoothstep(.35, 0., length(f)) * smoothstep(0., .25, h) * 1.4; }
  if (cover > 0. && h > 0.) {
    vec2 q = d.xz / (h + .16) * 1.25 + vec2(time * .008, time * .003); float n = fbm(q), k = smoothstep(1.02 - cover, 1.34 - cover, n * 1.35 + .08);
    float lit = clamp(.55 + (n - fbm(q + sd.xz * .16)) * 2.6, 0., 1.), day = clamp(dot(mid, vec3(.5)), .12, 1.);
    vec3 cloud = mix(mix(top, mid, .55) * .82 + .1 * day, vec3(1., .985, .96) * (.35 + .72 * day) + sunCol * .12, lit);
    c = mix(c, cloud, k * smoothstep(.0, .16, h) * .94);
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
/** Vẽ sau mọi vật đặc, nằm ở độ sâu xa nhất: chỉ tốn công ở chỗ nhìn thấy trời.
 * Vòm trời chuyển màu có mặt trời, sao và mây trôi, luôn đi theo camera; đổi `look` thì chuyển từ từ. Sương mù lấy màu chân trời. */
export function Sky({ look, near = 40, far = 130, speed = 1.2 }: { look: SkyLook; near?: number; far?: number; speed?: number }) {
  const ref = useRef<THREE.Mesh>(null), { scene } = useThree(), cover = look.cover ?? 0.5;
  const u = useMemo(() => ({ top: { value: new THREE.Color(look.top) }, mid: { value: new THREE.Color(look.mid) }, low: { value: new THREE.Color(look.low) }, sunCol: { value: new THREE.Color(look.sun) }, sunDir: { value: new THREE.Vector3(...look.sunAt) }, stars: { value: look.stars }, cover: { value: cover }, time: { value: 0 } }), []);
  const want = useMemo(() => ({ top: new THREE.Color(look.top), mid: new THREE.Color(look.mid), low: new THREE.Color(look.low), sun: new THREE.Color(look.sun), dir: new THREE.Vector3(...look.sunAt) }), [look]);
  const m = useMemo(() => new THREE.ShaderMaterial({ uniforms: u, defines: { OCT: getTier() === 2 ? 5 : 3 }, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww; }", fragmentShader: SKY_FRAG }), [u]);
  useLayoutEffect(() => { const f = new THREE.Fog(look.mid, near, far); scene.fog = f; return () => { if (scene.fog === f) scene.fog = null; }; }, [scene, near, far]);
  useEffect(() => () => m.dispose(), [m]);
  useFrame(({ camera, clock }, raw) => {
    const k = Math.min(1, Math.min(raw, 0.1) * speed);
    ref.current?.position.copy(camera.position); u.time.value = clock.elapsedTime;
    u.top.value.lerp(want.top, k); u.mid.value.lerp(want.mid, k); u.low.value.lerp(want.low, k); u.sunCol.value.lerp(want.sun, k); u.sunDir.value.lerp(want.dir, k);
    u.stars.value += (look.stars - u.stars.value) * k; u.cover.value += (cover - u.cover.value) * k;
    if (scene.fog) scene.fog.color.copy(u.mid.value);
  });
  return <mesh ref={ref} geometry={GEO.BALL} material={m} scale={60} renderOrder={50} frustumCulled={false} />;
}

let glowTex: THREE.CanvasTexture | null = null;
const glowMap = () => {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (glowTex = new THREE.CanvasTexture(c));
};
/** Quầng sáng luôn quay về camera. */
export const Glow = ({ c, s, opacity = 0.8, position }: { c: string; s: number; opacity?: number; position?: [number, number, number] }) => (
  <sprite scale={s} position={position}><spriteMaterial map={glowMap()} color={c} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} /></sprite>
);

export interface SparkOpts { n?: number; v?: number; size?: number; life?: number; g?: number; c?: string | string[]; dir?: [number, number, number] }
export interface SparkApi { emit: (x: number, y: number, z: number, o?: SparkOpts) => void }
/** Kho hạt dùng lại (một lệnh vẽ): lửa, bụi, mảnh vỡ, pháo giấy. Gọi `api.current?.emit(...)`. */
export function Sparks({ api, max = 220, geo = "BALL" }: { api: RefObject<SparkApi | null>; max?: number; geo?: "BALL" | "BOX" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const S = useRef<{ p: Float32Array; v: Float32Array; a: Float32Array; next: number } | null>(null);
  S.current ??= { p: new Float32Array(max * 3), v: new Float32Array(max * 3), a: new Float32Array(max * 4), next: 0 }; // a: tuổi, thọ, cỡ, trọng lực
  const o = useMemo(() => new THREE.Object3D(), []), col = useMemo(() => new THREE.Color(), []);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }), []);
  useEffect(() => () => m.dispose(), [m]);
  useLayoutEffect(() => {
    const im = ref.current!, s = S.current!;
    o.scale.setScalar(0); o.updateMatrix();
    for (let i = 0; i < max; i++) { im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.set("#ffffff")); }
    api.current = {
      emit(x, y, z, { n = 10, v = 4, size = 0.18, life = 0.7, g = 4, c = "#ffd35c", dir = [0, 0, 0] as V3 } = {}) {
        for (let k = 0; k < n; k++) {
          const i = s.next; s.next = (i + 1) % max;
          const a = Math.random() * 6.283, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), f = v * (0.4 + Math.random() * 0.6);
          s.p.set([x, y, z], i * 3); s.v.set([r * Math.cos(a) * f + dir[0], u * f + dir[1], r * Math.sin(a) * f + dir[2]], i * 3);
          s.a.set([0, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), g], i * 4);
          im.setColorAt(i, col.set(Array.isArray(c) ? c[k % c.length]! : c));
        }
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      },
    };
    return () => { api.current = null; };
  }, [api, max]);
  useFrame((_, raw) => {
    const im = ref.current, s = S.current!, dt = Math.min(raw, 0.1);
    if (!im) return;
    for (let i = 0; i < max; i++) {
      const age = s.a[i * 4]!, life = s.a[i * 4 + 1]!;
      if (life === 0) continue;
      const t = age + dt, k = t / life; s.a[i * 4] = t;
      if (k >= 1) { s.a[i * 4 + 1] = 0; o.scale.setScalar(0); } else {
        s.v[i * 3 + 1] = s.v[i * 3 + 1]! - s.a[i * 4 + 3]! * dt;
        for (let j = i * 3; j < i * 3 + 3; j++) s.p[j] = s.p[j]! + s.v[j]! * dt;
        o.position.fromArray(s.p, i * 3); o.rotation.set(t * 6 + i, t * 5, 0); o.scale.setScalar(s.a[i * 4 + 2]! * (1 - k * k));
        if (geo === "BOX") o.scale.z *= 0.25;
      }
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO[geo], m, max]} frustumCulled={false} />;
}

type V3 = [number, number, number];
/** Hộp bo góc (geometry dùng lại theo kích thước). */
export function Round({ c, s, r = 0.12, glow, opacity, m, ...rest }: { c: string; s: V3; r?: number; /** không còn dùng: viền mực kiểu cũ */ ink?: number; glow?: number; opacity?: number; m?: Kind; position?: V3; rotation?: V3 }) {
  const { ink: _, ...p } = rest as { ink?: number }, solid = !glow && (opacity ?? 1) === 1;
  return <mesh geometry={roundGeo(s, r, 4)} material={mat(c, glow, opacity, m, grain(s))} castShadow={solid} receiveShadow={solid} {...p} />;
}

/** Tán cây: khối tròn lồi lõm từng cụm lá, đường kính ~1. */
const crown = (seed: number) => {
  const g = new THREE.IcosahedronGeometry(0.5, 9), p = g.attributes.position!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const { x, y, z } = v;
    const n = Math.sin(x * 5 + seed) * Math.sin(y * 5.4 + seed * 1.7) * Math.sin(z * 4.8 - seed) * 0.13 + Math.abs(Math.sin(x * 11 + seed * 2) * Math.sin(y * 12 - seed) * Math.sin(z * 10.5 + seed)) * 0.13 + Math.sin(x * 23 + z * 19 + seed) * Math.sin(y * 21 + x * 17) * 0.035;
    v.multiplyScalar(0.46 * (1 + n)); p.setXYZ(i, v.x, v.y * (y < 0 ? 0.86 : 1), v.z);
  }
  g.computeVertexNormals(); return g;
};
export const CROWNS = [crown(1.3), crown(4.1), crown(7.7)];
/** Cụm lá/hoa. */
export const Leaves = ({ c, s, k = 0, m = "leaf", ...p }: { c: string; s: number | V3; k?: number; m?: Kind; position?: V3; rotation?: V3 }) => <mesh geometry={CROWNS[k % 3]} material={mat(c, 0, 1, m)} scale={s} castShadow receiveShadow {...p} />;

/** Quả trứng thật sự hình trứng (tiện tròn), cao 2, tâm ở giữa. */
const eggCurve = Array.from({ length: 25 }, (_, i) => { const t = (i / 24) * Math.PI, y = -Math.cos(t); return new THREE.Vector2(Math.max(0.0001, Math.sin(t) * (0.76 - 0.13 * y)), y); });
export const EGG = new THREE.LatheGeometry(eggCurve, 36);
/** Hai nửa vỏ khi nứt: cắt theo đường răng cưa. */
const half = (top: boolean) => {
  const g = new THREE.LatheGeometry(eggCurve, 36), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), cut = 0.05 + (Math.abs(((a / 6.283) * 9 + 9) % 1 - 0.5) - 0.25) * 0.5, y = p.getY(i); if (top ? y < cut : y > cut) p.setY(i, cut); }
  g.computeVertexNormals(); return g;
};
export const SHELL_TOP = half(true), SHELL_BOTTOM = half(false);

const eggMats = new Map<string, THREE.MeshStandardMaterial>();
/** Vỏ trứng loang màu có đốm và dải hoa văn. */
export function eggMat(a: string, b: string, spot: string, gold = false): THREE.MeshStandardMaterial {
  const k = `${a}${b}${spot}${gold}`; let m = eggMats.get(k);
  if (m) return m;
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d")!, r = g.createLinearGradient(0, 0, 0, 256);
  r.addColorStop(0, `#${natural(a).getHexString()}`); r.addColorStop(1, `#${natural(b).getHexString()}`); g.fillStyle = r; g.fillRect(0, 0, 512, 256);
  g.fillStyle = spot;
  if (gold) { g.lineWidth = 7; g.strokeStyle = spot; for (const y of [92, 164]) { g.beginPath(); for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin((x / 512) * 6.283 * 8) * 13); g.stroke(); } for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(32 + i * 64, 128, 10, 0, 7); g.fill(); } }
  else for (let i = 0; i < 26; i++) { const x = (i * 97) % 512, y = 34 + ((i * 53) % 190), q = 9 + ((i * 7) % 15); for (const dx of [-512, 0, 512]) { g.beginPath(); g.ellipse(x + dx, y, q * 1.05, q, 0, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  m = new THREE.MeshStandardMaterial({ map: t, roughness: gold ? 0.25 : 0.42, metalness: gold ? 0.6 : 0, emissive: gold ? "#8a5200" : "#000000", emissiveIntensity: gold ? 0.2 : 0 });
  eggMats.set(k, m); return m;
}

/** Vệt gió lao về phía camera: cho cảm giác tốc độ. */
export function Wind({ n = 34, speed = 60, r = 16 }: { n?: number; speed?: number; r?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null), o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const m = ref.current; if (!m) return;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = r * (0.45 + ((i * 37) % 100) / 160);
      o.position.set(Math.cos(a) * d, 4 + Math.sin(a) * d * 0.7, -70 + ((clock.elapsedTime * speed * (0.8 + (i % 5) * 0.1) + i * 29) % 90)); o.scale.set(0.035, 0.035, 3.4); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.BOX, mat("#ffffff", 0.9, 0.45), n]} frustumCulled={false} />;
}
