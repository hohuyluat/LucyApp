"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { ARCADE_SPEC, arcadeBegin, arcadeStep, HOPE_EVERY, multiplierOf, type ArcadeGame, type ArcadeRound, type ArcadeState, type ArcadeStep } from "@lucy/game-engine";
import type { ARCADE_PACKS } from "@lucy/schemas";
import { t } from "@/i18n";
import { api, ApiError, type Award, type Me } from "@/lib/api";
import { speakText } from "@/lib/audio";
import { haptic, playSfx } from "@/lib/sfx";
import { useView3D } from "@/lib/view3d";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Confetti } from "@/components/ui/Modal";
import { Rewards } from "@/components/lesson/Lesson";
import { LevelUpModal } from "@/components/LevelUpModal";
import { EggShooter } from "./EggShooter";
import { ObstacleRun } from "./ObstacleRun";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { GAME_INFO } from "./games";
import { QuickPick } from "./QuickPick";
import type { StageProps } from "./types";

const LOAD = { MONSTER: () => import("@/components/three/DragonRide"), RUNNER: () => import("@/components/three/Runner3D"), DELIVERY: () => import("@/components/three/Delivery"), BEANSTALK: () => import("@/components/three/Beanstalk") };
const Loading = () => <div className="skeleton flex-1 m-3" role="status"><span className="sr-only">{t("common.loading")}</span></div>;
const SCENE: Record<ArcadeGame, ComponentType<StageProps & { onLost: () => void }>> = {
  MONSTER: dynamic(LOAD.MONSTER, { ssr: false, loading: Loading }),
  RUNNER: dynamic(LOAD.RUNNER, { ssr: false, loading: Loading }),
  DELIVERY: dynamic(LOAD.DELIVERY, { ssr: false, loading: Loading }),
  BEANSTALK: dynamic(LOAD.BEANSTALK, { ssr: false, loading: Loading }),
};
/** Bản 2D dự phòng của từng game. */
const FLAT: Record<ArcadeGame, ComponentType<StageProps>> = { MONSTER: EggShooter, RUNNER: ObstacleRun, DELIVERY: (p) => <QuickPick kind="DELIVERY" {...p} />, BEANSTALK: (p) => <QuickPick kind="BEANSTALK" {...p} /> };

type Pack = (typeof ARCADE_PACKS)[number];
interface Run { run_id: string; lives: number; rounds: ArcadeRound[]; rewarded_left: number }
interface Result extends Award { correct: number; played: number; best_combo: number; score: number; rewarded: boolean; missed: { word_id: string; word: string; meaning_vi: string }[] }
type Answer = { rid: string; value: string; ms?: number; hope?: boolean };

