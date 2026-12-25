"use client";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { letterOf, linesOf } from "@/lib/exam-audio";
import type { ExamResultView, ExamReviewView } from "@/lib/exam-types";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Confetti } from "@/components/ui/Modal";
import { Rewards } from "@/components/lesson/Lesson";
import { DataTable, Marked, Photo, Player, Script } from "./bits";

export function Result({ r, onAgain, onHub }: { r: ExamResultView; onAgain: () => void; onHub: () => void }) {
  const wrong = r.total - r.correct;
  const [onlyWrong, setOnlyWrong] = useState(wrong > 0);
  const firstNo = useMemo(() => { let n = 1; return r.review.map((s) => { const x = n; n += s.questions.length; return x; }); }, [r]);
  const shown = r.review.map((s, i) => ({ s, no: firstNo[i]! })).filter(({ s }) => !onlyWrong || s.questions.some((q) => q.pick !== q.answer));
  return (
    <>
      <section className="card flex flex-col gap-4 text-center pop">
        {r.percent >= 80 && <Confetti />}
        <h2 className="text-xl font-extrabold">{t("exam.done_title", { s: t(`exam.sec.${r.section}`) })}</h2>
        <p className="exam-score"><b>{r.percent}</b><span className="muted">/100</span></p>
        <p className="font-bold">{t("exam.done_correct", { c: r.correct, total: r.total })}{r.answered < r.total ? ` · ${t("exam.done_blank", { n: r.total - r.answered })}` : ""}</p>
        {r.scaled !== null && <p>{t("exam.scaled", { n: r.scaled })}<span className="block text-xs muted">{t("exam.scaled_hint")}</span></p>}
        {Object.keys(r.parts).length > 1 && (
          <ul className="flex flex-wrap gap-2 justify-center list-none p-0">{Object.entries(r.parts).map(([p, x]) => <li key={p} className="pill text-sm">Part {p}: {x.correct}/{x.total}</li>)}</ul>
        )}
        {r.no_reward ? <p className="text-sm muted">{t(`exam.no_reward.${r.no_reward}`)}</p> : <Rewards a={r} />}
        {r.streak && <p className="flex items-center justify-center gap-1"><Art emoji="🔥" size={22} />{t("review.streak", { n: r.streak.current })}</p>}
        <div className="flex flex-wrap gap-3 justify-center"><GameButton variant="warn" onClick={onAgain}>{t("exam.again")}</GameButton><GameButton variant="alt" onClick={onHub}>{t("exam.to_hub")}</GameButton></div>
      </section>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="page-title !text-xl">{t("exam.explain_title")}</h2>
        {wrong > 0 && <label className="pill min-h-[44px] cursor-pointer"><input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />{t("exam.only_wrong", { n: wrong })}</label>}
      </div>
      {shown.map(({ s, no }) => <ReviewSet key={s.id} s={s} no={no} />)}
    </>
  );
}

function ReviewSet({ s, no }: { s: ExamReviewView; no: number }) {
  const marks = s.questions.flatMap((q) => (q.evidence ? [q.evidence] : [])), lines = useMemo(() => linesOf(s), [s]);
  // Part 6: điền sẵn đáp án vào chỗ trống để câu dẫn chứng khớp với bài
  const passage = s.part === 6 && s.passage ? s.questions.reduce((text, q, i) => text.replace(`[${i + 1}]`, q.options[q.answer]!), s.passage) : s.passage;
  return (
    <article className="card flex flex-col gap-4" aria-label={t("exam.review_of", { p: s.part, n: no })}>
      {(s.photo || s.script || passage || s.table) && (
        <div className="flex flex-col gap-3 items-start">
          {s.photo && <figure><Photo src={s.photo} alt={t("exam.photo_alt")} /><figcaption className="exam-src mt-1">{s.photo_credit}</figcaption></figure>}
          {s.part <= 4 && <Player lines={lines} size="sm" />}
          {s.script && <Script lines={s.script} mark={marks} />}
          {passage && <p lang="en" className="exam-passage"><Marked text={passage} mark={marks} /></p>}
          {s.table && <DataTable d={s.table} mark={marks} />}
          {s.vi && <details className="w-full"><summary className="cursor-pointer font-bold min-h-[44px] flex items-center">{t("exam.show_vi")}</summary><p>{s.vi}</p></details>}
        </div>
      )}
      {s.questions.map((q, i) => (
        <section key={q.qid} className="flex flex-col gap-2" aria-label={t("exam.q_no", { n: no + i })}>
          <p className="font-extrabold">{no + i}. {q.q ? <span lang="en">{q.q}</span> : s.part === 6 ? t("exam.blank_no", { n: i + 1 }) : t("exam.pick_heard")}{q.q_vi && <span className="block font-normal text-sm muted">{q.q_vi}</span>}</p>
          <ul className="flex flex-col gap-2 list-none p-0">
            {q.options.map((o, k) => {
              const right = k === q.answer, mine = k === q.pick;
              return (
                <li key={k} className={`exam-ans ${right ? "ok" : mine ? "no" : ""}`}>
                  <b>{letterOf(k)}</b>
                  <span className="flex-1 min-w-0"><span lang="en">{o}</span>{q.options_vi?.[k] && q.options_vi[k] !== o && <span className="block text-sm muted">{q.options_vi[k]}</span>}{!right && q.why[k] && <span className="block text-sm muted">{q.why[k]}</span>}</span>
                  {(right || mine) && <span className="text-sm font-extrabold whitespace-nowrap">{right ? (mine ? t("exam.mine_right") : t("exam.right")) : t("exam.mine_wrong")}</span>}
                </li>
              );
            })}
          </ul>
          {q.pick === null && <p className="text-sm" style={{ color: "var(--warn)" }}>{t("exam.left_blank")}</p>}
          <p className="exam-why text-sm"><b>{t("exam.why")} </b>{q.note}</p>
        </section>
      ))}
      <p className="exam-src">{t("exam.source")} {s.source.attribution} · {s.source.license}</p>
    </article>
  );
}
