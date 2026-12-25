"use client";
import { audio } from "./sfx";

/** Tiếng động sinh hoạt trong nhà Lucy, tổng hợp bằng WebAudio (không tải file): nhai, uống, nước chảy, xèo xèo, ngáy, gảy đàn, nhạc đài… */
export type Shot = "munch" | "gulp" | "click" | "door" | "step" | "hop" | "rub" | "sweep" | "sniff" | "yawn" | "purr";
export type Loop = "sizzle" | "tap" | "snore" | "guitar" | "radio" | "drip" | "boil";
let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}
/** Một hơi tiếng ồn qua bộ lọc: nền của hầu hết tiếng động thật. */
function hiss(c: AudioContext, out: AudioNode, at: number, dur: number, f: number, q: number, vol: number, type: BiquadFilterType = "bandpass", to = f) {
  const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuffer(c); s.loop = true; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(b).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + dur + 0.02);
}
function tone(c: AudioContext, out: AudioNode, at: number, dur: number, f: number, vol: number, type: OscillatorType = "sine", to = f) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.015, dur * 0.25)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.02);
}
/** Dây đàn: âm gốc và họa âm tắt nhanh dần. */
const pluck = (c: AudioContext, out: AudioNode, at: number, f: number, vol: number) => { tone(c, out, at, 1.5, f, vol, "triangle"); tone(c, out, at, 0.7, f * 2, vol * 0.4); tone(c, out, at, 0.3, f * 3, vol * 0.22); };

const SHOTS: Record<Shot, (c: AudioContext, o: AudioNode, t: number) => void> = {
  munch: (c, o, t) => { for (let i = 0; i < 3; i++) hiss(c, o, t + i * 0.27, 0.09, 1500 + i * 180, 1.6, 0.22, "bandpass", 700); },
  gulp: (c, o, t) => { for (const d of [0, 0.42]) tone(c, o, t + d, 0.13, 240, 0.16, "sine", 520); },
  click: (c, o, t) => { hiss(c, o, t, 0.03, 3200, 2, 0.3); tone(c, o, t, 0.05, 900, 0.05, "square"); },
  door: (c, o, t) => { hiss(c, o, t, 0.34, 420, 5, 0.12, "bandpass", 900); tone(c, o, t + 0.3, 0.1, 110, 0.18, "triangle", 70); },
  step: (c, o, t) => hiss(c, o, t, 0.05, 260, 1, 0.1, "lowpass"),
  hop: (c, o, t) => { hiss(c, o, t, 0.16, 380, 0.8, 0.12, "lowpass"); tone(c, o, t, 0.12, 130, 0.12, "sine", 80); },
  rub: (c, o, t) => hiss(c, o, t, 0.13, 4200, 1.4, 0.05),
  sweep: (c, o, t) => hiss(c, o, t, 0.5, 2600, 0.8, 0.07, "bandpass", 1500),
  sniff: (c, o, t) => { for (const d of [0, 0.22]) hiss(c, o, t + d, 0.15, 1900, 2.2, 0.06, "bandpass", 2900); },
  yawn: (c, o, t) => hiss(c, o, t, 1.3, 500, 2.4, 0.07, "bandpass", 320),
  purr: (c, o, t) => { for (let i = 0; i < 4; i++) tone(c, o, t + i * 0.1, 0.09, 430 + (i % 2) * 90, 0.05, "sine", 520); },
};
/** Bản nhạc của riêng trò chơi: hợp âm vòng và giai điệu ngũ cung sinh theo nhịp, không lấy từ bài hát nào. */
const CHORDS = [[196, 246.9, 293.7, 392], [164.8, 246.9, 329.6, 392], [130.8, 196, 261.6, 329.6], [146.8, 220, 293.7, 370]], TUNE = [392, 440, 493.9, 587.3, 659.3, 784];
const LOOPS: Record<Loop, { every: number; play: (c: AudioContext, o: AudioNode, t: number, i: number) => void }> = {
  sizzle: { every: 0.25, play: (c, o, t) => { hiss(c, o, t, 0.34, 5200 + Math.random() * 1600, 0.7, 0.045 + Math.random() * 0.03, "highpass"); if (Math.random() < 0.35) hiss(c, o, t + Math.random() * 0.2, 0.025, 2600, 3, 0.12); } },
  boil: { every: 0.16, play: (c, o, t) => tone(c, o, t, 0.07, 260 + Math.random() * 260, 0.035, "sine", 620) },
  tap: { every: 0.4, play: (c, o, t) => hiss(c, o, t, 0.62, 2300, 0.5, 0.06, "bandpass", 2700) },
  drip: { every: 0.9, play: (c, o, t) => { tone(c, o, t + Math.random() * 0.4, 0.1, 700, 0.05, "sine", 1350); hiss(c, o, t, 0.5, 900, 0.7, 0.03); } },
  snore: { every: 3.4, play: (c, o, t) => { hiss(c, o, t, 1.3, 180, 3, 0.13, "bandpass", 300); hiss(c, o, t + 1.7, 1.1, 900, 1.5, 0.028, "bandpass", 500); } },
  guitar: { every: 1.06, play: (c, o, t, i) => { const h = CHORDS[Math.floor(i / 2) % 4]!; h.forEach((f, k) => pluck(c, o, t + k * 0.028, f, 0.06)); pluck(c, o, t + 0.53, h[(i * 3) % 4]! * 2, 0.045); } },
  radio: { every: 0.3, play: (c, o, t, i) => { const h = CHORDS[Math.floor(i / 8) % 4]!; if (i % 4 === 0) tone(c, o, t, 0.5, h[0]! / 2, 0.1, "triangle"); if (i % 2) hiss(c, o, t, 0.04, 7000, 1, 0.02, "highpass"); if ((i * 7) % 8 < 5) tone(c, o, t, 0.26, TUNE[(i * 5 + Math.floor(i / 8) * 2) % 6]!, 0.04, "square"); } },
};
export function shot(name: Shot, on: boolean, vol = 1): void {
  const c = on ? audio() : null; if (!c) return;
  const g = c.createGain(); g.gain.value = vol; g.connect(c.destination); SHOTS[name](c, g, c.currentTime + 0.01);
  setTimeout(() => g.disconnect(), 3_000);
}
/** Tiếng kéo dài tới khi gọi hàm trả về. */
export function loop(name: Loop, vol = 1): () => void {
  const c = audio(); if (!c) return () => {};
  const L = LOOPS[name], g = c.createGain(); g.gain.value = vol; g.connect(c.destination);
  let i = 0, next = c.currentTime + 0.05;
  const tick = () => { if (document.hidden) { next = c.currentTime + 0.05; return; } while (next < c.currentTime + 0.35) { L.play(c, g, next, i++); next += L.every; } };
  tick(); const id = setInterval(tick, 120);
  return () => { clearInterval(id); g.gain.setTargetAtTime(0, c.currentTime, 0.08); setTimeout(() => g.disconnect(), 1_800); };
}
