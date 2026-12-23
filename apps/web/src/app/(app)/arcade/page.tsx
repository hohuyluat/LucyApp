"use client";
import { useCallback, useEffect, useState } from "react";
import type { ArcadeGame } from "@lucy/game-engine";
import { ARCADE_PACKS } from "@lucy/schemas";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/components/SessionProvider";
import { ArcadeSession } from "@/components/arcade/ArcadeSession";
import { ViewToggle } from "@/components/three/ViewToggle";
import { useView3D } from "@/lib/view3d";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";

type Pack = (typeof ARCADE_PACKS)[number];
interface TopicInfo { id: string; name_vi: string; words: number }
interface Info {
  rewarded_left: number;
  rewarded_per_day: number;
  best: Record<ArcadeGame, number>;
  topics: TopicInfo[];
  packs: Record<Pack, number>;
}
const MIN_WORDS = 4;
const PACK_LABELS: Record<Pack, string> = {
  MIX: "arcade.pack_MIX",
  EASY: "arcade.pack_EASY",
  MEDIUM: "arcade.pack_MEDIUM",
  HARD: "arcade.pack_HARD",
};
const GAMES: { id: ArcadeGame; art: string; name: string; desc: string; play: string }[] = [
  { id: "MONSTER", art: "🐉", name: "arcade.monster_name", desc: "arcade.monster_desc", play: "arcade.monster_play" },
  { id: "RUNNER", art: "🚀", name: "arcade.runner_name", desc: "arcade.runner_desc", play: "arcade.runner_play" },
];

export default function ArcadePage() {
  const { me, refresh, setImmersive } = useSession();
  const [playing, setPlaying] = useState<{ game: ArcadeGame; n: number; difficulty: Pack; zone: string } | null>(null);
  const [difficulty, setDifficulty] = useState<Pack>("MIX");
  const [zone, setZone] = useState<string>("ALL");
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const view = useView3D(me);
  const load = useCallback(() => api<Info>("/api/arcade").then((d) => {
    setInfo(d);
    setErr("");
    setDifficulty((cur) => (d.packs[cur] >= MIN_WORDS ? cur : "MIX"));
    setZone((cur) => (d.topics.some((tp) => tp.id === cur && tp.words >= MIN_WORDS) ? cur : "ALL"));
  }).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))), []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setImmersive(!!playing); return () => setImmersive(false); }, [playing, setImmersive]);

  if (playing) {
    return (
      <ArcadeSession
        key={`${playing.game}-${playing.n}`}
        game={playing.game}
        difficulty={playing.difficulty}
        zone={playing.zone}
        me={me}
        best={info?.best[playing.game] ?? 0}
        onMe={refresh}
        onAgain={() => { void load(); setPlaying({ ...playing, n: playing.n + 1 }); }}
        onExit={() => { setPlaying(null); void load(); }}
      />
    );
  }
  return (
    <main id="main" className="page max-w-5xl lg:p-8 flex flex-col gap-4">
      <h1 className="page-title"><Art emoji="🕹️" size={40} />{t("arcade.title")}</h1>
      <p className="muted">{t("arcade.intro")}</p>
      {info && <p className="pill self-start text-sm"><Art emoji="🎁" size={20} />{t("arcade.rewarded_left", { n: info.rewarded_left, total: info.rewarded_per_day })}</p>}
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      {info && (
        <section className="card flex flex-col gap-4" aria-label={t("arcade.pack_label")}>
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide muted">{t("arcade.pack_label")}</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("arcade.pack_label")}>
              {(["MIX", "EASY", "MEDIUM", "HARD"] as const).map((p) => {
                const count = info.packs[p] ?? 0;
                const disabled = count < MIN_WORDS;
                const active = difficulty === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() => setDifficulty(p)}
                    className={`arcade-chip ${active ? "on" : ""}`}
                  >
                    <span>{t(PACK_LABELS[p])}</span>
                    <span className="text-xs opacity-75">({t("arcade.words_n", { n: count })})</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide muted">{t("arcade.topic_label")}</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("arcade.topic_label")}>
              {info.topics.map((tp) => {
                const disabled = tp.words < MIN_WORDS;
                const active = zone === tp.id;
                return (
                  <button
                    key={tp.id}
                    type="button"
                    aria-pressed={active}
                    disabled={disabled}
                    onClick={() => setZone(tp.id)}
                    className={`arcade-chip ${active ? "on" : ""}`}
                  >
                    <span>{tp.name_vi}</span>
                    <span className="text-xs opacity-75">({tp.words})</span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-xs muted">{t("arcade.mode_hint")}</p>
        </section>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {GAMES.map((g) => (
          <section key={g.id} className={`card arcade-card ${g.id === "MONSTER" ? "monster-theme" : "runner-theme"} flex flex-col gap-3 text-center items-center`} aria-labelledby={`g-${g.id}`}>
            <div className="stage-art w-full"><div className="bob"><Art emoji={g.art} size={160} /></div></div>
            <h2 id={`g-${g.id}`} className="text-2xl font-black">{t(g.name)}</h2>
            <p className="muted text-sm flex-1">{t(g.desc)}</p>
            {info && <span className="pill text-sm"><Art emoji="🏆" size={18} />{t("arcade.best", { n: info.best[g.id] })}</span>}
            {g.id === "RUNNER" && view.available && <ViewToggle on={view.on} />}
            <GameButton variant="warn" size="lg" block onClick={() => setPlaying({ game: g.id, n: 0, difficulty, zone })}>{t(g.play)}</GameButton>
          </section>
        ))}
      </div>
    </main>
  );
}
