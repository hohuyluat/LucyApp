"use client";
import { Art } from "@/components/ui/Art";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface LB { top: { rank: number; display_name: string; level: number; total_xp: number }[]; me: { rank: number | null; total_xp: number } }

/** US-7.6 (tùy chọn, sau cờ leaderboard_enabled): Top 50 theo XP; chỉ tên hiển thị. */
export default function LeaderboardPage() {
  const [d, setD] = useState<LB | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<LB>("/api/leaderboard").then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))); }, []);
  if (err) return <main id="main" className="p-6 text-center" role="alert">{err}</main>;
  if (!d) return <main id="main" className="p-6 text-center" role="status">{t("common.loading")}</main>;
  return (
    <main id="main" className="page max-w-3xl lg:p-8 flex flex-col gap-3">
      <h1 className="text-xl font-extrabold flex items-center gap-2"><Art emoji="🏆" size={28} />{t("nav.leaderboard")}</h1>
      <p className="card inset">{t("leaderboard.me", { rank: d.me.rank ?? "—", xp: d.me.total_xp })}</p>
      <ol className="flex flex-col gap-2">
        {d.top.map((r) => <li key={r.rank} className="card flex gap-3 items-center"><b style={{ width: 32 }}>{r.rank}</b><span className="flex-1 truncate">{r.display_name}</span><span className="pill">Lv {r.level}</span><span className="muted text-sm">{r.total_xp} XP</span></li>)}
      </ol>
    </main>
  );
}
