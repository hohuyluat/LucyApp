"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import type { LifeResult, QuizStart } from "@/lib/life";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { putLife } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { GameButton } from "@/components/ui/GameButton";
import { LevelUpModal } from "@/components/LevelUpModal";
import { Reward } from "./Reward";

/** Đề nhanh của phòng: điền từ, nhìn ảnh, đọc hiểu, nghĩa của từ; câu hỏi lấy từ chính bài đọc và ảnh trong phòng. */
export function Quiz({ place, onMark }: { place: string; onMark?: (ok: boolean) => void }) {
  const { me, refresh } = useSession();
  const [run, setRun] = useState<QuizStart | null>(null), [at, setAt] = useState(0), [picks, setPicks] = useState<Record<string, string>>({}), [done, setDone] = useState<LifeResult | null>(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [level, setLevel] = useState(false);
  async function call<T>(f: () => Promise<T>) { setBusy(true); setErr(""); try { return await f(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); return null; } finally { setBusy(false); } }
  const start = async () => { const s = await call(() => api<QuizStart>("/api/life/start", "POST", { kind: "QUIZ", place })); if (s) { setRun(s); setAt(0); setPicks({}); setDone(null); } };
  const finish = async (s: QuizStart) => {
    const r = await call(() => api<LifeResult>("/api/life/finish", "POST", { run_id: s.run_id, answers: Object.entries(picks).map(([qid, value]) => ({ qid, value })) }));
    if (r) { putLife(r.state); setDone(r); setLevel(r.level_after > r.level_before); void refresh(); }
  };
  if (!run || done) return (
    <section className="life-quiz" aria-label={t("life.quiz")}>
      {done ? <Reward r={done} /> : <p>{t("life.quiz_intro")}</p>}
      <GameButton block variant="warn" loading={busy} onClick={start}>{t(done ? "life.quiz_again" : "life.quiz_start")}</GameButton>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      {level && done && <LevelUpModal award={done} maxLevel={me.level.max_level} titleOf={(lv) => (lv === me.level.level ? me.level.title : "")} onClose={() => setLevel(false)} />}
    </section>
  );
  const q = run.questions[at]!, picked = picks[q.qid], [title, ...rest] = q.prompt.split("\n"), last = at === run.questions.length - 1;
  const choose = (o: string) => { if (picked !== undefined) return; const ok = o === q.answer; setPicks({ ...picks, [q.qid]: o }); playSfx(ok ? "right" : "wrong", me.settings.sfx); onMark?.(ok); if (q.kind !== "READING") speak(q.answer); };
  return (
    <section className="life-quiz" aria-label={t("life.quiz")}>
      <p className="font-bold" style={{ color: "var(--warn)" }}>{t("game.progress", { n: at + 1, total: run.questions.length })} · {t(`life.kind.${q.kind}`)}</p>
      {q.image && <figure><img src={q.image} alt={t("life.quiz_photo")} className="life-photo" />{q.note && <figcaption className="credit">{q.note}</figcaption>}</figure>}
      {q.kind === "READING" ? <div className="life-passage"><h3 lang="en">{title}</h3><p lang="en">{rest.join(" ")}</p></div> : q.prompt && <p lang={q.kind === "MEANING" ? "vi" : "en"} className="life-prompt">{q.prompt}</p>}
      <div className="flex flex-col gap-2" role="group" aria-label={t("game.options")}>
        {q.options.map((o) => <button key={o} type="button" lang="en" disabled={picked !== undefined} className={`life-opt ${picked === undefined ? "" : o === q.answer ? "good" : o === picked ? "bad" : ""}`} onClick={() => choose(o)}>{o}</button>)}
      </div>
      {picked !== undefined && <><p role="status">{picked === q.answer ? t("life.right") : <>{t("life.answer_is")} <b lang="en">{q.answer}</b></>}</p><GameButton block loading={busy} onClick={() => (last ? void finish(run) : setAt(at + 1))}>{t(last ? "life.see_result" : "life.next")}</GameButton></>}
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
    </section>
  );
}
