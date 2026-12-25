import type { Act, FeelingId } from "@lucy/game-engine";

/**
 * Diễn xuất của Lucy: mỗi việc là một hàm theo thời gian, đặt đầu, mí mắt, mỏ và ĐẦU CÁNH (điểm phải với tới); Owl.tsx tự xoay cánh cho chạm điểm đó.
 * Toán thuần, không phụ thuộc Three.js (test ở test/acting.test.ts). Tọa độ thân: chân y = 0, mặt +z, vai y ≈ 1, mỏ ≈ (0, 1.13, 0.55).
 */
export type V3 = [number, number, number];
export type ActId = Act | "cheer" | "fly" | "mourn";
export interface Rig {
  /** nhún lên (m), ngả trước, nghiêng, xoay thân */ y: number; pitch: number; roll: number; yaw: number;
  /** đầu: cúi (+), quay, nghiêng */ hx: number; hy: number; hz: number;
  /** đầu cánh trái, phải */ l: V3; r: V3;
  /** mí mắt 0 mở – 1 nhắm; cười híp 0–1; lông mày + buồn/− quả quyết, nhướng 0–1; mỏ mở 0–1; con ngươi */ lid: number; squint: number; brow: number; arch: number; mouth: number; pupil: number;
  /** vật cầm: vị trí, ngả, nghiêng */ hold: V3; tip: number; twist: number;
  /** nước mắt 0–1, phồng má 0–1, miệng tròn chữ o 0–1 */ tears: number; puff: number; round: number;
}
const REST_L: V3 = [-0.36, 0.38, 0.06], REST_R: V3 = [0.36, 0.38, 0.06];
export const rest = (): Rig => ({ y: 0, pitch: 0, roll: 0, yaw: 0, hx: 0, hy: 0, hz: 0, l: [...REST_L], r: [...REST_R], lid: 0.12, squint: 0, brow: 0, arch: 0.3, mouth: 0, pupil: 1, hold: [0.12, 0.74, 0.66], tip: 0, twist: 0, tears: 0, puff: 0, round: 0 });

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const to = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const wave = (t: number, hz: number, ph = 0) => Math.sin(t * hz * 6.2832 + ph);
/** Vào rồi ra trong một nhịp `T`: 0→1 trong [a,b], giữ, 1→0 trong [c,d]. */
const beat = (t: number, T: number, a: number, b: number, c: number, d: number) => { const k = t % T; return ease(a, b, k) * (1 - ease(c, d, k)); };

