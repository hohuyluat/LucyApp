import type { ExamLine, ExamSetView } from "./exam-types";
import { getRate } from "./audio";

/** Đọc hội thoại bằng giọng có sẵn của trình duyệt: hai giọng khác nhau cho nữ (W) và nam (M). */
const FEMALE = /female|woman|samantha|zira|aria|jenny|susan|karen|victoria|allison|ava|libby|sonia|hazel|google us english$/i;
const MALE = /\bmale|\bman\b|david|guy|mark|alex|daniel|george|ryan|james|fred|google uk english male/i;

export function englishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
}
/** Trình duyệt nạp danh sách giọng trễ một nhịp: chờ tối đa `ms` rồi trả lời có giọng tiếng Anh hay không. */
export function waitForVoices(ms = 1500): Promise<boolean> {
  if (englishVoices().length) return Promise.resolve(true);
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve(false);
  return new Promise((done) => {
    const synth = window.speechSynthesis, end = () => { clearTimeout(timer); synth.removeEventListener?.("voiceschanged", check); done(englishVoices().length > 0); };
    const check = () => { if (englishVoices().length) end(); };
    const timer = setTimeout(end, ms);
    synth.addEventListener?.("voiceschanged", check);
  });
}
export function pickVoices(all: readonly SpeechSynthesisVoice[]): { W: SpeechSynthesisVoice | null; M: SpeechSynthesisVoice | null } {
  const us = [...all].sort((a, b) => Number(/US/i.test(b.lang)) - Number(/US/i.test(a.lang)));
  const W = us.find((v) => FEMALE.test(v.name)) ?? us.find((v) => !MALE.test(v.name)) ?? us[0] ?? null;
  const M = us.find((v) => v !== W && MALE.test(v.name) && !/female/i.test(v.name)) ?? us.find((v) => v !== W) ?? W;
  return { W, M };
}

let turn = 0;
export function stopScript(): void { turn++; if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }
/** Đọc lần lượt từng câu; gọi lần mới hoặc stopScript() thì lần cũ dừng và không gọi onDone nữa. */
export function playScript(lines: readonly ExamLine[], onDone?: () => void): void {
  stopScript();
  if (typeof window === "undefined" || !("speechSynthesis" in window)) { onDone?.(); return; }
  const mine = turn, { W, M } = pickVoices(englishVoices());
  const say = (i: number) => {
    if (mine !== turn) return;
    const line = lines[i];
    if (!line) { onDone?.(); return; }
    const u = new SpeechSynthesisUtterance(line.t), v = line.s === "W" ? W : M;
    u.lang = v?.lang ?? "en-US"; if (v) u.voice = v;
    // máy chỉ có một giọng: đổi cao độ để vẫn phân biệt được hai người
    u.pitch = W === M ? (line.s === "W" ? 1.15 : 0.8) : 1;
    u.rate = 0.95 * getRate();
    let moved = false;
    const next = () => { if (moved) return; moved = true; setTimeout(() => say(i + 1), 250); };
    u.onend = next; u.onerror = next;
    window.speechSynthesis.speak(u);
  };
  // Chrome bỏ mất câu đầu nếu đọc ngay sau cancel()
  setTimeout(() => say(0), 80);
}

const LETTER = ["A", "B", "C", "D"] as const;
export const letterOf = (i: number) => LETTER[i] ?? "?";
/** Những gì được đọc lên của một bộ câu Part 1–4. Part 1–2 đọc cả các lựa chọn vì trên đề không in ra. */
export function linesOf(set: Pick<ExamSetView, "id" | "part" | "script" | "questions">): ExamLine[] {
  const options = set.questions[0]!.options, say = (s: "W" | "M") => options.map((o, i) => ({ s, t: `${letterOf(i)}. ${o}` }));
  if (set.part === 1) return say([...set.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 2 ? "W" : "M");
  if (set.part === 2) return [...(set.script ?? []), ...say(set.script?.[0]?.s === "W" ? "M" : "W")];
  return [...(set.script ?? [])];
}
