"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildStagePlan, type Question } from "@lucy/game-engine";
import type { Word } from "@lucy/schemas";
import { t } from "@/i18n";
import { api, ApiError, type Award, type Me } from "@/lib/api";
import { trackClient } from "@/lib/events";
import { GameButton } from "@/components/ui/GameButton";
import { Mascot } from "@/components/ui/Mascot";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";
import { playSfx } from "@/lib/sfx";
import { playWord, speakText } from "@/lib/audio";
import { Confetti } from "@/components/ui/Modal";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { markView3DFailed, useView3D } from "@/lib/view3d";
import { resetStage, setStageState } from "@/lib/stage3d";
import { LevelUpModal } from "../LevelUpModal";
import { FeedbackModal } from "../FeedbackModal";
import { ReportButton } from "../ReportButton";
import { GameShell } from "./GameShell";
import { ChallengeFrame, InteractiveSubtitle, MediaCard, type FallbackReason } from "./MediaCard";
import type { AnswerIn, ChestRes, StageRes, StartData } from "./types";
export type { StartData } from "./types";

const LessonWorld = dynamic(() => import("@/components/three/LessonWorld"), { ssr: false });

type Phase = { k: "cards"; stage: number; idx: number } | { k: "quiz"; stage: number } | { k: "done"; stage: number; res: StageRes } | { k: "practice"; stage: number; qs: Question[] } | { k: "chest" } | { k: "final"; res: ChestRes };
const LS = (s: string) => `lucy.lesson.${s}`;
const PEND = (s: string, st: number) => `lucy.pending.${s}.${st}`;
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; } };