/** Chu kỳ một miếng ăn/một ngụm uống (giây): cảnh 3D dùng để bớt đồ ăn, phát tiếng nhai đúng lúc. */
export const BITE = 1.7, SIP = 2.6;
/** Đưa lên mỏ ở giây thứ mấy trong một miếng/một ngụm: lúc đồ ăn vơi đi. */
export const AT_BEAK = 0.6;
/** Việc làm mãi tới khi có lệnh khác (xem ti vi, ngủ, đọc sách…). Các việc còn lại xong thì Lucy đứng/ngồi yên. */
export const STAYS: ReadonlySet<Act> = new Set<Act>(["idle", "sit", "lie", "sleep", "watch", "listen", "bath", "read", "study"]);
/** Diễn bao nhiêu giây thì xong (việc làm mãi: bấy nhiêu giây là nhận được lệnh kế tiếp trong hàng đợi). */
const LASTS: Partial<Record<Act, number>> = {
  idle: 0.7, sit: 1.6, lie: 2.4, sleep: 5, watch: 6, listen: 6, bath: 6, read: 6, study: 6, go: 0.8, around: 0.4, run: 0.4, press: 1.5, open: 1.7, take: 1.5, put: 1.6, eat: BITE * 3 + 0.4, drink: SIP * 2, cook: 6.6, wash: 5.2, brush: 6, clean: 5.2, sweep: 6.5, water: 5,
  hug: 4, talk: 1.5, look: 4.2, jump: 3.4, dance: 9, sing: 9, guitar: 10, laugh: 4, smile: 3.4, cry: 5.6, wave: 2.8, shake: 1.8, nod: 1.8, think: 2.8, out: 1.6,
};
export const lasts = (a: Act): number => LASTS[a] ?? 2;
/** Tay chạm vào đồ vật ở giây thứ mấy: đúng lúc đó ti vi mới sáng, tủ mới mở, món ăn mới rời kệ. */
export const touchAt = (a: Act): number => ({ press: 0.45, open: 0.4, take: 0.55, put: 0.6, cook: 5.9, eat: 0, drink: 0 } as Partial<Record<Act, number>>)[a] ?? 0;
type Play = (r: Rig, t: number) => void;
const PLAY: Partial<Record<ActId, Play>> = {
  jump: (r, t) => { const k = Math.abs(wave(t, 0.9)); r.y = k * 0.55; r.l = [-0.95, 0.75 + k * 0.7, 0.05]; r.r = [0.95, 0.75 + k * 0.7, 0.05]; r.squint = 0.6; r.mouth = 0.45 * k; r.hx = -0.12; },
  cheer: (r, t) => { const k = Math.abs(wave(t, 1.4)); r.y = k * 0.34; r.l = [-0.7, 1.62 + wave(t, 3) * 0.08, 0.12]; r.r = [0.7, 1.62 + wave(t, 3, 1) * 0.08, 0.12]; r.squint = 0.75; r.mouth = 0.55; r.hx = -0.16; r.hz = wave(t, 0.7) * 0.12; },
  dance: (r, t) => { const s = wave(t, 1), b = Math.abs(wave(t, 1)); r.y = b * 0.13; r.roll = s * 0.17; r.yaw = wave(t, 0.25) * 0.55; r.hz = -s * 0.22; r.l = [-0.8, 1 + s * 0.5, 0.25]; r.r = [0.8, 1 - s * 0.5, 0.25]; r.squint = 0.6; r.mouth = 0.25; },
  sing: (r, t) => { const v = 0.45 + 0.55 * Math.abs(wave(t, 0.9) * wave(t, 0.37)); r.hx = -0.2 - v * 0.1; r.hz = wave(t, 0.4) * 0.14; r.roll = wave(t, 0.4) * 0.05; r.mouth = v; r.round = 0.8; r.lid = 0.25; r.squint = 0.45; r.l = to([-0.6, 0.7, 0.45], [-0.85, 1.1, 0.35], v); r.r = [0.14, 0.98, 0.72]; r.hold = [0.1, 1.02, 0.78]; r.tip = -0.5; },
  laugh: (r, t) => { const k = Math.abs(wave(t, 3.4)); r.arch = 1; r.hx = -0.28 + k * 0.08; r.y = k * 0.03; r.pitch = -0.08; r.squint = 1; r.mouth = 0.55 + k * 0.4; r.l = [-0.24, 0.62, 0.56]; r.r = [0.24, 0.6, 0.58]; r.hz = wave(t, 0.5) * 0.12; r.puff = 0.6; },
  smile: (r, t) => { r.squint = 0.85; r.arch = 1; r.hz = 0.16 + wave(t, 0.3) * 0.05; r.mouth = 0.18; r.l = [-0.4, 0.62, 0.46]; r.r = [0.4, 0.62, 0.46]; r.y = Math.abs(wave(t, 0.6)) * 0.03; },
  cry: (r, t) => {
    // khóc òa: miệng mếu, mày nhíu lên, vai rung; thỉnh thoảng đưa nắm tay lên dụi một bên mắt
    const T = 5.6, c = t % T, wipeR = beat(c, T, 1.5, 1.9, 2.7, 3.1), wipeL = beat(c, T, 3.4, 3.8, 4.6, 5), wipe = Math.max(wipeR, wipeL), sob = Math.max(0, wave(t, 2.1)), rub = wave(t, 2.4) * 0.018;
    r.hx = 0.1 + sob * 0.05 + wipe * 0.16; r.hz = (wipeR - wipeL) * -0.1 + wave(t, 0.3) * 0.04; r.lid = 0.16 + ease(0.15, 0.5, wipe) * 0.84; r.brow = 1.35; r.arch = 0.95; r.pupil = 1.14; r.mouth = 0.3 + sob * 0.32; r.tears = 1; r.y = sob * 0.014; r.pitch = 0.05 + sob * 0.02;
    r.r = to([0.27, 0.5, 0.26], [0.17 + rub, 1.12, 0.47], wipeR); r.l = to([-0.27, 0.5, 0.26], [-0.17 + rub, 1.12, 0.47], wipeL);
  },
  mourn: (r, t) => { r.hx = 0.24; r.pitch = 0.07; r.lid = 0.24; r.brow = 1.05; r.arch = 0.7; r.l = [-0.3, 0.37, 0.12]; r.r = [0.3, 0.37, 0.12]; r.hz = wave(t, 0.2) * 0.06; },
  wave: (r, t) => { r.r = [0.78 + wave(t, 2.2) * 0.17, 1.6, 0.26]; r.squint = 0.5; r.hz = -0.12; r.mouth = 0.3; },
  hug: (r, t) => { const k = ease(0.1, 0.8, t); r.l = to([-0.95, 0.9, 0.35], [-0.3, 0.78, 0.86], k); r.r = to([0.95, 0.9, 0.35], [0.3, 0.86, 0.86], k); r.pitch = 0.14 * k; r.hz = 0.22 * k; r.squint = 0.9; r.lid = 0.4 * k; },
  talk: (r, t) => { r.mouth = 0.12 + 0.5 * Math.abs(wave(t, 2.7) * wave(t, 0.9)); r.hx = wave(t, 1.1) * 0.05; r.r = [0.56, 0.72 + wave(t, 0.8) * 0.12, 0.5]; r.l = [-0.56, 0.68 + wave(t, 0.6, 1) * 0.1, 0.46]; },
  look: (r, t) => { r.arch = 0.8; r.pitch = 0.1; r.hx = 0.03; r.pupil = 1.12; r.lid = 0.02; r.hz = beat(t, 4, 1, 1.5, 2.6, 3.1) * 0.34; r.l = [-0.52, 0.5, 0.36]; r.r = [0.52, 0.5, 0.36]; },
  think: (r, t) => { r.hz = 0.24; r.hx = -0.1; r.hy = 0.25; r.r = [0.2, 1, 0.6]; r.l = [-0.2, 0.7, 0.55]; r.lid = 0.25; r.brow = -0.2; r.y = wave(t, 0.4) * 0.01; },
  press: (r, t) => { const k = beat(t, 2.2, 0.1, 0.45, 0.65, 1); r.r = to([0.44, 0.78, 0.5], [0.3, 0.98, 0.95], k); r.pitch = 0.08 * k; r.hold = [r.r[0], r.r[1] + 0.02, r.r[2] + 0.06]; r.tip = -0.4; },
  watch: (r, t) => { const fun = beat(t, 9, 4.6, 4.9, 6.3, 6.8); r.pupil = 1.15; r.lid = 0.04; r.squint = fun * 0.9; r.mouth = fun * (0.35 + 0.3 * Math.abs(wave(t, 3.2))); r.hx = -fun * 0.12 + 0.02; r.y = fun * Math.abs(wave(t, 3.2)) * 0.02; r.l = [-0.34, 0.52, 0.52]; r.r = [0.34, 0.5, 0.56]; r.hz = wave(t, 0.12) * 0.08; },
  listen: (r, t) => { r.r = [0.6, 1.2, 0.2]; r.hz = -0.16 + wave(t, 1.05) * 0.07; r.hx = Math.abs(wave(t, 1.05)) * 0.08; r.lid = 0.4; r.squint = 0.5; r.roll = wave(t, 0.52) * 0.05; r.y = Math.abs(wave(t, 1.05)) * 0.03; },
  open: (r, t) => { const k = ease(0.15, 0.5, t), p = ease(0.6, 1.2, t); r.r = to([0.3, 0.9, 0.95], [0.72, 0.86, 0.5], p); r.l = [-0.4, 0.62, 0.42]; r.pitch = 0.1 * k * (1 - p) - 0.07 * p; r.lid = 0.05; },
  take: (r, t) => { const k = ease(0.1, 0.6, t) * (1 - ease(0.8, 1.35, t)); r.r = to([0.3, 0.72, 0.6], [0.24, 0.95, 1.02], k); r.pitch = 0.16 * k; r.hold = [r.r[0] - 0.05, r.r[1] + 0.1, r.r[2] + 0.06]; r.l = to([-0.28, 0.64, 0.55], [-0.5, 0.6, 0.35], k); },
  put: (r, t) => { const k = ease(0.1, 0.6, t) * (1 - ease(1, 1.5, t)); r.r = to([0.36, 0.7, 0.56], [0.2, 0.98, 1.02], k); r.pitch = 0.18 * k; r.hold = [r.r[0] - 0.05, r.r[1] + 0.08, r.r[2] + 0.05]; r.hx = 0.12 * k; },
  eat: (r, t) => {
    // khuỷu gập, tay đưa miếng ăn lên đúng miệng; đầu cúi đón miếng, cắn, hạ tay rồi ngậm miệng nhai
    const c = t % BITE, up = ease(0.05, 0.45, c) * (1 - ease(0.7, 1.05, c)), chew = ease(0.72, 0.85, c) * (1 - ease(1.5, 1.68, c)), jaw = Math.abs(wave(c, 2.6));
    r.r = to([0.24, 0.7, 0.4], [0.1, 1.0, 0.46], up); r.l = [-0.23, 0.67, 0.37]; r.hold = to([0.17, 0.72, 0.47], [0.02, 1.06, 0.53], up); r.tip = up * 0.35;
    r.mouth = c < 0.64 ? ease(0.2, 0.42, c) * 0.8 : 0.03 + chew * jaw * 0.06; r.hx = 0.1 + up * 0.08 + chew * jaw * 0.035; r.hz = chew * wave(c, 1.3) * 0.03; r.puff = chew * (0.7 + jaw * 0.3); r.squint = chew * 0.7; r.pupil = 1.08; r.pitch = 0.03 + up * 0.03;
  },
  drink: (r, t) => { const c = t % SIP, up = ease(0.1, 0.6, c) * (1 - ease(1.7, 2.2, c)); r.r = to([0.15, 0.7, 0.42], [0.13, 1.02, 0.47], up); r.l = to([-0.13, 0.7, 0.42], [-0.11, 1.02, 0.47], up); r.hold = to([0.01, 0.76, 0.47], [0.01, 1.08, 0.52], up); r.tip = -up * 1.05; r.hx = 0.08 - up * 0.3; r.mouth = up * 0.3; r.lid = up * 0.7; r.squint = c > 2 ? 0.8 : 0.1; },
  cook: (r, t) => { const toss = beat(t, 4.4, 2.6, 2.85, 3, 3.3); r.r = [0.32 + Math.cos(t * 5) * 0.12, 0.92 + toss * 0.22, 0.9 + Math.sin(t * 5) * 0.1]; r.hold = [r.r[0] - 0.04, r.r[1] + 0.08, r.r[2] + 0.08]; r.tip = 0.9; r.l = [-0.52, 0.56, 0.3]; r.hx = 0.24 - toss * 0.2; r.pitch = 0.06; r.squint = 0.3; r.roll = wave(t, 0.8) * 0.02; },
  wash: (r, t) => { const s = wave(t, 1.9); r.l = [-0.12 + s * 0.07, 0.9 - s * 0.05, 0.86]; r.r = [0.12 - s * 0.07, 0.9 + s * 0.05, 0.88]; r.hold = [0, 0.94, 0.9]; r.hx = 0.26; r.pitch = 0.1; },
  bath: (r, t) => { const k = beat(t, 3.4, 0.2, 0.6, 1.6, 2); r.r = to([0.52, 0.74 + wave(t, 1.6) * 0.1, 0.42], [0.2 + wave(t, 2.4) * 0.1, 1.55, 0.2], k); r.l = [-0.5, 0.74 - wave(t, 1.6) * 0.12, 0.44]; r.squint = 0.7; r.lid = 0.2 + k * 0.5; r.hz = wave(t, 0.35) * 0.1; r.mouth = 0.12; },
  brush: (r, t) => { const s = wave(t, 3.2); r.r = [0.34 + s * 0.06, 1.02, 0.72]; r.hold = [0.15 + s * 0.07, 1.1, 0.7]; r.twist = 1.45; r.mouth = 0.5; r.hx = -0.06; r.hz = s * 0.03; r.l = [-0.42, 0.62, 0.42]; r.lid = 0.18; },
  clean: (r, t) => { r.r = [0.24 + Math.cos(t * 6) * 0.2, 0.9 + Math.sin(t * 6) * 0.06, 0.92]; r.hold = [r.r[0], r.r[1] - 0.01, r.r[2] + 0.05]; r.hx = 0.24; r.pitch = 0.12; r.l = [-0.5, 0.56, 0.36]; },
  sweep: (r, t) => { const s = wave(t, 0.75); r.yaw = s * 0.28; r.l = [-0.02 + s * 0.12, 0.98, 0.62]; r.r = [0.16 + s * 0.16, 0.66, 0.72]; r.hold = [0.1 + s * 0.16, 0.8, 0.7]; r.twist = -0.12 - s * 0.32; r.tip = -0.2; r.hx = 0.24; r.pitch = 0.06; r.roll = s * 0.04; },
  water: (r, t) => { r.r = [0.24, 0.92, 0.86]; r.l = [-0.08, 0.84, 0.72]; r.hold = [0.12, 0.98, 0.94]; r.tip = 0.55 + wave(t, 0.3) * 0.12; r.hx = 0.16; r.squint = 0.35; r.hz = 0.08; },
  read: (r, t) => { const flip = beat(t, 4.2, 3.1, 3.4, 3.7, 4.05); r.l = [-0.27, 0.66, 0.66]; r.r = to([0.27, 0.66, 0.66], [0.02, 0.86, 0.74], flip); r.hold = [0, 0.76, 0.74]; r.tip = -0.62; r.hx = 0.3; r.hy = wave(t, 0.35) * 0.12; r.lid = 0.3; r.pupil = 1.05; },
  study: (r, t) => { const think = beat(t, 8, 5.2, 5.7, 7.2, 7.8), s = wave(t, 2.6); r.r = to([0.2 + (t * 0.06 % 0.16) + s * 0.015, 0.7 + s * 0.012, 0.86], [0.2, 1.02, 0.62], think); r.hold = [r.r[0] - 0.03, r.r[1] + 0.1, r.r[2] + 0.03]; r.tip = 0.5; r.twist = -0.3; r.l = [-0.28, 0.66, 0.8]; r.hx = mix(0.32, -0.12, think); r.hy = think * 0.3; r.hz = think * 0.18; r.pitch = 0.08 * (1 - think); r.lid = 0.22; },
  guitar: (r, t) => { const s = wave(t, 1.9); r.l = [-0.66, 0.98 + wave(t, 0.6) * 0.04, 0.5]; r.r = [0.2, 0.7 + s * 0.09, 0.72]; r.hold = [0.06, 0.68, 0.6]; r.hz = wave(t, 0.48) * 0.13; r.hx = 0.08; r.roll = wave(t, 0.48) * 0.05; r.squint = 0.5; r.lid = 0.3; r.mouth = 0.15; r.y = Math.abs(wave(t, 0.95)) * 0.02; },
  shake: (r, t) => { const k = 1 - ease(1.1, 1.6, t); r.hy = wave(t, 1.7) * 0.5 * k; r.brow = 0.35; r.lid = 0.25; r.l = [-0.6, 0.62, 0.36]; r.r = [0.6, 0.62, 0.36]; },
  nod: (r, t) => { const k = 1 - ease(1.1, 1.6, t); r.hx = Math.abs(wave(t, 0.95)) * 0.3 * k; r.squint = 0.5; r.mouth = 0.12; },
  sleep: (r, t) => { const b = wave(t, 0.2); r.lid = 1; r.mouth = 0.1 + Math.max(0, b) * 0.18; r.puff = 0.5 + b * 0.5; r.l = [-0.5, 0.42, 0.3]; r.r = [0.44, 0.52, 0.42]; r.hx = 0.05; r.hz = 0.14; },
  lie: (r, t) => { r.l = [-0.62, 0.52, 0.24]; r.r = [0.36, 0.62, 0.46]; r.lid = 0.3 + beat(t, 6, 3, 3.6, 4.6, 5.2) * 0.4; r.hz = 0.08; },
  sit: (r, t) => { r.l = [-0.44, 0.44, 0.42]; r.r = [0.44, 0.44, 0.42]; r.hz = beat(t, 7, 3, 3.5, 5, 5.5) * 0.18; },
  out: (r, t) => { PLAY.wave!(r, t); },
};
/** Nét mặt và dáng theo cảm giác, chồng lên việc đang làm (yếu hơn khi đang bận). */
const FEEL: Record<FeelingId, Play> = {
  HAPPY: (r, t) => { r.squint = Math.max(r.squint, 0.4); r.arch = Math.max(r.arch, 0.9); r.mouth = Math.max(r.mouth, 0.1); r.y += Math.abs(wave(t, 0.5)) * 0.015; },
  OK: () => {},
  HUNGRY: (r, t) => { const rub = beat(t, 6, 1, 1.5, 3.6, 4.2); r.brow += 0.45; r.hx += 0.1 + rub * 0.16; r.r = to(r.r, [0.12 + wave(t, 1.4) * 0.08, 0.56, 0.62], rub); r.l = to(r.l, [-0.16, 0.6, 0.6], rub); },
  THIRSTY: (r, t) => { r.mouth = Math.max(r.mouth, 0.35 + Math.abs(wave(t, 1.6)) * 0.2); r.brow += 0.3; r.hx -= 0.04; r.puff = 0.5 + wave(t, 1.6) * 0.5; },
  SLEEPY: (r, t) => { const yawn = beat(t, 8, 4, 4.8, 6, 6.8), nod = beat(t, 8, 1.2, 2.6, 2.8, 3); r.lid = Math.max(r.lid, 0.6 + yawn * 0.35); r.hx += 0.1 + nod * 0.24 - yawn * 0.3; r.mouth = Math.max(r.mouth, yawn); r.r = to(r.r, [0.2, 1.04, 0.7], yawn); },
  TIRED: (r) => { r.lid = Math.max(r.lid, 0.46); r.hx += 0.12; r.pitch += 0.05; r.brow += 0.3; r.l[1] -= 0.06; r.r[1] -= 0.06; },
  DIRTY: (r, t) => { const s = beat(t, 5, 2, 2.2, 2.9, 3.1); r.roll += wave(t, 6) * 0.05 * s; r.hz += wave(t, 6, 1) * 0.09 * s; r.brow += 0.25; },
  SAD: (r, t) => { PLAY.mourn!(r, t); r.tears = beat(t, 7, 2, 2.4, 5.4, 6); },
  BORED: (r, t) => { r.lid = Math.max(r.lid, 0.4); r.hy += wave(t, 0.09) * 0.55; r.hx += beat(t, 9, 5, 6, 7, 8) * 0.18; r.hz += 0.08; r.puff = beat(t, 9, 5, 6, 7, 8); },
};
const BOTH: ReadonlySet<ActId> = new Set<ActId>(["eat", "drink", "take", "put", "cook", "sing", "read", "study", "guitar", "sweep", "brush", "clean", "water", "wash", "bath", "press", "fly"]);
export interface Moment { act: ActId; /** giây từ lúc bắt đầu việc này */ t: number; /** đồng hồ chung */ now: number; feel: FeelingId; run: number; stride: number; air: boolean; talk: boolean; sit: boolean; lie: boolean; /** đang cầm đồ trên tay */ hold?: boolean }
/** Việc cầm bằng hai tay: món đồ theo trung bình hai bàn tay. */
const TWO: ReadonlySet<ActId> = new Set<ActId>(["drink", "read", "wash", "water", "sweep", "guitar"]), FAR: ReadonlySet<ActId> = new Set<ActId>(["press", "open", "take", "put", "hug", "cry", "cook"]);
/** Tay người có hạn: điểm ngoài tầm với thì kéo về đúng hướng đó (tay không bị kéo dài), món đang cầm đi theo bàn tay. */
function within(r: Rig, act: ActId) {
  const max = FAR.has(act) ? 0.58 : 0.51, pull = (p: V3, side: number): V3 => { const x = p[0] - side * 0.235, y = p[1] - 0.825, z = p[2], n = Math.hypot(x, y, z), k = n > max ? max / n : 1; return [side * 0.235 + x * k, 0.825 + y * k, z * k]; };
  const l = pull(r.l, -1), R = pull(r.r, 1), two = TWO.has(act), d = (i: 0 | 1 | 2) => (two ? (l[i] - r.l[i] + R[i] - r.r[i]) / 2 : R[i] - r.r[i]);
  r.hold = [r.hold[0] + d(0), r.hold[1] + d(1), r.hold[2] + d(2)]; r.l = l; r.r = R;
}
/** Dáng ở một thời điểm. */
export function rigAt(m: Moment): Rig {
  const r = rest(), n = m.now, moving = m.run > 0.2;
  const act: ActId = m.air ? "fly" : moving ? "go" : m.act === "idle" || m.act === "go" || m.act === "around" || m.act === "run" ? (m.lie ? "lie" : m.sit ? "sit" : "idle") : m.act;
  if (act === "fly") { const f = wave(n, 5.5); r.l = [-0.98, 0.98 + f * 0.34, 0]; r.r = [0.98, 0.98 + f * 0.34, 0]; r.squint = 0.3; r.pitch = 0.1; r.mouth = 0.2; }
  else if (act === "go") {
    // người đi: tay đánh ngược chân, khuỷu gập dần khi chạy, vai xoay nhẹ, thân nhún theo bước chứ không lắc ngang
    const s = Math.sin(m.stride), k = m.run, fast = ease(0.75, 1, k), arm = (d: 1 | -1): V3 => { const f = s * d; return [d * (0.3 - fast * 0.04), 0.38 + fast * 0.17 + Math.max(0, f) * 0.09, 0.05 + fast * 0.1 + f * (0.22 + fast * 0.04)]; };
    r.y = -Math.abs(s) * 0.04 * k; r.yaw = -s * 0.09 * k; r.hy = s * 0.07 * k; r.roll = s * 0.018 * k; r.pitch = (0.03 + fast * 0.07) * k; r.hx = -fast * 0.05; r.l = to(r.l, arm(-1), k); r.r = to(r.r, arm(1), k); r.squint = 0.15;
  } else PLAY[act]?.(r, m.t);
  // cầm đồ thì cánh phải giữ ngang bụng, trừ khi việc đang làm đã dùng tay
  if (m.hold && !BOTH.has(act)) { r.r = [0.27, 0.69, 0.36]; r.hold = [0.19, 0.7, 0.44]; r.tip = 0; r.twist = 0; }
  if (act === "idle") { r.hy = wave(n, 0.07) * 0.32 + wave(n, 0.031) * 0.2; r.hz = beat(n, 9, 5, 5.4, 7, 7.5) * 0.26; }
  if (act !== "sleep" && act !== "cry" && act !== "laugh") FEEL[m.feel](r, n);
  if (m.talk && act !== "talk") r.mouth = 0.12 + 0.5 * Math.abs(wave(n, 2.7) * wave(n, 0.9));
  within(r, act);
  // chớp mắt không đều nhịp
  const b = n % 3.7; if (act !== "sleep" && (b < 0.13 || (b > 0.3 && b < 0.4 && Math.floor(n / 3.7) % 3 === 0))) r.lid = 1;
  return r;
}
/** Trộn hai dáng (chuyển việc mượt mà không làm mờ các nhịp nhanh). */
export function blendRig(a: Rig, b: Rig, k: number): Rig {
  if (k >= 1) return b;
  const o = {} as Record<string, unknown>;
  for (const [f, v] of Object.entries(b)) o[f] = Array.isArray(v) ? to(a[f as "l"], v as V3, k) : mix(a[f as "y"], v as number, k);
  return o as unknown as Rig;
}
