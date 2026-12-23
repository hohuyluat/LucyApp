/** US-3.x: audio manager. Chỉ phát sau thao tác người dùng (NFR-15); tốc độ 0.75×/1×/1.25×; file → dự phòng TTS trình duyệt. */
export type Rate = 0.75 | 1 | 1.25;
export const RATES: Rate[] = [0.75, 1, 1.25];
let unlocked = false;
let rate: Rate = 1;
let current: HTMLAudioElement | null = null;

export function unlockAudio(): void { unlocked = true; }
export const isUnlocked = () => unlocked;
export const getRate = () => rate;
export function setRate(r: Rate): void { rate = r; }
export function nextRate(): Rate { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!; return rate; }

export function speakText(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.9 * rate;
  window.speechSynthesis.speak(u);
  return true;
}

/** Phát audio của từ: ưu tiên file; lỗi/không có file → TTS trình duyệt. Trả false nếu không phát được gì. */
export function playWord(w: { word: string; audio?: { url: string | null; tts: string } | null }, sfxOn = true): boolean {
  unlockAudio();
  if (!sfxOn) return false;
  if (typeof window === "undefined") return false;
  current?.pause();
  if (w.audio?.tts === "FILE" && w.audio.url) {
    const a = new Audio(w.audio.url);
    a.playbackRate = rate;
    current = a;
    a.play().catch(() => speakText(w.word));
    return true;
  }
  return speakText(w.word);
}