/** US-3.14: máy trạng thái chặng. Khôi phục tiến độ từ localStorage + server (next_stage); nộp chặng an toàn khi mất mạng (attempt_id cố định, nộp lại không nhân thưởng). */
export function Lesson({ data, me, onExit, onMe }: { data: StartData; me: Me; onExit: () => void; onMe: () => void }) {
  const sid = data.session_id;
  const saved = useMemo(() => (typeof window === "undefined" ? null : read<{ phase: "cards" | "quiz"; stage: number; idx: number; answers: AnswerIn[] }>(LS(sid))), [sid]);
  const startStage = data.next_stage ?? 0;
  const resume = saved && saved.stage === startStage ? saved : null;
  const [phase, setPhase] = useState<Phase>(resume?.phase === "quiz" ? { k: "quiz", stage: startStage } : { k: "cards", stage: startStage, idx: resume?.idx ?? 0 });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [stageRes, setStageRes] = useState<StageRes[]>([]);
  const [levelUp, setLevelUp] = useState<Award | null>(null);
  const [fbDue, setFbDue] = useState<3 | 10 | null>(null);
  const [wrongQs, setWrongQs] = useState<Question[]>([]);
  const bank = useMemo(() => new Map(data.bank.map((b) => [b.word_id, b])), [data.bank]);
  const captions = useMemo(() => Object.fromEntries([...data.bank, ...data.review_words].map((w) => [w.word_id, w.meaning_vi])), [data]);
  const online = useOnline();
  // cảnh 3D phía sau; `ready` chỉ bật khi đã vẽ khung hình đầu, trước đó nút vẫn có nền CSS nên luôn đọc được
  const view = useView3D(me);
  const [ready, setReady] = useState(false);
  const in3d = view.on && ready;
  useEffect(() => () => resetStage(), []);
  useEffect(() => { setStageState({ phase: phase.k === "practice" ? "quiz" : phase.k, result: null, ...(phase.k === "cards" ? { q: 0, open: false } : {}), ...(phase.k === "chest" ? { open: false } : {}) }); }, [phase.k]);
  const cardIdx = phase.k === "cards" ? phase.idx : -1;
  useEffect(() => { if (cardIdx > 0) setStageState({ hop: cardIdx }); }, [cardIdx]);
  const wordsOf = (stage: number) => data.lesson.words.slice(stage * 5, stage * 5 + 5);
  const plan = useCallback((stage: number): Question[] => buildStagePlan({ lesson: { lesson_id: data.lesson.lesson_id, words: data.lesson.words }, reviewWords: data.review_words, bank, seed: data.seed, stageIdx: stage, reviewCapSession: 5 }), [data, bank]);
  const quizPlan = useMemo(() => (phase.k === "quiz" ? plan(phase.stage) : []), [phase, plan]);
  const persist = (p: Partial<{ phase: "cards" | "quiz"; stage: number; idx: number; answers: AnswerIn[] }>) => { try { localStorage.setItem(LS(sid), JSON.stringify({ phase: "cards", stage: startStage, idx: 0, answers: [], ...(read(LS(sid)) ?? {}), ...p })); } catch { /* đầy bộ nhớ: bỏ qua */ } };
  const maybeLevelUp = (a: Award) => { if (a.level_after > a.level_before) setLevelUp(a); };

  const submit = useCallback(async (stage: number, rawAnswers: AnswerIn[]) => {
    // `ms` chỉ để tham khảo: kẹp về [0, 600000] để đáp án lưu từ phiên cũ không làm hỏng việc nộp chặng
    const answers = rawAnswers.map((a) => (a.ms === undefined ? a : { ...a, ms: Math.min(600000, Math.max(0, Math.round(a.ms))) }));
    setErr(""); setBusy(true);
    try { localStorage.setItem(PEND(sid, stage), JSON.stringify(answers)); } catch { /* ignore */ }
    try {
      const res = await api<StageRes>("/api/lessons/submit-stage", "POST", { session_id: sid, stage_idx: stage, attempt_id: `${sid}-${stage}`, answers });
      localStorage.removeItem(PEND(sid, stage)); localStorage.removeItem(LS(sid));
      const wrong = plan(stage).filter((q) => answers.find((a) => a.qid === q.qid)?.value !== q.answer);
      setWrongQs(wrong);
      setStageRes((r) => [...r, res]);
      setPhase({ k: "done", stage, res });
      maybeLevelUp(res); onMe();
    } catch (e) {
      setErr(e instanceof ApiError && e.status < 500 && e.status !== 0 ? e.message : t("lesson.retry_hint"));
    } finally { setBusy(false); }
  }, [sid, plan, onMe]);

  // Nộp lại chặng còn dang dở sau khi mất mạng/đóng tab giữa chừng
  const retried = useRef(false);
  useEffect(() => {
    if (retried.current) return;
    retried.current = true;
    const pend = read<AnswerIn[]>(PEND(sid, startStage));
    if (pend?.length) void submit(startStage, pend);
  }, [sid, startStage, submit]);

  const finishQuiz = (stage: number, a: AnswerIn[]) => { void submit(stage, a); };
  const exitSafe = () => { onExit(); };

  return (
    <>
    {view.on && <SceneBoundary fallback={null} onFail={markView3DFailed}><LessonWorld zone={data.lesson.zone} equipped={me.equipped} onReady={() => setReady(true)} onLost={markView3DFailed} /></SceneBoundary>}
    <main className={`page flex flex-col gap-4 md:py-8 max-w-2xl ${view.on ? "lesson3d" : ""} ${in3d ? "b3" : ""}`} id="main">
      {phase.k !== "quiz" && phase.k !== "practice" && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <GameButton variant="alt" size="sm" onClick={exitSafe}><Icon name="left" size={18} />{t("lesson.exit")}</GameButton>
          <span className="pill text-sm">{data.lesson.title_vi}</span>
        </div>
      )}
      {!online && <p role="status" className="card inset text-sm" style={{ color: "var(--warn)" }}>{t("lesson.offline")}</p>}
      {err && (
        <div role="alert" className="card inset flex flex-col gap-2">
          <p style={{ color: "var(--bad)" }}>{err}</p>
          {phase.k === "quiz" && <GameButton loading={busy} onClick={() => { const p = read<AnswerIn[]>(PEND(sid, phase.stage)); if (p) void submit(phase.stage, p); }}>{t("lesson.retry")}</GameButton>}
        </div>
      )}

      {phase.k === "cards" && (
        <Cards words={[...wordsOf(phase.stage)]} stage={phase.stage} idx={phase.idx} sfx={me.settings.sfx}
          onIdx={(idx) => { persist({ phase: "cards", stage: phase.stage, idx }); setPhase({ k: "cards", stage: phase.stage, idx }); }}
          onNext={() => { persist({ phase: "quiz", stage: phase.stage, idx: 0, answers: [] }); setPhase({ k: "quiz", stage: phase.stage }); }} />
      )}
      {phase.k === "quiz" && (
        <GameShell key={`q${phase.stage}`} questions={quizPlan} start={resume?.phase === "quiz" && resume.stage === phase.stage ? resume.answers.length : 0} initial={resume?.phase === "quiz" && resume.stage === phase.stage ? resume.answers : []}
          captions={captions} unlimited={!!me.settings.unlimited_time} sfx={me.settings.sfx} onExit={exitSafe} onProgress={(i, a) => persist({ phase: "quiz", stage: phase.stage, idx: i, answers: a })} onFinish={(a) => finishQuiz(phase.stage, a)} />
      )}
      {phase.k === "quiz" && busy && <p className="text-center muted" role="status">{t("lesson.submitting")}</p>}
      {phase.k === "done" && (
        <StageDone res={phase.res} stage={phase.stage} sfx={me.settings.sfx} wrong={wrongQs.length} onPractice={() => setPhase({ k: "practice", stage: phase.stage, qs: wrongQs })}
          onNext={() => (phase.res.lesson_completed ? setPhase({ k: "chest" }) : setPhase({ k: "cards", stage: phase.stage + 1, idx: 0 }))} />
      )}
      {phase.k === "practice" && <GameShell key="prac" practice captions={captions} questions={phase.qs} unlimited sfx={me.settings.sfx} onExit={() => setPhase({ k: "done", stage: phase.stage, res: stageRes[stageRes.length - 1]! })} onFinish={() => setPhase({ k: "done", stage: phase.stage, res: stageRes[stageRes.length - 1]! })} />}
      {phase.k === "chest" && <Chest sessionId={sid} sfx={me.settings.sfx} onOpened={(r) => { maybeLevelUp(r); onMe(); void api<{ due: 3 | 10 | null }>("/api/feedback").then((d) => setFbDue(d.due)).catch(() => {}); setPhase({ k: "final", res: r }); }} />}
      {phase.k === "final" && <Final res={phase.res} stageRes={stageRes} sfx={me.settings.sfx} onDone={onExit} />}

      {levelUp && <LevelUpModal award={levelUp} maxLevel={me.level.max_level} titleOf={(l) => (l === me.level.level ? me.level.title : `Lv ${l}`)} onClose={() => setLevelUp(null)} />}
      {!levelUp && fbDue && phase.k === "final" && <FeedbackModal milestone={fbDue} lessonId={data.lesson.lesson_id} onClose={() => setFbDue(null)} />}
    </main>
    </>
  );
}

