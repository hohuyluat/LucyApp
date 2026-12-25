"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Me, type Study } from "@/lib/api";
import { Hud } from "@/components/Hud";
import { LifeHome } from "@/components/life/LifeHome";
import { Lesson, type StartData } from "@/components/lesson/Lesson";
import { useSession } from "@/components/SessionProvider";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { ZoneMap, type ZoneInfo } from "@/components/ZoneMap";
import { StudyPlan } from "@/components/StudyPlan";
import { GameButton } from "@/components/ui/GameButton";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";
import { Mascot } from "@/components/ui/Mascot";
import { useStage } from "@/components/three/Backdrop";
import { markView3DFailed, setViewPref, useView3D } from "@/lib/view3d";

interface HomeRes {
  week: { date: string; dow: number; today: boolean; done: boolean }[];
  zones: ZoneInfo[];
  in_progress: { zone: string } | null;
  goal: { xp: number; target: number; coins: number; done: boolean };
  study: Study;
}
// Three.js chỉ tải khi thật sự mở thị trấn 3D, không làm nặng lần mở đầu
const Town = dynamic(() => import("@/components/three/Town"), { ssr: false, loading: () => <TownLoading /> });
const TownLoading = () => <div className="town-view skeleton" role="status" aria-busy="true"><p className="town-toast">{t("world.loading")}</p></div>;
// Giữ dữ liệu theo người dùng: quay lại tab Chơi hiện ngay, rồi mới làm mới ngầm
const homeCache = new Map<string, HomeRes>();

