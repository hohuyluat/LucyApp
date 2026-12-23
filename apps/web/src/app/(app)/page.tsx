"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { Hud } from "@/components/Hud";
import { Lesson, type StartData } from "@/components/lesson/Lesson";
import { useSession } from "@/components/SessionProvider";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { ViewToggle } from "@/components/three/ViewToggle";
import { ZoneMap, type ZoneInfo } from "@/components/ZoneMap";
import { GameButton } from "@/components/ui/GameButton";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";
import { Mascot } from "@/components/ui/Mascot";
import { markView3DFailed, useView3D } from "@/lib/view3d";

interface HomeRes {
  week: { date: string; dow: number; today: boolean; done: boolean }[];
  zones: ZoneInfo[];
  in_progress: { zone: string } | null;
  goal: { xp: number; target: number; coins: number; done: boolean };
}
// Three.js chỉ tải khi thật sự mở thị trấn 3D, không làm nặng lần mở đầu
const Town = dynamic(() => import("@/components/three/Town"), { ssr: false, loading: () => <div className="town-view skeleton" role="status"><span className="sr-only">{t("common.loading")}</span></div> });
// Giữ dữ liệu theo người dùng: quay lại tab Chơi hiện ngay, rồi mới làm mới ngầm
const homeCache = new Map<string, HomeRes>();

export default function Home() {
  const { me, refresh, setImmersive } = useSession();
  const [home, setHome] = useState<HomeRes | null>(() => homeCache.get(me.id) ?? null);
  const [lesson, setLesson] = useState<StartData | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const view = useView3D(me);

  const load = useCallback(async () => { try { const h = await api<HomeRes>("/api/home"); homeCache.set(me.id, h); setHome(h); setErr(""); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } }, [me.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setImmersive(!!lesson); return () => setImmersive(false); }, [lesson, setImmersive]);

  async function play(zone?: string) {
    setErr(""); setBusy(true);
    try { setLesson(await api<StartData>("/api/lessons/start", "POST", zone ? { zone } : {})); }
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
      {view.available && !empty && <ViewToggle on={view.on} />}
    </div>
  );
  const map = home && !empty && <ZoneMap zones={home.zones} busy={busy} myLevel={me.level.level} current={home.in_progress?.zone} onPick={(z) => void play(z)} />;
  const town = view.on && !empty;
  return (
    <main id="main" className="page max-w-6xl lg:p-8 flex flex-col gap-4">
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err} <button className="underline" onClick={() => void load()}>{t("common.retry")}</button></p>}
      {town && (
        <div>
          {heading}
          {home
            ? <SceneBoundary fallback={map} onFail={markView3DFailed}><Town zones={home.zones} busy={busy} myLevel={me.level.level} current={home.in_progress?.zone} equipped={me.equipped} onPick={(z) => void play(z)} /></SceneBoundary>
            : !err && <div className="town-view skeleton" role="status" aria-busy="true"><span className="sr-only">{t("common.loading")}</span></div>}
        </div>
      )}
      <div className={town ? "" : "grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start"}>
        <div className={town ? "grid gap-4 lg:grid-cols-2 items-start" : "flex flex-col gap-4 lg:sticky lg:top-8"}>
          <Hud me={me} />
          {!empty && (
            <div className={`hero-play ${town ? "order-first" : ""}`}>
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
          {me.flags.arcade_enabled && (
            <Link href="/arcade" className="nav-item card monster-theme !text-left">
              <Art emoji="🐉" size={56} />
              <span className="flex-1 min-w-0"><span className="block text-lg" style={{ color: "var(--ink)" }}>{t("arcade.home_title")}</span><span className="block text-sm font-normal muted">{t("arcade.home_desc")}</span></span>
              <Art emoji="🚀" size={44} />
            </Link>
          )}
        </div>
        {!town && <section aria-labelledby="zones-h" className="min-w-0">
          {heading}
          {home === null && !err && <div className="zone-list" role="status" aria-busy="true"><span className="sr-only">{t("common.loading")}</span>{[0, 1, 2].map((i) => <div key={i} className="skeleton h-[88px]" />)}</div>}
          {empty && <div className="card text-center">{t("home.empty")}</div>}
          {map}
        </section>}
      </div>
    </main>
  );
}