function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => { setOn(navigator.onLine); const u = () => setOn(true), d = () => setOn(false); window.addEventListener("online", u); window.addEventListener("offline", d); return () => { window.removeEventListener("online", u); window.removeEventListener("offline", d); }; }, []);
  return on;
}

/** Đếm số tăng dần cho phần thưởng (≈0.8 giây). */
function useCountUp(target: number, ms = 800): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / ms); setV(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Cards({ words, stage, idx, sfx, onIdx, onNext }: { words: Word[]; stage: number; idx: number; sfx: boolean; onIdx: (i: number) => void; onNext: () => void }) {
  const w = words[Math.min(idx, words.length - 1)]!;
  const [fallback, setFallback] = useState<FallbackReason | null>(null);
  useEffect(() => { setFallback(null); trackClient("word_card_viewed", { word_id: w.word_id, media: w.image.kind, has_clip: !!w.video_clip }); }, [w.word_id, w.image.kind, w.video_clip]);
  const hasClip = !!w.video_clip && w.video_clip.health.status !== "BROKEN" && !fallback;
  const hasPic = w.image.kind !== "NONE";
  return (
    <section className="flex flex-col gap-4" aria-live="polite">
      <div className="flex flex-col gap-2 items-center">
        <div className="text-sm font-bold muted lesson-step">{t("lesson.card_progress", { stage: stage + 1, i: idx + 1, n: words.length })}</div>
        <div className="flex gap-1.5 w-full max-w-sm" aria-hidden>
          {words.map((x, i) => <div key={x.word_id} className={`bar flex-1 !h-2 ${i <= idx ? "ok" : ""}`}><i style={{ width: i <= idx ? "100%" : "0%" }} /></div>)}
        </div>
      </div>
      <div key={w.word_id} className="slide-in flex flex-col gap-4">
        {hasClip ? <ChallengeFrame word={w} onFallback={setFallback} /> : null}
        <div className="wordcard" data-b3="panel">
          {!hasClip && hasPic && <MediaCard word={w} sfx={sfx} size="lg" />}
          <span className="pos-chip">{w.pos}</span>
          <div className="big" lang="en">{w.word}</div>
          {w.phonetic && <div className="muted text-lg">{w.phonetic}</div>}
          <div className="vi" lang="vi">{w.meaning_vi}</div>
          {(hasClip || !hasPic) && (
            <GameButton variant="purple" onClick={() => { if (!playWord(w, sfx)) speakText(w.word); }} aria-label={t("card.listen_word", { word: w.word })}><Icon name="speaker" size={22} stroke={2.5} />{t("card.listen")}</GameButton>
          )}
        </div>
        {w.video_clip ? <InteractiveSubtitle word={w} /> : (
          <ul className="flex flex-col gap-2" aria-label={t("lesson.example_label")}>
            {w.examples.slice(0, 2).map((e) => (
              <li key={e.id}><button className="eg" onClick={() => speakText(e.en)}><span className="block font-bold text-lg leading-snug" lang="en">{e.en}</span><span className="block muted mt-1" lang="vi">{e.vi}</span></button></li>
            ))}
          </ul>
        )}
      </div>
      <div className="sticky-nav flex gap-3 w-full items-center">
        <GameButton variant="alt" className="flex-1" disabled={idx === 0} onClick={() => onIdx(idx - 1)}><Icon name="left" size={18} />{t("common.prev")}</GameButton>
        {idx < words.length - 1 ? <GameButton className="flex-[2]" onClick={() => onIdx(idx + 1)}>{t("common.next")}<Icon name="right" size={18} /></GameButton> : <GameButton variant="warn" className="flex-[2]" onClick={onNext}>{t("lesson.to_quiz")}<Art emoji="⚡" size={22} /></GameButton>}
        <ReportButton wordId={w.word_id} />
      </div>
    </section>
  );
}

export function Rewards({ a }: { a: Award }) {
  const xp = useCountUp(a.xp_gained), coins = useCountUp(a.coins_gained);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3 justify-center flex-wrap">
        <div className="reward-tile" role="group" aria-label={`+${a.xp_gained} XP`}><Art emoji="⭐" size={40} /><b aria-hidden>+{xp}</b><span className="text-xs muted" aria-hidden>XP</span></div>
        <div className="reward-tile" style={{ animationDelay: ".12s" }} role="group" aria-label={`+${a.coins_gained} ${t("common.coins")}`}><Art emoji="🪙" size={40} /><b aria-hidden>+{coins}</b><span className="text-xs muted" aria-hidden>{t("common.coins")}</span></div>
      </div>
      {a.coins_capped > 0 && <p className="text-sm text-center" style={{ color: "var(--warn)" }}>{t("lesson.cap_hit", { n: a.coins_capped })}</p>}
    </div>
  );
}

