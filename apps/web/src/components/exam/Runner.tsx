"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { letterOf, linesOf, stopScript, waitForVoices } from "@/lib/exam-audio";
import type { ExamSetView, ExamStartView, Picks } from "@/lib/exam-types";
import { GameButton } from "@/components/ui/GameButton";
import { Modal } from "@/components/ui/Modal";
import { DataTable, Photo, Player, Script, Timer, useCountdown } from "./bits";

const PLAYS = 2;
export interface Draft { start: ExamStartView; picks: Picks; at: number; plays: Record<string, number>; left: number; saved_at: number }

/** Làm bài: mỗi màn một bộ câu, đồng hồ chạy lùi, hết giờ tự nộp. Bài đang làm được giữ trong tab để lỡ tải lại trang không mất. */
export function Runner({ draft, onSave, onSubmit, onQuit }: { draft: Draft; onSave: (d: Draft) => void; onSubmit: (picks: Picks) => void; onQuit: () => void }) {
  const { start } = draft, sets = start.sets;
  const [at, setAt] = useState(draft.at), [picks, setPicks] = useState(draft.picks), [plays, setPlays] = useState(draft.plays);
  const [ask, setAsk] = useState<"submit" | "quit" | null>(null), [voice, setVoice] = useState<boolean | null>(null);
  const sent = useRef(false), top = useRef<HTMLHeadingElement>(null);
  const submit = useCallback(() => { if (sent.current) return; sent.current = true; stopScript(); onSubmit(latest.current.picks); }, [onSubmit]);
  const left = useCountdown(draft.left, submit);
  const latest = useRef({ picks, at, plays, left });
  latest.current = { picks, at, plays, left };
  const save = useCallback(() => { const l = latest.current; onSave({ start, picks: l.picks, at: l.at, plays: l.plays, left: l.left, saved_at: Date.now() }); }, [onSave, start]);
  useEffect(() => { save(); }, [picks, at, plays, save]);
  useEffect(() => { const id = setInterval(save, 5000); return () => clearInterval(id); }, [save]);
  useEffect(() => { let on = true; void waitForVoices().then((v) => { if (on) setVoice(v); }); return () => { on = false; }; }, []);

  const set = sets[at]!, listening = set.part <= 4;
  const firstNo = useMemo(() => { let n = 1; return sets.map((s) => { const x = n; n += s.questions.length; return x; }); }, [sets]);
  const done = sets.reduce((n, s) => n + s.questions.filter((q) => picks[q.qid] !== undefined && picks[q.qid] !== null).length, 0);
  const go = (i: number) => { stopScript(); setAt(i); window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); };
  const blank = sets.findIndex((s) => s.questions.some((q) => picks[q.qid] === undefined || picks[q.qid] === null));

  return (
    <>
      <div className="exam-bar">
        <Timer left={left} />
        <span className="pill text-sm" role="status"><span className="sr-only">{t("exam.answered")} {done}/{start.total}</span><span aria-hidden><span className="hidden sm:inline">{t("exam.answered")} </span>{done}/{start.total}</span></span>
        <GameButton size="sm" variant="alt" className="push" aria-label={t("exam.quit")} onClick={() => setAsk("quit")}><span aria-hidden className="sm:hidden">✕</span><span aria-hidden className="hidden sm:inline">{t("exam.quit")}</span></GameButton>
        <GameButton size="sm" variant="warn" onClick={() => setAsk("submit")}>{t("exam.submit")}</GameButton>
      </div>
      <h2 ref={top} tabIndex={-1} className="font-extrabold text-lg">{t("exam.set_title", { p: set.part, n: at + 1, total: sets.length })}</h2>
      <p className="muted text-sm -mt-2">{t(`exam.how.P${set.part}`)}</p>
      {listening && voice === false && <p role="note" className="card inset text-sm" style={{ color: "var(--warn)" }}>{t("exam.no_voice")}</p>}
      <SetBody key={set.id} set={set} no={firstNo[at]!} picks={picks} voice={voice} used={plays[set.id] ?? 0}
        onPlay={() => setPlays((p) => ({ ...p, [set.id]: (p[set.id] ?? 0) + 1 }))} onPick={(qid, i) => setPicks((p) => ({ ...p, [qid]: i }))} />
      <div className="flex gap-3 justify-between">
        <GameButton variant="alt" disabled={at === 0} onClick={() => go(at - 1)}>{t("exam.prev")}</GameButton>
        {at < sets.length - 1 ? <GameButton onClick={() => go(at + 1)}>{t("exam.next")}</GameButton> : <GameButton variant="warn" onClick={() => setAsk("submit")}>{t("exam.submit")}</GameButton>}
      </div>
      {ask === "submit" && (
        <Modal title={t("exam.submit_title")} onClose={() => setAsk(null)}>
          <h2 className="text-xl font-extrabold mb-2">{t("exam.submit_title")}</h2>
          <p className="mb-4">{done < start.total ? t("exam.submit_blank", { n: start.total - done }) : t("exam.submit_all")}</p>
          <div className="flex flex-col gap-2">
            <GameButton variant="warn" onClick={submit}>{t("exam.submit_now")}</GameButton>
            {blank >= 0 && <GameButton variant="alt" onClick={() => { setAsk(null); go(blank); }}>{t("exam.goto_blank")}</GameButton>}
          </div>
        </Modal>
      )}
      {ask === "quit" && (
        <Modal title={t("exam.quit_title")} onClose={() => setAsk(null)}>
          <h2 className="text-xl font-extrabold mb-2">{t("exam.quit_title")}</h2>
          <p className="mb-4">{t("exam.quit_body")}</p>
          <GameButton variant="bad" block onClick={() => { stopScript(); onQuit(); }}>{t("exam.quit_yes")}</GameButton>
        </Modal>
      )}
    </>
  );
}

