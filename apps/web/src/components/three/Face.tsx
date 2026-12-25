"use client";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rig } from "./acting";
import { HEAD, HEAD_UP, type Look } from "./figure";
import { natural } from "./look";

/** Đầu + mũi + tai + cổ gộp một khối; mắt, lông mày, má hồng, miệng vẽ bằng shader ngay trên mặt nên nét ở mọi khoảng cách và chỉ tốn một lệnh vẽ. */
const blob = (sx: number, sy: number, sz: number, x: number, y: number, z: number, rz = 0) => new THREE.SphereGeometry(1, 20, 14).scale(sx, sy, sz).rotateZ(rz).translate(x, y, z);
export const FACE = mergeGeometries([HEAD, blob(0.03, 0.024, 0.026, 0, -0.135, 0.418), blob(0.04, 0.085, 0.06, 0.455, -0.07, 0, -0.18), blob(0.04, 0.085, 0.06, -0.455, -0.07, 0, 0.18), new THREE.CylinderGeometry(0.082, 0.09, 0.2, 24).translate(0, -HEAD_UP, 0)])!;

const PARS = `uniform vec4 uEye, uMouth, uMood; uniform vec2 uGaze; uniform vec3 uIrisA, uIrisB, uHair, uBlush; varying vec3 vHp;
float aaF(float d, float px){ return clamp(.5 - d / px, 0., 1.); }
float elF(vec2 p, vec2 r){ float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-3); }
float sgF(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 q = p - a, e = b - a; float h = clamp(dot(q, e) / dot(e, e), 0., 1.); return length(q - e * h) - mix(r0, r1, h); }`;
const BODY = `float fRough = 0.; vec3 fGlow = vec3(0.);
if (vHp.z > .02) {
  vec2 f = vec2(atan(vHp.x, vHp.z + .12) * .53, vHp.y); float px = max(length(vec2(dFdx(f.x), dFdy(f.x))), length(vec2(dFdx(f.y), dFdy(f.y)))) + 1e-5; vec3 col = diffuseColor.rgb;
  vec2 ck = (vec2(abs(f.x), f.y) - vec2(.262, -.185)) / vec2(.074, .046); col = mix(col, uBlush, exp(-dot(ck, ck)) * uMood.z); vec2 ns = (f - vec2(0., -.14)) / .034; col = mix(col, uBlush, exp(-dot(ns, ns)) * .28);
  float s = f.x < 0. ? -1. : 1.; vec2 q = vec2(s * f.x - .168, f.y + .068), R = vec2(.08, .112), e = q / R; float sq = uEye.y, shut = max(clamp(uEye.x, 0., 1.), smoothstep(.72, .96, sq)), bow = smoothstep(.35, .75, sq), arc = 1. - e.x * e.x;
  vec2 C = mix(vec2(-.3, -.24), vec2(-.42, .56), bow), U = mix(vec2(1.3, .1), C, shut), L = mix(vec2(-1.3, 0.), mix(vec2(-.42, .56), C, shut), max(smoothstep(.12, 1., sq) * .9, smoothstep(.55, 1., shut)));
  float yU = U.x + U.y * arc, yL = L.x + L.y * arc, dU = (e.y - yU) * R.y / sqrt(1. + pow(2. * U.y * e.x * R.y / R.x, 2.)), dL = (yL - e.y) * R.y / sqrt(1. + pow(2. * L.y * e.x * R.y / R.x, 2.)), dE = elF(q, R), dO = max(dE, max(dU, dL)), op = aaF(dO, px);
  float lid = aaF(dE, px) * (1. - op); col = mix(col, col * vec3(.96, .86, .84), lid * .6);
  if (op > 0.) {
    vec2 g = q - vec2(s * uGaze.x * .02, .004 + uGaze.y * .016), i = g / vec2(.063, .099); float r = length(i), k = clamp(i.y * .5 + .5, 0., 1.);
    vec3 w = mix(vec3(.98, .97, .98), vec3(.72, .72, .82), smoothstep(.3, 1.05, e.y)), c = mix(uIrisB, uIrisA, smoothstep(.12, .8, k)); c = mix(c, uIrisA * .3, smoothstep(.74, 1., r)); vec2 b = (i - vec2(0., -.52)) / vec2(.72, .42); c += (uIrisB * .8 + .12) * exp(-dot(b, b) * 1.6);
    c = mix(c, uIrisA * .1, aaF((length(i / vec2(.44, .46)) / uEye.z - 1.) * .035, px)); c *= mix(.6, 1., smoothstep(0., .04, -dO)); w = mix(w, c, aaF((r - 1.) * .07, px));
    float wob = sin(uMood.w * 5.) * .05 * uEye.w, h = max(aaF((length((i - vec2(s * .3 + wob, .42)) / vec2(.32, .28)) - 1.) * .02, px), aaF((length((i - vec2(s * -.3 - wob, -.42)) / vec2(.17, .15)) - 1.) * .011, px)); h = max(h, uEye.w * .75 * smoothstep(.022, .004, -max(dE, dL)) * step(e.y, 0.));
    w = mix(w, vec3(1.), h); col = mix(col, w, op); fGlow = (vec3(.95) * h + w * .16) * op; fRough = op;
  }
  float mid = (max(-1., yL) + min(1., yU)) * .5, up = mix(smoothstep(-.2, .45, e.y - mid), 1., smoothstep(.7, 1., shut)), th = max(.0125 * (1. + .35 * e.x) * up, .5 * px * up); float ln = up > .02 ? aaF(abs(dO) - th, px) * smoothstep(1.35, 1.1, abs(e.x)) : 0.; ln = max(ln, .3 * aaF(abs(dO) - .0022, px) * step(e.y, mid) * step(abs(e.x), 1.1));
  float ya = clamp(min(.5, U.x + U.y * .26), -1., 1.) * R.y, dn = mix(1., -.7, shut * (1. - bow)); vec2 a0 = vec2(.069, ya); float la = sgF(q, a0, a0 + vec2(.026, .016 * dn), .009, .002); if (uMood.x > .5) la = min(la, min(sgF(q, a0 + vec2(-.009, .012 * dn), a0 + vec2(.018, .038 * dn), .007, .0015), sgF(q, a0 + vec2(-.026, .024 * dn), a0 + vec2(-.008, .052 * dn), .006, .0015)));
  ln = max(ln, aaF(la, px)); col = mix(col, uHair * .22, ln); fGlow *= 1. - ln;
  vec2 b = vec2(q.x, f.y - .088 - uMouth.w * .034 + uEye.x * .012); float by = b.y + b.x * uMood.y + b.x * b.x * 2.4; col = mix(col, uHair * .6, .92 * aaF(length(vec2(max(abs(b.x) - .05, 0.), by)) - max(.0085 * (1. - 5. * max(b.x, -.03)), .45 * px), px));
  float o = clamp(uMouth.x, 0., 1.2), sm = uMouth.y, rn = uMouth.z, W = .046 + .014 * sm + .014 * o, xn = clamp(f.x / W, -1., 1.), bd = sm * (.02 + .01 * o), yT = -.222 + bd * (xn * xn - .4), H = max(o * .082, .001); vec2 m = vec2(f.x, f.y + .222);
  float dM = max(f.y - yT, elF(vec2(f.x, yT - f.y), vec2(W, max(H, .004)))), dR = elF(m + vec2(0., .012), vec2(.02 + .016 * o, .012 + .042 * o)); dM = mix(dM, dR, rn); float in_ = aaF(dM, px) * smoothstep(.03, .1, o);
  if (in_ > 0.) { vec3 c = mix(vec3(.2, .018, .03), vec3(.36, .05, .07), smoothstep(0., H, yT - f.y)); c = mix(c, vec3(.86, .24, .27), aaF(elF(vec2(f.x, f.y - (yT - H * .98)), vec2(W * .62, H * .5)), px)); if (rn < .5 && o > .25) c = mix(c, vec3(1., .97, .93), aaF(max(yT - min(.017, H * .3) - f.y, abs(f.x) - W * .76), px)); col = mix(col, c, in_); fRough = max(fRough, in_ * .7); fGlow *= 1. - in_; }
  float lp = min(rn < .6 ? length(vec2(max(abs(f.x) - W, 0.), (f.y - yT) / sqrt(1. + pow(2. * bd * xn / W, 2.)))) : 1., o > .06 ? abs(dM) : 1.); col = mix(col, vec3(.3, .055, .06), .9 * aaF(lp - max(.0045, .45 * px), px));
  if (uEye.w > .02) {
    // nước mắt: vệt ướt từ khóe mắt chảy theo má, giọt lăn xuống cằm
    float wet = 0., bead = 0.; for (int k = 0; k < 2; k++) { float ph = fract(uMood.w * .42 + float(k) * .5 + (s > 0. ? .21 : 0.)); vec2 c = vec2(.012 + .05 * ph, -.108 - .2 * ph * ph); wet = max(wet, aaF(sgF(q, vec2(.012, -.104), c, .013, .009), px) * (1. - ph * .6)); bead = max(bead, aaF(elF(q - c, vec2(.017, .024)), px)); }
    wet *= uEye.w; bead *= uEye.w; col = mix(col, vec3(.6, .85, 1.), max(wet * .5, bead * .92)); fGlow += vec3(.16, .2, .24) * bead; fRough = max(fRough, max(wet, bead));
  }
  diffuseColor.rgb = col;
}`;
const lin = (c: string) => new THREE.Color(c);
/** Da mịn, ấm: chỗ tối ngả hồng, viền sáng nhẹ. */
const SKIN = `{ float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); outgoingLight += diffuseColor.rgb * vec3(.3, .16, .12) * rim * (1. - fRough);
#if NUM_DIR_LIGHTS > 0
float nl = dot(normal, directionalLights[0].direction); outgoingLight += diffuseColor.rgb * vec3(.26, .085, .05) * smoothstep(-.7, 0., nl) * (1. - smoothstep(0., .75, nl)) * (1. - fRough);
#endif
}`;
export type FaceMat = THREE.MeshStandardMaterial & { face: Record<"uEye" | "uMouth" | "uMood", { value: THREE.Vector4 }> & { uGaze: { value: THREE.Vector2 } } };
/** Vật liệu mặt của một người (mỗi người một bản vì nét mặt khác nhau, shader dùng chung). */
export function makeFace(K: Look): FaceMat {
  const m = new THREE.MeshStandardMaterial({ color: natural(K.skin), roughness: 0.62, envMapIntensity: 0.6 }) as FaceMat;
  const u = { uEye: { value: new THREE.Vector4(0, 0, 1, 0) }, uMouth: { value: new THREE.Vector4(0, 0.5, 0, 0) }, uMood: { value: new THREE.Vector4(K.lashes ? 1 : 0, 0, 0.5, 0) }, uGaze: { value: new THREE.Vector2() }, uIrisA: { value: lin(K.eyes[0]) }, uIrisB: { value: lin(K.eyes[1]) }, uHair: { value: lin(K.hairColor) }, uBlush: { value: lin(K.blush ?? "#ff8f86") } };
  m.face = u; m.customProgramCacheKey = () => "face";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHp; uniform vec4 uMouth, uMood; uniform vec4 uEye;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHp = position; { float fz = smoothstep(.02, .24, position.z); vec2 k = vec2(abs(position.x) - .26, position.y + .2); transformed += normal * uGazePuff * .05 * exp(-dot(k, k) * 40.) * fz; transformed.y -= clamp(uMouth.x, 0., 1.) * .02 * smoothstep(-.2, -.38, position.y) * fz; }").replace("varying vec3 vHp;", "varying vec3 vHp; uniform float uGazePuff;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${PARS}`).replace("#include <map_fragment>", BODY).replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, fRough);").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += fGlow;").replace("#include <opaque_fragment>", `${SKIN}\n#include <opaque_fragment>`);
    s.uniforms.uGazePuff = puffs.get(m)!;
  };
  puffs.set(m, { value: 0 }); return m;
}
const puffs = new WeakMap<THREE.Material, { value: number }>();
/** Đặt nét mặt theo dáng. `gx`, `gy` = hướng nhìn của con ngươi (−1…1). */
export function setFace(m: FaceMat, r: Rig, t: number, gx: number, gy: number) {
  const smile = Math.max(-1, Math.min(1, 0.55 + r.squint * 0.5 - Math.max(0, r.brow) * 1.7)), sad = Math.max(0, r.brow);
  m.face.uEye.value.set(r.lid, r.squint, r.pupil, r.tears); m.face.uMouth.value.set(r.mouth, smile, r.round ?? 0, r.arch); m.face.uMood.value.y = r.brow * 0.42 + 0.06; m.face.uMood.value.z = 0.5 + r.squint * 0.25 + sad * 0.1; m.face.uMood.value.w = t; m.face.uGaze.value.set(gx, gy); puffs.get(m)!.value = r.puff;
}
/** Kính gọng tròn và râu ngắn. */
const RIM = new THREE.TorusGeometry(0.118, 0.012, 10, 40), BAR = new THREE.CylinderGeometry(0.009, 0.009, 1, 8);
const frame = new THREE.MeshStandardMaterial({ color: "#5a3a2a", roughness: 0.3 });
export const Glasses = () => <group position={[0, -0.068, 0]}>{[-1, 1].map((d) => <group key={d}><mesh geometry={RIM} material={frame} position={[d * 0.168, 0, 0.425]} rotation={[0, d * 0.36, 0]} /><mesh geometry={BAR} material={frame} scale={[1, 0.36, 1]} position={[d * 0.375, 0.03, 0.22]} rotation={[Math.PI / 2, 0, d * 0.42]} /></group>)}<mesh geometry={BAR} material={frame} scale={[1, 0.1, 1]} position={[0, 0.02, 0.455]} rotation={[0, 0, Math.PI / 2]} /></group>;
