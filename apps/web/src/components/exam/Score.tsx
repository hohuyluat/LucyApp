"use client";
import { t } from "@/i18n";
import { CRITERIA, scale200, scoreOf, type Scored } from "@/lib/exam-score";
import type { TaskView } from "@/lib/exam-types";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Photo } from "./bits";

/** Bảng tiêu chí của một câu: tiêu chí máy tự kiểm chỉ hiện kết quả, tiêu chí còn lại người học tự tích sau khi đối chiếu bài mẫu. */
export function Rubric({ x, onChange, auto = true, disabled = false }: { x: Scored; onChange: (passed: Record<string, boolean>) => void; /** false: máy không kiểm được (không có micro) → tự tích hết */ auto?: boolean; disabled?: boolean }) {
  return (
    <fieldset className="flex flex-col gap-2 min-w-0">
      <legend className="font-extrabold mb-2">{t("exam.rubric", { a: scoreOf(x), b: CRITERIA[x.kind].length })}</legend>
      {CRITERIA[x.kind].map((c) => c.auto && auto ? (
        <p key={c.id} className={`exam-ans ${x.passed[c.id] ? "ok" : "no"}`}><Art emoji={x.passed[c.id] ? "✅" : "❌"} size={22} /><span className="flex-1">{t(`exam.c.${c.id}`)}<span className="sr-only">: {x.passed[c.id] ? t("exam.c_yes") : t("exam.c_no")}</span></span></p>
      ) : (
        <label key={c.id} className="exam-opt"><input type="checkbox" checked={!!x.passed[c.id]} disabled={disabled} onChange={(e) => onChange({ ...x.passed, [c.id]: e.target.checked })} /><span>{t(`exam.c.${c.id}`)}</span></label>
      ))}
    </fieldset>
  );
}

/** Đề bài của một câu Nói/Viết. */
export function TaskPrompt({ task, ask }: { task: TaskView; ask?: string }) {
  return (
    <>
      {task.photo && <figure><Photo src={task.photo.file} alt={t("exam.photo_alt")} /><figcaption className="exam-src mt-1">{task.photo.source.attribution} · {task.photo.source.license}</figcaption></figure>}
      {task.words && <p className="text-lg">{t("exam.must_use")} <b lang="en">{task.words.join(" / ")}</b></p>}
      {task.facts && <table className="exam-facts" lang="en"><tbody>{task.facts.map((f) => <tr key={f.label}><th scope="row">{f.label}</th><td>{f.value}</td></tr>)}</tbody></table>}
      {task.prompt && task.kind !== "EMAIL" && <p lang="en" className={task.kind === "READ_ALOUD" ? "exam-passage" : "text-lg font-bold"}>{task.prompt}</p>}
      {ask && <p lang="en" className="text-lg font-bold">{ask}</p>}
    </>
  );
}
export function Samples({ task, answer }: { task: TaskView; answer?: string }) {
  const list = answer ? [answer] : task.samples;
  return (
    <>
      {task.prompt_vi && <p className="text-sm"><b>{t("exam.meaning")} </b>{task.prompt_vi}</p>}
      {list.length > 0 && <div><h3 className="font-extrabold">{task.kind === "OPINION" || task.kind === "ESSAY" ? t("exam.samples_ideas") : t("exam.samples")}</h3><ul lang="en" className="list-disc pl-5">{list.map((s) => <li key={s}>{s}</li>)}</ul></div>}
      <p className="exam-src">{t("exam.source")} {task.source.attribution} · {task.source.license}</p>
    </>
  );
}

/** Tổng kết: chỉ hiện trên máy, không gửi và không lưu. */
export function Total({ title, items, onAgain, onHub }: { title: string; items: readonly Scored[]; onAgain: () => void; onHub: () => void }) {
  return (
    <section className="card flex flex-col gap-4 text-center pop">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <p className="exam-score"><b>{scale200(items)}</b><span className="muted">/200</span></p>
      <p className="text-sm muted">{t("exam.total_hint")}</p>
      <ul className="flex flex-wrap gap-2 justify-center list-none p-0">{items.map((x, i) => <li key={i} className="pill text-sm">{t(`exam.kind.${x.kind}`)}: {scoreOf(x)}/{CRITERIA[x.kind].length}</li>)}</ul>
      <p className="text-sm font-bold">{t("exam.not_saved")}</p>
      <div className="flex flex-wrap gap-3 justify-center"><GameButton variant="warn" onClick={onAgain}>{t("exam.again")}</GameButton><GameButton variant="alt" onClick={onHub}>{t("exam.to_hub")}</GameButton></div>
    </section>
  );
}
