"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { checkWriting, EMAIL_WORDS, ESSAY_WORDS, wordsOf, type Scored } from "@/lib/exam-score";
import type { TaskView } from "@/lib/exam-types";
import { GameButton } from "@/components/ui/GameButton";
import { Rubric, Samples, TaskPrompt, Total } from "./Score";
import { Timer, useCountdown } from "./bits";

/** Phần Viết: một đồng hồ cho cả lượt; nộp xong máy kiểm phần đếm được, phần còn lại tự đối chiếu với bài mẫu. */
export function Writing({ tasks, minutes, onAgain, onHub }: { tasks: readonly TaskView[]; minutes: number; onAgain: () => void; onHub: () => void }) {
  const [text, setText] = useState<Record<string, string>>({}), [graded, setGraded] = useState(false), [self, setSelf] = useState<Record<string, Record<string, boolean>>>({});
  const grade = useCallback(() => { setGraded(true); window.scrollTo({ top: 0 }); }, []);
  const left = useCountdown(minutes * 60, grade, !graded);
  // bài viết chỉ nằm trên trang này: nhắc trước khi đóng tab
  useEffect(() => {
    if (graded) return;
    const warn = (e: BeforeUnloadEvent) => { if (Object.values(text).some((x) => x.trim())) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [text, graded]);
  const scored = tasks.map((task): Scored => ({ kind: task.kind, passed: { ...self[task.id], ...checkWriting(task, text[task.id] ?? "") } }));
  return (
    <>
      {graded ? <Total title={t("exam.done_title", { s: t("exam.sec.WRITING") })} items={scored} onAgain={onAgain} onHub={onHub} />
        : <div className="exam-bar"><Timer left={left} /><GameButton size="sm" variant="warn" className="push" onClick={grade}>{t("exam.grade_now")}</GameButton></div>}
      {tasks.map((task, i) => {
        const value = text[task.id] ?? "", n = wordsOf(value).length;
        return (
          <section key={task.id} className="card flex flex-col gap-4" aria-labelledby={`w-${i}`}>
            <h2 id={`w-${i}`} className="font-extrabold text-lg">{t("exam.task_title", { n: i + 1, total: tasks.length, k: t(`exam.kind.${task.kind}`) })}</h2>
            <p className="muted text-sm">{t(`exam.do.${task.kind}`, { n: task.kind === "ESSAY" ? ESSAY_WORDS : EMAIL_WORDS, to: task.prompt })}</p>
            <TaskPrompt task={task} />
            <div>
              <textarea className="input" lang="en" spellCheck={false} aria-label={t("exam.your_text", { n: i + 1 })} rows={task.kind === "PHOTO_SENTENCE" ? 2 : task.kind === "EMAIL" ? 8 : 14} readOnly={graded} value={value} onChange={(e) => setText((x) => ({ ...x, [task.id]: e.target.value }))} />
              <p className="text-sm muted text-right">{t("exam.word_count", { n })}</p>
            </div>
            {graded && <><Samples task={task} /><Rubric x={scored[i]!} disabled={n === 0} onChange={(p) => setSelf((x) => ({ ...x, [task.id]: p }))} /></>}
          </section>
        );
      })}
      {!graded && <GameButton size="lg" variant="warn" onClick={grade}>{t("exam.grade_now")}</GameButton>}
    </>
  );
}
