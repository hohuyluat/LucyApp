"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { playScript, stopScript } from "@/lib/exam-audio";
import type { ExamTable } from "@lucy/schemas";
import type { ExamLine } from "@/lib/exam-types";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";

export const clock = (sec: number) => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, "0")}`;

/** Đếm ngược theo đồng hồ máy (không cộng dồn setInterval nên không trôi khi tab bị ngủ). Hết giờ gọi onEnd đúng một lần. */
export function useCountdown(seconds: number, onEnd: () => void, running = true): number {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    setLeft(seconds);
    if (!running) return;
    const from = performance.now();
    let done = false;
    const tick = () => { const l = seconds - (performance.now() - from) / 1000; setLeft(Math.max(0, l)); if (l <= 0 && !done) { done = true; end.current(); } };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [seconds, running]);
  return left;
}

export function Timer({ left, warnAt = 60, label }: { left: number; warnAt?: number; label?: string }) {
  const low = left <= warnAt;
  return (
    <span className={`pill exam-clock ${low ? "low" : ""}`} role="timer" aria-label={label ?? t("exam.time_left")}>
      <Art emoji="⏳" size={20} /><b className="tabular-nums">{clock(left)}</b>
    </span>
  );
}

/** Nút nghe: `plays` = số lần được nghe (0 = không giới hạn). Tự phát lần đầu nếu `auto`. */
export function Player({ lines, plays = 0, auto = false, onPlay, used = 0, size = "md" }: { lines: readonly ExamLine[]; plays?: number; auto?: boolean; used?: number; onPlay?: () => void; size?: "sm" | "md" }) {
  const [on, setOn] = useState(false);
  const cb = useRef(onPlay);
  cb.current = onPlay;
  const start = useCallback(() => { setOn(true); cb.current?.(); playScript(lines, () => setOn(false)); }, [lines]);
  const first = useRef(auto && used === 0);
  useEffect(() => { if (first.current) { first.current = false; start(); } }, [start]);
  useEffect(() => () => stopScript(), []);
  const left = plays - used;
  return (
    <GameButton size={size} variant="purple" disabled={!on && plays > 0 && left <= 0} onClick={() => { if (on) { stopScript(); setOn(false); } else start(); }}>
      <Art emoji="🔊" size={22} />{on ? t("exam.stop_audio") : plays ? (left > 0 ? t("exam.play_left", { n: left }) : t("exam.play_none")) : t("exam.play")}
    </GameButton>
  );
}

export function Script({ lines, mark }: { lines: readonly ExamLine[]; mark?: readonly string[] }) {
  return <div lang="en" className="flex flex-col gap-1">{lines.map((l, i) => <p key={i}><b className="muted">{l.s === "W" ? t("exam.woman") : t("exam.man")}: </b><Marked text={l.t} mark={mark?.some((m) => m.includes(l.t)) ? [l.t] : mark} /></p>)}</div>;
}
/** Tô câu chứa đáp án ngay trong bài. */
export function Marked({ text, mark = [] }: { text: string; mark?: readonly string[] }) {
  const hit = mark.find((m) => m && text.includes(m));
  if (!hit) return <>{text}</>;
  const i = text.indexOf(hit);
  return <><Marked text={text.slice(0, i)} mark={mark} /><mark className="exam-mark">{hit}</mark><Marked text={text.slice(i + hit.length)} mark={mark} /></>;
}
/** Bảng biểu của Part 7. `mark` = tên dòng có đáp án (cột đầu), tô cả dòng. */
export function DataTable({ d, mark = [] }: { d: ExamTable; mark?: readonly string[] }) {
  return (
    <div className="w-full">
      <table lang="en" className="exam-facts exam-table">
        <caption>{d.title}</caption>
        <thead><tr>{d.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{d.rows.map((r) => <tr key={r[0]} className={mark.includes(r[0]!) ? "hit" : undefined}>{r.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i} scope="row">{mark.includes(c) ? <mark className="exam-mark">{c}</mark> : c}</th>))}</tr>)}</tbody>
      </table>
      <p className="exam-src mt-1">{t("exam.table_note")}</p>
    </div>
  );
}
export function Photo({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className="exam-photo" />;
}