/** Vòng tiến độ mục tiêu XP trong ngày; hiện sau mỗi chặng để người chơi thấy "còn bao nhiêu nữa là nhận thưởng". */
function GoalCard({ a }: { a: Award }) {
  if (!a.goal_xp || a.xp_today === undefined) return null;
  const pct = Math.min(100, Math.round((a.xp_today / a.goal_xp) * 100));
  const coins = a.goal_coins || 0;
  return (
    <div className="card inset flex items-center gap-4 text-left">
      <div className="goal-ring" style={{ ["--p" as string]: pct }}><b className="text-sm">{pct}%</b></div>
      <div className="min-w-0">
        <div className="font-extrabold">{t("lesson.goal_title")}</div>
        <div className="text-sm muted">{t("lesson.goal_progress", { a: Math.min(a.xp_today, a.goal_xp), b: a.goal_xp })}</div>
        {a.goal_reached && <div className="text-sm font-bold" style={{ color: "var(--warn)" }}>{t("lesson.goal_done", { c: coins })}</div>}
      </div>
    </div>
  );
}

function StageDone({ res, stage, wrong, sfx, onPractice, onNext }: { res: StageRes; stage: number; wrong: number; sfx: boolean; onPractice: () => void; onNext: () => void }) {
  const perfect = res.correct === res.total;
  const ratio = res.total ? res.correct / res.total : 0;
  const stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
  useEffect(() => { playSfx(perfect ? "win" : "done", sfx); }, [perfect, sfx]);
  return (
    <section className="card flex flex-col gap-4 text-center pop">
      {perfect && <Confetti />}
      <div className="flex justify-center flat-only"><Mascot mood={perfect ? "cheer" : "happy"} size={96} /></div>
      <div className="stars-row" role="img" aria-label={t("lesson.stars_n", { n: stars })}>
        {[1, 2, 3].map((n) => <span key={n} className={n <= stars ? "star-in" : ""} style={{ animationDelay: `${n * 0.18}s` }}><Art emoji="⭐" size={n === 2 ? 64 : 52} className={n <= stars ? "" : "star-off"} /></span>)}
      </div>
      <h2 className="text-xl font-extrabold">{t("lesson.stage_done", { n: stage + 1, c: res.correct, total: res.total })}</h2>
      <Rewards a={res} />
      {perfect && <p className="font-bold" style={{ color: "var(--warn)" }}>{t("lesson.perfect_stage", { xp: 10, c: 5 })}</p>}
      <GoalCard a={res} />
      {res.streak && res.lesson_completed && <p className="flex items-center justify-center gap-1 flex-wrap"><Art emoji="🔥" size={22} />{t("lesson.streak", { n: res.streak.current })}{res.streak.milestones.map((m) => ` · ${t("lesson.streak_milestone", { d: m.milestone, c: m.coins })}`)}</p>}
      {res.lesson_completed && <p>{t("lesson.accuracy", { p: Math.round((res.accuracy ?? 0) * 100) })} · {t("lesson.stars_n", { n: res.stars ?? 1 })}</p>}
      {wrong > 0 && <GameButton variant="alt" onClick={onPractice}>{t("lesson.practice_wrong", { n: wrong })}</GameButton>}
      <GameButton variant="warn" size="lg" onClick={onNext}>{res.lesson_completed ? t("lesson.open_chest") : t("lesson.next_stage")}</GameButton>
    </section>
  );
}

