"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Award } from "@/lib/api";
import { unlockAudio } from "@/lib/audio";
import { playSfx } from "@/lib/sfx";
import type { ExamInfoView, ExamResultView, ExamStartView, Picks, TaskView } from "@/lib/exam-types";
import { useSession } from "@/components/SessionProvider";
import { LevelUpModal } from "@/components/LevelUpModal";
import { Runner, type Draft } from "@/components/exam/Runner";
import { Result } from "@/components/exam/Result";
import { Speaking } from "@/components/exam/Speaking";
import { Writing } from "@/components/exam/Writing";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";

type Mode = ExamStartView["section"] | "SPEAKING" | "WRITING";
type Phase =
  | { k: "hub" } | { k: "run"; draft: Draft } | { k: "save"; start: ExamStartView; picks: Picks; error: string } | { k: "done"; r: ExamResultView }
  | { k: "tasks"; mode: "SPEAKING" | "WRITING"; tasks: TaskView[]; minutes: number; n: number };

const store = {
  key: (id: string) => `lucy.exam.${id}`,
  get(id: string): Draft | null { try { const d = JSON.parse(sessionStorage.getItem(this.key(id)) ?? "null") as Draft | null; if (!d) return null; const left = d.left - Math.max(0, (Date.now() - d.saved_at) / 1000); return left > 5 ? { ...d, left } : null; } catch { return null; } },
  set(id: string, d: Draft | null) { try { if (d) sessionStorage.setItem(this.key(id), JSON.stringify(d)); else sessionStorage.removeItem(this.key(id)); } catch { /* bộ nhớ đầy hoặc bị chặn: vẫn làm bài bình thường */ } },
};
const GROUPS: { title: string; icon: string; ids: Mode[] }[] = [
  { title: "exam.group_listening", icon: "🔊", ids: ["LISTENING", "P1", "P2", "P3", "P4"] },
  { title: "exam.group_reading", icon: "📄", ids: ["READING", "P5", "P6", "P7"] },
  { title: "exam.group_output", icon: "🎤", ids: ["SPEAKING", "WRITING"] },
];

