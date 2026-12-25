"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Question } from "@lucy/game-engine";
import { t } from "@/i18n";
import { api, ApiError, type Award } from "@/lib/api";
import { playSfx } from "@/lib/sfx";
import { resetStage } from "@/lib/stage3d";
import { useSession } from "@/components/SessionProvider";
import { LevelUpModal } from "@/components/LevelUpModal";
import { GameShell } from "@/components/lesson/GameShell";
import { Rewards } from "@/components/lesson/Lesson";
import type { AnswerIn } from "@/components/lesson/types";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Confetti } from "@/components/ui/Modal";

interface Start { run_id: string; questions: Question[]; due: number }
interface Result extends Award { correct: number; total: number; due_left: number; results: { qid: string; correct: boolean }[]; streak: { current: number } | null }
type Phase = { k: "load" } | { k: "none" } | { k: "error"; msg: string } | { k: "quiz"; s: Start } | { k: "save"; s: Start; answers: AnswerIn[]; failed: boolean } | { k: "done"; s: Start; r: Result } | { k: "fix"; s: Start; r: Result };

/** Phiên ôn tập: server phát từ đến hạn, chấm lại khi nộp. Mất mạng lúc nộp thì giữ câu trả lời để nộp lại (không nhân thưởng). */
export default function ReviewPage() {
  const { me, refresh, setImmersive } = useSession();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ k: "load" });
  const [levelUp, setLevelUp] = useState<Award | null>(null);
  const started = useRef(false);

  const start = useCallback(async () => {
    setPhase({ k: "load" });
    try { setPhase({ k: "quiz", s: await api<Start>("/api/review/start", "POST", {}) }); }
    catch (e) { setPhase(e instanceof ApiError && e.code === "NO_CONTENT" ? { k: "none" } : { k: "error", msg: e instanceof ApiError ? e.message : t("common.network_error") }); }
  }, []);
  useEffect(() => { if (started.current) return; started.current = true; void start(); }, [start]);
  useEffect(() => { setImmersive(true); return () => { setImmersive(false); resetStage(); }; }, [setImmersive]);

  async function submit(s: Start, answers: AnswerIn[]) {
    setPhase({ k: "save", s, answers, failed: false });
    try {
      const r = await api<Result>("/api/review/finish", "POST", { run_id: s.run_id, answers });
      playSfx(r.correct === r.total ? "win" : "done", me.settings.sfx);
      setPhase({ k: "done", s, r });
      if (r.level_after > r.level_before) setLevelUp(r);
      void refresh();
    } catch { setPhase({ k: "save", s, answers, failed: true }); }
  }
  const home = () => router.push("/");
  const wrongOf = (s: Start, r: Result) => { const bad = new Set(r.results.filter((x) => !x.correct).map((x) => x.qid)); return s.questions.filter((q) => bad.has(q.qid)); };
  const shell = { unlimited: true, sfx: me.settings.sfx } as const;

  return (
    <main id="main" className="page flex flex-col gap-4 md:py-8 max-w-2xl">
      <h1 className={phase.k === "quiz" || phase.k === "fix" ? "sr-only" : "page-title"}><Art emoji="🧠" size={40} />{t("review.title")}</h1>
      {phase.k === "load" && <p role="status" className="card text-center">{t("common.loading")}</p>}
      {phase.k === "error" && <div role="alert" className="card flex flex-col gap-3 text-center"><p style={{ color: "var(--bad)" }}>{phase.msg}</p><GameButton onClick={() => void start()}>{t("common.retry")}</GameButton></div>}
      {phase.k === "none" && <section className="card flex flex-col gap-3 text-center items-center"><Art emoji="🌙" size={96} /><h2 className="text-xl font-extrabold">{t("review.none_title")}</h2><p className="muted">{t("review.none_body")}</p></section>}
      {phase.k === "quiz" && <GameShell key={phase.s.run_id} {...shell} questions={phase.s.questions} finishLabel={t("review.finish")} onExit={home} onFinish={(a) => void submit(phase.s, a)} />}
      {phase.k === "save" && (phase.failed
        ? <div role="alert" className="card flex flex-col gap-3 text-center"><p style={{ color: "var(--bad)" }}>{t("review.save_error")}</p><GameButton onClick={() => void submit(phase.s, phase.answers)}>{t("lesson.retry")}</GameButton></div>
        : <p role="status" className="card text-center">{t("review.saving")}</p>)}
      {phase.k === "fix" && <GameShell key={`fix-${phase.s.run_id}`} {...shell} practice finishLabel={t("review.finish")} questions={wrongOf(phase.s, phase.r)} onExit={() => setPhase({ ...phase, k: "done" })} onFinish={() => setPhase({ ...phase, k: "done" })} />}
      {phase.k === "done" && (
        <section className="card flex flex-col gap-4 text-center pop">
          {phase.r.correct === phase.r.total && <Confetti />}
          <h2 className="text-xl font-extrabold">{t("review.done_title", { c: phase.r.correct, total: phase.r.total })}</h2>
          <Rewards a={phase.r} />
          {phase.r.streak && <p className="flex items-center justify-center gap-1"><Art emoji="🔥" size={22} />{t("review.streak", { n: phase.r.streak.current })}</p>}
          <p className="font-bold">{phase.r.due_left ? t("review.due_left", { n: phase.r.due_left }) : t("review.all_done")}</p>
          {phase.r.correct < phase.r.total && <GameButton variant="alt" onClick={() => setPhase({ ...phase, k: "fix" })}>{t("review.fix_wrong", { n: phase.r.total - phase.r.correct })}</GameButton>}
          {phase.r.due_left > 0 && <GameButton variant="warn" size="lg" onClick={() => void start()}>{t("review.more")}</GameButton>}
        </section>
      )}
      {phase.k !== "quiz" && phase.k !== "fix" && phase.k !== "load" && <GameButton variant={phase.k === "none" ? "primary" : "alt"} onClick={home}>{t("lesson.back_home")}</GameButton>}
      {levelUp && <LevelUpModal award={levelUp} maxLevel={me.level.max_level} titleOf={(l) => (l === me.level.level ? me.level.title : `Lv ${l}`)} onClose={() => setLevelUp(null)} />}
    </main>
  );
}