function Chest({ sessionId, sfx, onOpened }: { sessionId: string; sfx: boolean; onOpened: (r: ChestRes) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true); setErr("");
    try {
      const r = await api<ChestRes>("/api/lessons/claim-chest", "POST", { session_id: sessionId });
      playSfx("chest", sfx);
      setStageState({ open: true });
      await new Promise((res) => setTimeout(res, 550)); // để hoạt cảnh mở rương chạy xong
      onOpened(r);
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("lesson.retry_hint")); setBusy(false); }
  }
  return (
    <section className="card chest-wrap text-center pop">
      <h2 className="text-xl font-extrabold">{t("lesson.chest_title")}</h2>
      <div className="chest-btn flat-only" style={busy ? { animation: "chestopen .55s ease-out forwards" } : undefined} aria-hidden><Art emoji="🎁" size={170} /></div>
      <GameButton variant="warn" size="lg" loading={busy} onClick={open}>{t("lesson.open_chest_btn")}</GameButton>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
    </section>
  );
}

function Final({ res, stageRes, sfx, onDone }: { res: ChestRes; stageRes: StageRes[]; sfx: boolean; onDone: () => void }) {
  const totalXp = stageRes.reduce((a, r) => a + r.xp_gained, 0) + res.xp_gained;
  useEffect(() => { playSfx("win", sfx); }, [sfx]);
  const tier = res.chest;
  return (
    <section className="card flex flex-col gap-4 text-center pop">
      <Confetti />
      <div className={`flex flex-col items-center gap-2 chest-glow ${tier ? `tier-${tier.id}` : ""}`}>
        <Art emoji="🏆" size={140} className="flat-only" />
        {tier && <span className="tier-badge">{t("lesson.chest_tier", { name: tier.name_vi })}</span>}
        {tier && tier.mult > 1 && <span className="text-sm font-bold" style={{ color: "var(--warn)" }}>{t("lesson.chest_mult", { m: tier.mult })}</span>}
      </div>
      <Rewards a={res} />
      <GoalCard a={res} />
      <p className="text-sm muted">{t("lesson.total_xp", { n: totalXp })}</p>
      <GameButton size="lg" onClick={onDone}>{t("lesson.back_home")}</GameButton>
    </section>
  );
}