export default function ExamPage() {
  const { me, refresh, setImmersive } = useSession();
  const [phase, setPhase] = useState<Phase>({ k: "hub" }), [info, setInfo] = useState<ExamInfoView | null>(null), [err, setErr] = useState("");
  const [mode, setMode] = useState<Mode>("READING"), [minutes, setMinutes] = useState(0), [busy, setBusy] = useState(false), [levelUp, setLevelUp] = useState<Award | null>(null);

  const load = useCallback(async () => { try { const i = await api<ExamInfoView>("/api/exam"); setInfo(i); setMinutes((m) => m || i.minutes[0]!); setErr(""); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } }, []);
  useEffect(() => { const d = store.get(me.id); if (d) setPhase({ k: "run", draft: d }); void load(); }, [me.id, load]);
  const inTest = phase.k === "run" || phase.k === "tasks";
  useEffect(() => { setImmersive(inTest); return () => setImmersive(false); }, [inTest, setImmersive]);

  const begin = useCallback(async (m: Mode, min: number) => {
    unlockAudio(); setBusy(true); setErr("");
    try {
      if (m === "SPEAKING" || m === "WRITING") {
        const r = await api<{ tasks: TaskView[] }>(`/api/exam/tasks?mode=${m}&minutes=${min}`);
        setPhase((p) => ({ k: "tasks", mode: m, tasks: r.tasks, minutes: min, n: p.k === "tasks" ? p.n + 1 : 0 }));
      } else {
        const start = await api<ExamStartView>("/api/exam/start", "POST", { section: m, minutes: min });
        setPhase({ k: "run", draft: { start, picks: {}, at: 0, plays: {}, left: start.seconds_left, saved_at: Date.now() } });
      }
      window.scrollTo({ top: 0 });
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
    setBusy(false);
  }, []);
  const submit = useCallback(async (start: ExamStartView, picks: Picks) => {
    setPhase({ k: "save", start, picks, error: "" });
    try {
      const r = await api<ExamResultView>("/api/exam/finish", "POST", { run_id: start.run_id, answers: Object.entries(picks).map(([qid, pick]) => ({ qid, pick })) });
      store.set(me.id, null);
      playSfx(r.percent >= 80 ? "win" : "done", me.settings.sfx);
      setPhase({ k: "done", r }); window.scrollTo({ top: 0 });
      if (r.level_after > r.level_before) setLevelUp(r);
      void refresh();
    } catch (e) { setPhase({ k: "save", start, picks, error: e instanceof ApiError && e.status < 500 ? e.message : t("exam.save_error") }); }
  }, [me.id, me.settings.sfx, refresh]);
  const hub = useCallback(() => { store.set(me.id, null); setPhase({ k: "hub" }); void load(); window.scrollTo({ top: 0 }); }, [me.id, load]);
  const saveDraft = useCallback((d: Draft) => store.set(me.id, d), [me.id]);
  const running = phase.k === "run" ? phase.draft.start : null;
  const onSubmit = useCallback((p: Picks) => { if (running) void submit(running, p); }, [running, submit]);

  return (
    <main id="main" className="page flex flex-col gap-4 md:py-8 max-w-5xl">
      <h1 className={inTest ? "sr-only" : "page-title"}><Art emoji="📋" size={40} />{t("exam.title")}</h1>
      {err && phase.k !== "save" && <p role="alert" className="card" style={{ color: "var(--bad)" }}>{err} {!info && <button className="underline min-h-[44px]" onClick={() => void load()}>{t("common.retry")}</button>}</p>}
      {phase.k === "hub" && (info ? <Hub info={info} mode={mode} setMode={setMode} minutes={minutes} setMinutes={setMinutes} busy={busy} onStart={() => void begin(mode, minutes)} /> : !err && <p role="status" className="card text-center">{t("common.loading")}</p>)}
      {phase.k === "run" && <Runner key={phase.draft.start.run_id} draft={phase.draft} onSave={saveDraft} onSubmit={onSubmit} onQuit={hub} />}
      {phase.k === "save" && (phase.error
        ? <div role="alert" className="card flex flex-col gap-3 text-center"><p style={{ color: "var(--bad)" }}>{phase.error}</p><GameButton onClick={() => void submit(phase.start, phase.picks)}>{t("lesson.retry")}</GameButton><GameButton variant="alt" onClick={hub}>{t("exam.to_hub")}</GameButton></div>
        : <p role="status" className="card text-center">{t("review.saving")}</p>)}
      {phase.k === "done" && <Result r={phase.r} onAgain={() => void begin(phase.r.section, phase.r.minutes)} onHub={hub} />}
      {phase.k === "tasks" && <>
        <div className="flex justify-end"><GameButton size="sm" variant="alt" onClick={hub}>{t("exam.quit")}</GameButton></div>
        {phase.mode === "SPEAKING" ? <Speaking key={phase.n} tasks={phase.tasks} onAgain={() => void begin("SPEAKING", phase.minutes)} onHub={hub} /> : <Writing key={phase.n} tasks={phase.tasks} minutes={phase.minutes} onAgain={() => void begin("WRITING", phase.minutes)} onHub={hub} />}
      </>}
      {levelUp && <LevelUpModal award={levelUp} maxLevel={me.level.max_level} titleOf={(l) => (l === me.level.level ? me.level.title : `Lv ${l}`)} onClose={() => setLevelUp(null)} />}
    </main>
  );
}

function Hub({ info, mode, setMode, minutes, setMinutes, busy, onStart }: { info: ExamInfoView; mode: Mode; setMode: (m: Mode) => void; minutes: number; setMinutes: (n: number) => void; busy: boolean; onStart: () => void }) {
  const by = new Map(info.sections.map((s) => [s.id as Mode, s]));
  return (
    <>
      <p className="muted">{t("exam.intro")}</p>
      {GROUPS.map((g) => (
        <section key={g.title} aria-label={t(g.title)} className="flex flex-col gap-3">
          <h2 className="font-extrabold text-lg flex items-center gap-2"><Art emoji={g.icon} size={26} />{t(g.title)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.ids.map((id) => {
              const s = by.get(id);
              return (
                <button key={id} type="button" className="card exam-tile" aria-pressed={mode === id} onClick={() => setMode(id)}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-extrabold">{t(`exam.sec.${id}`)}</span>
                    <span className="block text-sm muted">{t(`exam.desc.${id}`)}</span>
                    <span className="block text-sm">{s ? (s.total ? t("exam.stat", { d: s.done, q: s.questions, p: Math.round((s.correct / s.total) * 100) }) : t("exam.stat_new", { q: s.questions })) : t("exam.stat_tasks", { q: info.tasks[id as "SPEAKING" | "WRITING"] })}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <section className="card flex flex-col gap-4 exam-go">
        <fieldset className="flex flex-wrap items-center gap-3 min-w-0">
          <legend className="font-extrabold mb-2">{t("exam.time_title")}</legend>
          {info.minutes.map((m) => <label key={m} className="exam-opt"><input type="radio" name="minutes" checked={minutes === m} onChange={() => setMinutes(m)} /><span>{t("exam.minutes", { n: m })}</span></label>)}
        </fieldset>
        <GameButton size="lg" variant="warn" loading={busy} onClick={onStart}>{t("exam.start", { s: t(`exam.sec.${mode}`), n: minutes })}</GameButton>
        <p className="text-sm muted">{mode === "SPEAKING" || mode === "WRITING" ? t("exam.not_saved") : t("exam.reward_hint", { p: info.reward_min_percent, n: info.rewarded_left })}</p>
      </section>
      {info.recent.length > 0 && (
        <section className="card" aria-labelledby="recent-h">
          <h2 id="recent-h" className="font-extrabold mb-2">{t("exam.recent")}</h2>
          <ul className="flex flex-col gap-2 list-none p-0">{info.recent.map((r) => <li key={r.at} className="flex items-center justify-between gap-3"><span>{t(`exam.sec.${r.section}`)} · {t("exam.minutes", { n: r.minutes })}</span><b>{r.correct}/{r.total} · {r.percent}/100</b></li>)}</ul>
        </section>
      )}
      <p className="text-xs muted">{t("exam.disclaimer")}</p>
    </>
  );
}
