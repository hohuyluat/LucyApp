"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Question } from "@lucy/game-engine";
import { t } from "@/i18n";
import { GameButton } from "@/components/ui/GameButton";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { trackClient } from "@/lib/events";
import { playSfx } from "@/lib/sfx";
import { setStageState } from "@/lib/stage3d";
import { AudioPickGame, BlocksGame, ClozeGame, ListenGame, MatchGame, MeaningGame, ReplyGame, ReverseGame, SpellGame } from "./games";
import type { AnswerIn } from "./types";
import { ReportButton } from "../ReportButton";

const labelOf = (type: Question["type"]) => t(`game.type.${type}`);
const MCQ = new Set<Question["type"]>(["MEANING", "REVERSE", "LISTEN", "CLOZE", "REPLY"]);

/**
 * Khung chơi kiểu Duolingo: thanh tiến độ + nút thoát ở trên, câu hỏi ở giữa, thanh phản hồi xanh/đỏ ở dưới
 * (đáp án đúng + giải thích + nút Tiếp). Phím 1–4 chọn đáp án; nút Tiếp tự nhận focus nên Enter đi tiếp.
 * Điểm/combo do engine+server tính — UI chỉ hiển thị chuỗi đúng liên tiếp.
 */
export function GameShell({ questions, start = 0, initial = [], unlimited, showText = false, sfx = true, practice = false, finishLabel, captions, onProgress, onFinish, onExit }: {
  questions: Question[]; start?: number; initial?: AnswerIn[]; unlimited: boolean; showText?: boolean; sfx?: boolean; practice?: boolean; /** chữ trên nút của câu cuối */ finishLabel?: string; captions?: Record<string, string>;
  onProgress?: (i: number, a: AnswerIn[]) => void; onFinish: (a: AnswerIn[]) => void; onExit?: () => void;
}) {
  const [i, setI] = useState(Math.min(start, questions.length - 1));
  const [answers, setAnswers] = useState<AnswerIn[]>(initial);
  const [picked, setPicked] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // đồng hồ đơn điệu: Date.now() có thể nhảy lùi (NTP, sleep máy) → ms âm → server từ chối cả chặng
  const t0 = useRef(performance.now());
  const nextRef = useRef<HTMLButtonElement>(null);
  const q = questions[i]!;
  useEffect(() => { t0.current = performance.now(); setPicked(null); }, [i]);
  useEffect(() => { if (picked !== null) nextRef.current?.focus(); }, [picked]);

  // báo cho cảnh 3D: đang ở cổng nào, trả lời đúng hay sai
  useEffect(() => { setStageState({ q: i, total: questions.length, result: picked === null ? null : picked === q.answer ? "ok" : "bad" }); }, [i, picked, q.answer, questions.length]);

  const answer = useCallback((value: string) => {
    if (picked !== null) return;
    const ms = Math.min(600000, Math.max(0, Math.round(performance.now() - t0.current)));
    const ok = value === q.answer;
    setPicked(value);
    setCombo((c) => (ok ? c + 1 : 0));
    setAnswers((a) => [...a, { qid: q.qid, value, ms }]);
    playSfx(ok ? (combo + 1 >= 3 ? "combo" : "right") : "wrong", sfx);
    if (!ok) navigator.vibrate?.(70);
    trackClient(practice ? "minigame_answered" : "quiz_answered", { word_id: q.word_id, type: q.type, correct: ok, ms });
  }, [picked, q, combo, practice, sfx]);
  const timeout = useCallback(() => answer("⏱"), [answer]);

  // phím 1–4 chọn đáp án (chỉ loại trắc nghiệm, khi không đang gõ/đang hiện hộp thoại)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked !== null || leaving || e.ctrlKey || e.metaKey || e.altKey || !MCQ.has(q.type)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) answer(q.options[n - 1]!);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picked, leaving, q, answer]);

  function next() {
    if (i + 1 >= questions.length) { onFinish(answers); return; }
    onProgress?.(i + 1, answers);
    setI(i + 1);
  }
  const correct = picked !== null && picked === q.answer;
  const props = { q, picked, locked: picked !== null, onAnswer: answer, showText, captions };
  const pct = Math.round(((i + (picked !== null ? 1 : 0)) / questions.length) * 100);
  return (
    <section className={`quiz pop ${picked === null ? "" : correct ? "is-ok" : "is-bad"}`}>
      <div className="quiz-top">
        {onExit && <button className="quiz-x" onClick={() => setLeaving(true)} aria-label={t("game.close")}><Icon name="x" size={22} /></button>}
        <div className="bar ok flex-1" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={i} aria-label={t("game.bar")}><i style={{ width: `${pct}%` }} /></div>
        {combo >= 2 && <span className="pill combo-pill" aria-label={t("game.combo", { n: combo })}><Art emoji="🔥" size={20} />×{combo}</span>}
      </div>
      <div className="quiz-meta">
        <span>{t("game.progress", { n: i + 1, total: questions.length })}{q.is_review ? ` · ${t("game.review")}` : ""}{practice ? ` · ${t("game.practice")}` : ""}</span>
        <span className="type-chip">{labelOf(q.type)}</span>
      </div>

      {/* key theo qid: mỗi câu có state riêng (tránh mang khối đã chọn/đồng hồ sang câu cùng loại kế tiếp) */}
      <div className="quiz-body slide-in" key={q.qid}>
        {q.type === "MEANING" && <MeaningGame {...props} />}
        {q.type === "REVERSE" && <ReverseGame {...props} />}
        {q.type === "LISTEN" && <ListenGame {...props} />}
        {q.type === "SPELL" && <SpellGame {...props} />}
        {q.type === "CLOZE" && <ClozeGame {...props} />}
        {q.type === "MATCH" && <MatchGame {...props} />}
        {q.type === "REPLY" && <ReplyGame {...props} unlimited={unlimited} onTimeout={timeout} />}
        {q.type === "AUDIO_PICK" && <AudioPickGame {...props} />}
        {q.type === "BLOCKS" && <BlocksGame {...props} />}
      </div>

      {picked === null && MCQ.has(q.type) && <p className="hidden md:block text-center text-xs muted">{t("game.hotkey_hint")}</p>}
      {picked !== null && (
        <div className={`feedback ${correct ? "ok" : "bad"}`} role="status" aria-live="assertive">
          <div className="feedback-icon" aria-hidden><Icon name={correct ? "check" : picked === "⏱" ? "clock" : "x"} size={26} stroke={4} /></div>
          <div className="min-w-0 flex-1">
            <p className="feedback-title">{correct ? t("game.correct") : picked === "⏱" ? t("game.timeout") : t("game.wrong")}</p>
            {!correct && q.type !== "MATCH" && <p className="text-sm" lang="en"><b>{t("game.correct_answer")}</b> {q.answer}</p>}
            <p className="text-sm opacity-90">{q.explanation}</p>
            {correct && combo >= 3 && <p className="text-sm font-bold">{t("game.combo_x", { n: combo })}</p>}
          </div>
          <div className="flex gap-2 items-center shrink-0">
            {!practice && <ReportButton wordId={q.word_id} />}
            <GameButton ref={nextRef} variant={correct ? "good" : "bad"} onClick={next}>{i + 1 >= questions.length ? finishLabel ?? t("game.finish") : t("game.next")}</GameButton>
          </div>
        </div>
      )}
      {leaving && (
        <Modal title={t("game.close")} onClose={() => setLeaving(false)}>
          <p className="font-bold mb-3">{t("game.exit_confirm")}</p>
          <div className="flex gap-2"><GameButton block onClick={() => setLeaving(false)}>{t("game.exit_stay")}</GameButton><GameButton block variant="alt" onClick={() => onExit?.()}>{t("game.exit_leave")}</GameButton></div>
        </Modal>
      )}
    </section>
  );
}