export default function Home() {
  const { me, refresh, setImmersive } = useSession();
  const [home, setHome] = useState<HomeRes | null>(() => homeCache.get(me.id) ?? null);
  const [lesson, setLesson] = useState<StartData | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const view = useView3D(me), router = useRouter();
  useStage();

  const load = useCallback(async () => { try { const h = await api<HomeRes>("/api/home"); homeCache.set(me.id, h); setHome(h); setErr(""); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } }, [me.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setImmersive(!!lesson); return () => setImmersive(false); }, [lesson, setImmersive]);

  async function play() {
    setErr(""); setBusy(true);
    try { setLesson(await api<StartData>("/api/lessons/start", "POST", {})); }
    catch (e) { setErr(e instanceof ApiError ? (e.code === "NO_LESSON" ? t("home.no_lesson") : e.message) : t("common.network_error")); }
    finally { setBusy(false); }
  }
  if (lesson) return <Lesson data={lesson} me={me} onMe={refresh} onExit={() => { setLesson(null); void refresh(); void load(); }} />;

  const empty = home && home.zones.every((z) => z.lesson_count === 0);
  const goal = home?.goal;
  const pct = goal && goal.target ? Math.min(100, Math.round((goal.xp / goal.target) * 100)) : 0;
  const heading = (
    <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
      <h2 id="zones-h" className="page-title !text-xl"><Art emoji="🗺️" size={30} />{t("home.pick_zone")}</h2>
      {view.available && !view.on && !empty && <GameButton size="sm" variant="purple" onClick={() => setViewPref("3d")}><Art emoji="🌍" size={22} />{t("world.to_3d")}</GameButton>}
    </div>
  );
  const map = home && !empty && <ZoneMap zones={home.zones} busy={busy} myLevel={me.level.level} current={home.in_progress?.zone} onPick={(z) => router.push(`/zone/${z}`)} />;
  // bỏ lỡ nhiều từ thì nút Ôn đứng trước (đổi thứ tự thật, không đảo bằng CSS, để phím Tab đi đúng như mắt thấy)
  const behind = !!home?.study.behind;
  const playBtn = <GameButton variant={behind ? "alt" : "warn"} size="lg" className="town-play" loading={busy} onClick={() => play()}><Icon name="play" size={24} fill stroke={1} /><span>{home?.in_progress ? t("home.continue") : t("home.play_random")}</span></GameButton>;
  const reviewBtn = !!home?.study.due && <Link href="/review" className={`btn3d lg town-play ${behind ? "warn" : "purple"}`}><Art emoji="🧠" size={24} /><span>{t("review.cta", { n: home.study.due })}</span></Link>;
  if (view.on && !empty) return (
    <main id="main" className="absolute inset-0">
      {err && <p role="alert" className="town-err">{err} <button className="underline min-h-[44px]" onClick={() => void load()}>{t("common.retry")}</button></p>}
      {home ? (
        <SceneBoundary fallback={map} onFail={markView3DFailed}>
          <Town zones={home.zones} busy={busy} current={home.in_progress?.zone} equipped={me.equipped} streak={me.streak.current} arcade={me.flags.arcade_enabled} shop={me.flags.shop_enabled} sfx={me.settings.sfx}
            top={<PlayerCard me={me} study={home.study} goal={home.goal} pct={pct} week={home.week} />}
            action={<div className="town-acts">{behind ? <>{reviewBtn}{playBtn}</> : <>{playBtn}{reviewBtn}</>}</div>} />
        </SceneBoundary>
      ) : !err && <TownLoading />}
    </main>
  );
  return (
    <main id="main" className="page max-w-6xl lg:p-8 flex flex-col gap-4">
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err} <button className="underline" onClick={() => void load()}>{t("common.retry")}</button></p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start">
        <div className="flex flex-col gap-4 lg:sticky lg:top-8">
          <Hud me={me} />
          {!empty && (
            <div className="hero-play">
              <div className="hidden sm:block bob"><Mascot mood="cheer" size={84} /></div>
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <p className="font-extrabold text-lg leading-tight">{t("home.hello", { name: me.display_name })}</p>
                <GameButton variant="warn" size="lg" block className="play-btn" loading={busy} onClick={() => play()}>
                  <Icon name="play" size={26} fill stroke={1} />
                  <span>{home?.in_progress ? t("home.continue") : t("home.play_random")}</span>
                </GameButton>
              </div>
            </div>
          )}
          {home && !empty && <section className="card" aria-labelledby="plan-h"><h2 id="plan-h" className="font-extrabold mb-2">{t("review.plan_title")}</h2><StudyPlan study={home.study} /></section>}
          {goal && goal.target > 0 && (
            <section className="card flex items-center gap-4" aria-label={t("home.goal_title")}>
              <div className="goal-ring" style={{ ["--p" as string]: pct }}><Art emoji={goal.done ? "🏆" : "⭐"} size={34} /></div>
              <div className="min-w-0 flex-1">
                <h2 className="font-extrabold">{t("home.goal_title")}</h2>
                <div className="text-sm muted">{t("lesson.goal_progress", { a: Math.min(goal.xp, goal.target), b: goal.target })}</div>
                <div className="text-sm font-bold" style={{ color: goal.done ? "var(--brand)" : "var(--warn)" }}>{goal.done ? t("home.goal_done") : t("home.goal_left", { n: goal.target - goal.xp, c: goal.coins })}</div>
              </div>
            </section>
          )}
          {home && (
            <section className="card" aria-label={t("home.week_title")}>
              <div className="flex items-center justify-between mb-3"><h2 className="font-extrabold">{t("home.week_title")}</h2><span className="pill text-sm"><Art emoji="🔥" size={20} />{t("home.streak_n", { n: me.streak.current })}</span></div>
              <ol className="week">
                {home.week.map((d) => (
                  <li key={d.date} className={`week-day ${d.done ? "done" : ""} ${d.today ? "today" : ""}`}>
                    <span className="week-dot">{d.done && <Icon name="check" size={18} stroke={4} />}</span>
                    <span>{t(`home.day_${d.dow}`)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {me.flags.exam_enabled && (
            <Link href="/exam" className="nav-item card !text-left">
              <Art emoji="📋" size={56} />
              <span className="flex-1 min-w-0"><span className="block text-lg" style={{ color: "var(--ink)" }}>{t("home.exam_title")}</span><span className="block text-sm font-normal muted">{t("home.exam_desc")}</span></span>
            </Link>
          )}
          {me.flags.arcade_enabled && (
            <Link href="/arcade" className="nav-item card monster-theme !text-left">
              <Art emoji="🐉" size={56} />
              <span className="flex-1 min-w-0"><span className="block text-lg" style={{ color: "var(--ink)" }}>{t("arcade.home_title")}</span><span className="block text-sm font-normal muted">{t("arcade.home_desc")}</span></span>
              <Art emoji="🚀" size={44} />
            </Link>
          )}
        </div>
        <section aria-labelledby="zones-h" className="min-w-0">
          {heading}
          {home === null && !err && <div className="zone-list" role="status" aria-busy="true"><span className="sr-only">{t("common.loading")}</span>{[0, 1, 2].map((i) => <div key={i} className="skeleton h-[88px]" />)}</div>}
          {empty && <div className="card text-center">{t("home.empty")}</div>}
          {map}
          <div className="mt-4"><LifeHome /></div>
        </section>
      </div>
    </main>
  );
}

/** Thẻ người chơi nổi trên thế giới 3D: level, XP, chuỗi ngày, Xu; bấm mũi tên để xem mục tiêu và tuần này. */
function PlayerCard({ me, study, goal, pct, week }: { me: Me; study: Study; goal: HomeRes["goal"]; pct: number; week: HomeRes["week"] }) {
  const [more, setMore] = useState(false);
  const L = me.level;
  return (
    <header className="town-top">
      <div className="town-card">
        <div className="flex items-center gap-2">
          <span className="town-lv">Lv {L.level}</span>
          <div className="min-w-0 flex-1">
            <div className="font-black truncate leading-tight">{me.display_name}</div>
            <div className="bar !h-2.5 mt-1" role="progressbar" aria-valuenow={Math.round(L.ratio * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t("hud.level_progress")}><i style={{ width: `${Math.round(L.ratio * 100)}%` }} /></div>
          </div>
          <button className="town-more" aria-expanded={more} aria-controls="town-today" aria-label={t("world.today")} onClick={() => setMore(!more)}><Icon name="right" size={18} className={more ? "-rotate-90" : "rotate-90"} /></button>
        </div>
        {more && (
          <div id="town-today" className="flex flex-col gap-3 pt-3">
            <div className="text-sm muted">{t("hud.rank")}: <b style={{ color: "var(--warn)" }}>{L.title}</b> · {L.isMax ? t("hud.peak") : `${L.xpInLevel}/${L.xpForNext} XP`}</div>
            <StudyPlan study={study} />
            {goal.target > 0 && (
              <div className="flex items-center gap-3">
                <div className="goal-ring" style={{ ["--p" as string]: pct }}><Art emoji={goal.done ? "🏆" : "⭐"} size={30} /></div>
                <div className="min-w-0"><h2 className="font-extrabold text-sm">{t("home.goal_title")}</h2><div className="text-sm muted">{t("lesson.goal_progress", { a: Math.min(goal.xp, goal.target), b: goal.target })}</div><div className="text-sm font-bold" style={{ color: goal.done ? "var(--brand)" : "var(--warn)" }}>{goal.done ? t("home.goal_done") : t("home.goal_left", { n: goal.target - goal.xp, c: goal.coins })}</div></div>
              </div>
            )}
            <ol className="week" aria-label={t("home.week_title")}>
              {week.map((d) => <li key={d.date} className={`week-day ${d.done ? "done" : ""} ${d.today ? "today" : ""}`}><span className="week-dot">{d.done && <Icon name="check" size={16} stroke={4} />}</span><span>{t(`home.day_${d.dow}`)}</span></li>)}
            </ol>
          </div>
        )}
      </div>
      <div className="town-stats">
        <span className="pill" role="img" aria-label={t("hud.streak_n", { n: me.streak.current })}><Art emoji="🔥" size={22} />{me.streak.current}</span>
        {me.streak.shields > 0 && <span className="pill" role="img" aria-label={t("hud.shields_n", { n: me.streak.shields })}><Art emoji="🛡️" size={22} />{me.streak.shields}</span>}
        <span className="pill" role="img" aria-label={t("hud.coins_n", { n: me.wallet.coins })}><Art emoji="🪙" size={22} />{me.wallet.coins}</span>
      </div>
    </header>
  );
}