function SetBody({ set, no, picks, voice, used, onPlay, onPick }: { set: ExamSetView; no: number; picks: Picks; voice: boolean | null; used: number; onPlay: () => void; onPick: (qid: string, i: number) => void }) {
  const lines = useMemo(() => linesOf(set), [set]), listening = set.part <= 4;
  // Part 1–2: lựa chọn chỉ được đọc lên, trên màn hình chỉ có chữ cái (trừ khi máy không có giọng đọc)
  const hidden = set.part <= 2 && voice !== false;
  return (
    <div className={set.passage || set.photo || set.table ? "exam-two" : "flex flex-col gap-4"}>
      {(listening || set.photo || set.passage || set.table) && (
        <section className="card flex flex-col gap-3 items-start" aria-label={t("exam.material")}>
          {set.photo && <Photo src={set.photo} alt={t("exam.photo_alt")} />}
          {listening && voice && <Player lines={lines} plays={PLAYS} used={used} auto onPlay={onPlay} />}
          {listening && voice === false && set.script && <Script lines={set.script} />}
          {set.passage && <p lang="en" className="exam-passage">{set.passage}</p>}
          {set.table && <DataTable d={set.table} />}
        </section>
      )}
      <div className="flex flex-col gap-4 min-w-0">
        {set.questions.map((q, i) => (
          <fieldset key={q.qid} className="card exam-q">
            <legend className="sr-only">{t("exam.q_no", { n: no + i })}{q.q ? `: ${q.q}` : ""}</legend>
            <p className="font-extrabold mb-3" aria-hidden>{no + i}. {q.q ? <span lang="en">{q.q}</span> : set.part === 6 ? t("exam.blank_no", { n: i + 1 }) : t("exam.pick_heard")}</p>
            <div className="flex flex-col gap-2">
              {q.options.map((o, k) => (
                <label key={k} className="exam-opt">
                  <input type="radio" name={q.qid} checked={picks[q.qid] === k} onChange={() => onPick(q.qid, k)} aria-label={hidden ? letterOf(k) : `${letterOf(k)}. ${o}`} />
                  <b aria-hidden>{letterOf(k)}</b>{!hidden && <span lang="en" aria-hidden>{o}</span>}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  );
}