/** Đếm số tăng dần (≈1 giây) cho điểm cuối ván; bỏ qua khi giảm hiệu ứng. */
function useCountUp(target: number, on: boolean, ms = 1000): number {
  const [v, setV] = useState(on ? 0 : target);
  useEffect(() => {
    if (!on) { setV(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / ms); setV(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, on, ms]);
  return v;
}
const INTRO_KEY = (g: ArcadeGame) => `lucy.arcade.intro.${g}`;

/** Khung chung toàn màn hình: nhận đề từ server, giữ mạng/điểm/combo, nộp kết quả để server chấm lại và trả thưởng. */
export function ArcadeSession({
  game, difficulty = "MIX", zone = "ALL", me, best, onExit, onAgain, onMe,
}: {
  game: ArcadeGame; difficulty?: Pack; zone?: string; me: Me; best: number; onExit: () => void; onAgain: () => void; onMe: () => void;
}) {
  const [run, setRun] = useState<Run | null>(null);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [state, setState] = useState<ArcadeState>(arcadeBegin(0));
  const [step, setStep] = useState<ArcadeStep | null>(null);
  const [hopeArmed, setHopeArmed] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [levelUp, setLevelUp] = useState<Award | null>(null);
  const [phase, setPhase] = useState<"intro" | "count" | "play">("intro");
  const [count, setCount] = useState(3);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [first, setFirst] = useState(false);
  const countTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const answeredAt = useRef(0);
  const pendingOver = useRef(false);
  const answers = useRef<Answer[]>([]);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundStart = useRef(0);
  const started = useRef(false);
  const record = useRef(best);

  // Cả hai game chạy 3D; tải sẵn từ lúc mở màn hướng dẫn. Chốt lúc vào chơi để không đổi giữa ván; WebGL hỏng thì chơi tiếp bản 2D.
  const view = useView3D(me);
  const want3d = view.on;
  const [use3d, setUse3d] = useState(false);
  useEffect(() => { if (want3d) void LOAD[game]().catch(() => {}); }, [want3d, game]);
  useLayoutEffect(() => { if (phase === "play") setUse3d(want3d); }, [phase]);

  const start = useCallback(async () => {
    setErr("");
    try {
      const r = await api<Run>("/api/arcade/start", "POST", { game, difficulty, zone });
      setRun(r);
      setState(arcadeBegin(r.lives));
      roundStart.current = performance.now();
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
  }, [game, difficulty, zone]);
  useEffect(() => { if (!started.current) { started.current = true; void start(); } }, [start]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); countTimers.current.forEach(clearTimeout); }, []);
  useEffect(() => {
    if (run && !result && picked === null && phase === "play") roundStart.current = performance.now();
  }, [run, idx, result, picked, phase]);

  /** 3 · 2 · 1 · Chơi! — đồng hồ câu hỏi chỉ chạy sau khi đếm xong. */
  const beginCount = useCallback(() => {
    try { localStorage.setItem(INTRO_KEY(game), "1"); } catch { /* chế độ riêng tư: bỏ qua */ }
    setPhase("count");
    [3, 2, 1].forEach((n, i) => countTimers.current.push(setTimeout(() => { setCount(n); playSfx("tick", me.settings.sfx); }, i * 800)));
    countTimers.current.push(setTimeout(() => { setCount(0); playSfx("go", me.settings.sfx); }, 2_400));
    countTimers.current.push(setTimeout(() => setPhase("play"), 3_000));
  }, [game, me.settings.sfx]);
  useEffect(() => {
    if (!run || phase !== "intro") return;
    let seen = false;
    try { seen = localStorage.getItem(INTRO_KEY(game)) === "1"; } catch { /* bỏ qua */ }
    setFirst(!seen);
    if (seen) beginCount();
  }, [run, phase, game, beginCount]);

  const finish = useCallback(async () => {
    if (!run) return;
    setErr(""); setBusy(true);
    try {
      const res = await api<Result>("/api/arcade/finish", "POST", { run_id: run.run_id, answers: answers.current });
      setResult(res);
      playSfx("win", me.settings.sfx);
      if (res.level_after > res.level_before) setLevelUp(res);
      onMe();
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
    finally { setBusy(false); }
  }, [run, me.settings.sfx, onMe]);

  const round = run?.rounds[idx];
  const toggleHope = useCallback(() => {
    if (!run || !round || lock.current || picked !== null || state.hope_tokens <= 0) return;
    setHopeArmed((prev) => {
      if (!prev) playSfx("star", me.settings.sfx);
      return !prev;
    });
  }, [run, round, picked, state.hope_tokens, me.settings.sfx]);

  useEffect(() => {
    if (!run || !round || result) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "h") { e.preventDefault(); toggleHope(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, round, result, toggleHope]);

  const advance = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!lock.current) return;
    if (pendingOver.current) { void finish(); return; }
    lock.current = false;
    setPicked(null);
    setStep(null);
    setHopeArmed(false);
    setIdx((i) => i + 1);
  }, [finish]);

  function pick(value: string) {
    if (!run || !round || lock.current || phase !== "play") return;
    lock.current = true;
    const ok = value === round.answer;
    const ms = Math.min(600_000, Math.max(0, Math.round(performance.now() - roundStart.current)));
    const hope = hopeArmed && state.hope_tokens > 0;
    answers.current.push({ rid: round.rid, value, ms, ...(hope ? { hope: true } : {}) });
    const s = arcadeStep(state, ok, round.kind === "GRAMMAR", ms, hope, ARCADE_SPEC[game].pace);
    setPicked(value);
    setState(s.state);
    setStep(s);
    setMarks((m) => [...m, ok]);
    answeredAt.current = performance.now();
    const levelled = ok && multiplierOf(s.state.combo) > multiplierOf(Math.max(1, state.combo));
    playSfx(!ok ? (s.shielded && !s.hope_placed ? "shield" : "miss") : s.hope || s.shield_earned ? "shield" : levelled || s.hope_placed ? "combo" : "hit", me.settings.sfx);
    haptic(ok ? 18 : [40, 40, 60], !me.settings.reduced_effects);
    if (ok && me.settings.sfx) speakText(round.answer);
    pendingOver.current = s.state.lives <= 0 || idx + 1 >= run.rounds.length;
    // sai thì dừng lâu hơn để kịp đọc đáp án đúng; chạm màn hình/Enter để sang câu ngay
    timer.current = setTimeout(advance, ok ? 1_000 : 2_400);
  }
  const skip = () => { if (picked !== null && !busy && performance.now() - answeredAt.current > 450) advance(); };
  useEffect(() => {
    if (picked === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" && performance.now() - answeredAt.current > 450) { e.preventDefault(); advance(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, advance]);

  const Stage = FLAT[game], info = GAME_INFO[game];
  const Stage3D = use3d ? SCENE[game] : null;
  const ok = !!round && picked === round.answer;
  const rank = result ? (result.correct >= (run?.rounds.length ?? 10) ? 3 : result.correct >= 7 ? 2 : result.correct >= 4 ? 1 : 0) : 0;
  const hopeProgress = state.combo % HOPE_EVERY;
  const mult = multiplierOf(state.combo);
  const nextAt = 2 * mult + 1, curAt = mult === 1 ? 1 : 2 * mult - 1;
  const comboPct = mult >= 4 ? 100 : Math.max(0, Math.min(100, ((state.combo - curAt) / (nextAt - curAt)) * 100));
  const reduced = !!me.settings.reduced_effects;
  const finalScore = useCountUp(result?.score ?? 0, !!result && !reduced);
  const accuracy = result && result.played > 0 ? Math.round((result.correct / result.played) * 100) : 0;
  const stageProps: StageProps | null = run && round ? { round, index: idx, total: run.rounds.length, picked, step, state, hopeArmed, onToggleHope: toggleHope, onPick: pick, unlimited: !!me.settings.unlimited_time, reduced, sfx: me.settings.sfx, equipped: me.equipped } : null;
  const feedback = picked === null || !round ? "" : ok
    ? `${t("game.correct")} +${step?.gained ?? 0}`
    : `${step?.shielded && !step?.hope_placed ? t("arcade.shield_saved") : picked === "" ? t("game.timeout") : t("game.wrong")} · ${round.answer} = ${round.meaning_vi}`;
  return (
    <main id="main" className={`arena arena-${game.toLowerCase()} ${hopeArmed ? "hope-on" : ""} ${mult >= 2 && phase === "play" && !result ? `heat-${mult - 1}` : ""}`}>
      <header className="arena-hud">
        <GameButton variant="alt" size="sm" className="arena-quit" onClick={onExit}><span aria-hidden>←</span><span className="lbl">{t("arcade.quit")}</span></GameButton>
        {run && !result && (
          <>
            <span className="arena-hearts" role="img" aria-label={t("arcade.lives", { n: state.lives })}>
              {Array.from({ length: run.lives }, (_, i) => <Art key={i} emoji={i < state.lives ? "❤️" : "🖤"} size={30} className={i === state.lives ? "heart-lost" : ""} />)}
              {state.shield && <Art emoji="🛡️" size={30} className="pop" />}
            </span>
            <span className="arena-hope-meter" title={t("arcade.hope_meter", { n: hopeProgress, max: HOPE_EVERY })} aria-label={t("arcade.hope_meter", { n: hopeProgress, max: HOPE_EVERY })}>
              <Art emoji="⭐" size={16} />{hopeProgress}/{HOPE_EVERY}
            </span>
            <button
              type="button"
              className={`hope-btn ${hopeArmed ? "armed" : ""}`}
              aria-pressed={hopeArmed}
              disabled={picked !== null || state.hope_tokens <= 0 || phase !== "play"}
              onClick={toggleHope}
            >
              <Art emoji="⭐" size={18} />
              <span className="lbl">{state.hope_tokens <= 0 && !hopeArmed ? t("arcade.hope_used") : hopeArmed ? t("arcade.hope_armed") : t("arcade.hope_place")}</span>
            </button>
            <span className="arena-score" key={state.score}>{t("arcade.score", { n: state.score, i: idx + 1, total: run.rounds.length })}</span>
          </>
        )}
        <h1 className="arena-title">{t(info.name)}</h1>
      </header>
      {run && !result && (
        <div className="arena-progress" aria-hidden>
          {run.rounds.map((r, i) => <span key={r.rid} className={`${i < idx ? (marks[i] === false ? "miss" : "done") : i === idx ? "now" : ""} ${r.kind === "GRAMMAR" ? "boss" : ""}`} />)}
        </div>
      )}

      {err && (
        <div role="alert" className="card inset flex flex-col gap-2 m-3">
          <p style={{ color: "var(--bad)" }}>{err}</p>
          <div className="flex flex-wrap gap-2">
            <GameButton loading={busy} onClick={() => void (run ? finish() : start())}>{t("common.retry")}</GameButton>
            <GameButton variant="alt" onClick={onExit}>{t("arcade.back")}</GameButton>
          </div>
        </div>
      )}
      {!run && !err && <div className="skeleton flex-1 m-3" role="status"><span className="sr-only">{t("common.loading")}</span></div>}

      {run && !result && phase !== "play" && (
        <div className="arena-stage">
          <div className={`arena-intro ${info.theme}`}>
            {phase === "intro" && first ? (
              <div className="intro-card">
                {want3d ? <img src={info.shot} alt="" className="intro-shot" width={640} height={400} /> : <Art emoji={info.art} size={88} className="bob" />}
                <h2>{t(info.name)}</h2>
                <ol aria-label={t("arcade.how_to")}>{(want3d ? info.rules : info.rules2d).map((k) => <li key={k}>{t(k)}</li>)}</ol>
                <GameButton variant="warn" size="lg" block onClick={beginCount}>{t("arcade.start")}</GameButton>
              </div>
            ) : phase === "count" ? (
              <div key={count} className={`count-num ${count === 0 ? "go" : ""}`} role="status" aria-live="assertive">{count === 0 ? t("arcade.go") : count}</div>
            ) : null}
          </div>
        </div>
      )}

      {stageProps && !result && phase === "play" && (
        <div className={`arena-stage ${picked !== null ? "waiting" : ""}`} onPointerDown={skip}>
          {state.combo >= 3 && (
            <div className="arena-combo" key={state.combo}>
              <b className={`x${mult}`}><Art emoji="🔥" size={22} />{t("arcade.combo", { n: state.combo, x: mult })}</b>
              <span aria-hidden><i style={{ width: `${comboPct}%` }} /></span>
              <small>{mult >= 4 ? t("arcade.combo_max") : t("arcade.combo_next", { n: nextAt - state.combo, x: mult + 1 })}</small>
            </div>
          )}
          {Stage3D
            ? <SceneBoundary fallback={<Stage {...stageProps} />}><Stage3D {...stageProps} onLost={() => setUse3d(false)} /></SceneBoundary>
            : <Stage {...stageProps} />}
          <p role="status" aria-live="assertive" className="arena-sr">{feedback}</p>
          {busy && <p className="arena-sr" role="status">{t("lesson.submitting")}</p>}
        </div>
      )}

      {result && (
        <div className="arena-result">
          <section className="card hero-card flex flex-col gap-3 text-center pop w-full max-w-xl m-auto">
            {rank > 0 && <Confetti />}
            <div className="flex justify-center items-end gap-2" role="img" aria-label={t("arcade.rank", { n: rank })}>
              {[1, 2, 3].map((i) => <Art key={i} emoji="⭐" size={i === 2 ? 96 : 72} className={i <= rank ? "star-in" : "star-off"} />)}
            </div>
            <p className="arena-final" aria-label={t("arcade.final_score", { n: result.score })}><span aria-hidden>{finalScore}</span></p>
            {result.score > record.current
              ? <p className="arena-record"><Art emoji="🏆" size={28} />{t("arcade.new_record")}</p>
              : record.current > 0 && <p className="res-goal">{t("arcade.beat_record", { n: record.current - result.score + 1, r: record.current })}</p>}
            <h2 className="text-xl font-black">{t("arcade.result", { c: result.correct, n: result.played })}</h2>
            <div className="res-stats">
              <div><b>{accuracy}%</b><small>{t("arcade.accuracy_label")}</small></div>
              <div><b>{result.best_combo}</b><small>{t("arcade.combo_label")}</small></div>
              <div><b>{result.correct}/{result.played}</b><small>{t("arcade.right_label")}</small></div>
            </div>
            <Rewards a={result} />
            {!result.rewarded && result.correct > 0 && <p className="text-sm" style={{ color: "var(--warn)" }}>{t("arcade.no_reward")}</p>}
            {result.missed.length > 0 && (
              <div className="text-left flex flex-col gap-2">
                <h3 className="font-bold">{t("arcade.missed")}</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {result.missed.map((w) => (
                    <li key={w.word_id}><button className="example" onClick={() => speakText(w.word)}><b lang="en">{w.word}</b> <span className="muted" lang="vi">— {w.meaning_vi}</span></button></li>
                  ))}
                </ul>
              </div>
            )}
            <GameButton variant="warn" size="lg" onClick={onAgain}>{t("arcade.again")}</GameButton>
            <GameButton variant="alt" onClick={onExit}>{t("arcade.back")}</GameButton>
          </section>
        </div>
      )}
      {levelUp && <LevelUpModal award={levelUp} maxLevel={me.level.max_level} titleOf={(l) => (l === me.level.level ? me.level.title : `Lv ${l}`)} onClose={() => setLevelUp(null)} />}
    </main>
  );
}
