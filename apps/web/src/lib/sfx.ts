/** Âm thanh game tổng hợp bằng WebAudio (không tải file). Chỉ phát sau thao tác của người dùng (NFR-15). */
export type Sfx = "right" | "wrong" | "done" | "chest" | "hit" | "miss" | "boss" | "freeze" | "win" | "combo" | "shield" | "star" | "crash" | "tick" | "go" | "crack" | "whoosh" | "coin";
let shared: AudioContext | null = null;
/** Bộ phát âm dùng chung (tiếng sinh hoạt trong nhà ở foley.ts cũng dùng). */
export function audio(): AudioContext | null {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  shared ??= new AudioContext();
  void shared.resume();
  return shared;
}

const TONES: Record<Sfx, [freq: number, at: number, dur: number, type: OscillatorType][]> = {
  right: [[660, 0, 0.09, "sine"], [990, 0.08, 0.16, "sine"]],
  wrong: [[196, 0, 0.14, "triangle"], [147, 0.12, 0.22, "triangle"]],
  done: [[523, 0, 0.1, "triangle"], [659, 0.1, 0.1, "triangle"], [784, 0.2, 0.1, "triangle"], [1047, 0.3, 0.1, "triangle"], [1319, 0.42, 0.34, "triangle"]],
  chest: [[392, 0, 0.1, "square"], [523, 0.1, 0.1, "square"], [659, 0.2, 0.1, "square"], [784, 0.3, 0.1, "square"], [1047, 0.4, 0.4, "triangle"]],
  hit: [[620, 0, 0.09, "square"], [930, 0.08, 0.12, "square"]],
  miss: [[220, 0, 0.16, "sawtooth"], [130, 0.12, 0.22, "sawtooth"]],
  boss: [[160, 0, 0.25, "sawtooth"], [120, 0.25, 0.35, "sawtooth"]],
  freeze: [[1200, 0, 0.1, "sine"], [900, 0.1, 0.1, "sine"], [1500, 0.2, 0.18, "sine"]],
  win: [[523, 0, 0.12, "triangle"], [659, 0.12, 0.12, "triangle"], [784, 0.24, 0.12, "triangle"], [1047, 0.36, 0.3, "triangle"]],
  combo: [[784, 0, 0.07, "square"], [988, 0.06, 0.07, "square"], [1319, 0.12, 0.16, "square"]],
  shield: [[440, 0, 0.12, "triangle"], [880, 0.1, 0.22, "triangle"]],
  star: [[1319, 0, 0.06, "sine"], [1760, 0.05, 0.09, "sine"]],
  crash: [[90, 0, 0.2, "sawtooth"]],
  tick: [[880, 0, 0.08, "sine"]],
  go: [[660, 0, 0.1, "square"], [990, 0.09, 0.1, "square"], [1320, 0.18, 0.26, "square"]],
  crack: [[300, 0, 0.05, "square"], [180, 0.04, 0.07, "sawtooth"], [880, 0.1, 0.08, "sine"], [1175, 0.17, 0.16, "sine"]],
  whoosh: [[500, 0, 0.05, "sine"], [900, 0.04, 0.08, "sine"], [1400, 0.09, 0.07, "sine"]],
  coin: [[1568, 0, 0.05, "square"], [2093, 0.05, 0.13, "square"]],
};

export function playSfx(name: Sfx, enabled = true): void {
  if (!enabled || typeof window === "undefined" || !window.AudioContext) return;
  const ctx = audio()!;
  for (const [freq, at, dur, type] of TONES[name]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t0 = ctx.currentTime + at;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.07, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }
}

/** Rung nhẹ khi có thao tác quan trọng (điện thoại hỗ trợ); tôn trọng "giảm hiệu ứng". */
export function haptic(ms: number | number[], enabled = true): void {
  if (enabled && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
}
