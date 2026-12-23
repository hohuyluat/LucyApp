"use client";
import { t } from "@/i18n";
import type { Me } from "@/lib/api";
import { Art } from "./ui/Art";
import { Mascot } from "./ui/Mascot";

/** Thẻ người chơi gọn: avatar, tên + hạng, level, thanh XP và các chỉ số chính (chuỗi ngày, khiên, Xu). */
export function Hud({ me }: { me: Me }) {
  const L = me.level;
  return (
    <header className="card hero-card flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="shrink-0 rounded-full p-1" style={{ background: "linear-gradient(135deg, var(--warn), var(--primary), var(--info))" }}>
          <div className="rounded-full flex items-center justify-center" style={{ background: "var(--bg-2)", width: 64, height: 64 }}><Mascot mood="idle" size={56} items={me.equipped} /></div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl font-black truncate">{me.display_name}</div>
          <div className="text-sm muted">{t("hud.rank")}: <b style={{ color: "var(--warn)" }}>{L.title}</b></div>
        </div>
        <span className="pill text-lg" style={{ background: "linear-gradient(180deg, #7d5cff, #5a36e0)", color: "#fff" }}>Lv {L.level}{L.isMax ? ` · ${t("hud.max")}` : ""}</span>
      </div>
      <div>
        <div className="flex justify-between text-sm mb-1"><b className="flex items-center gap-1"><Art emoji="⭐" size={18} />XP</b><span className="muted">{L.isMax ? t("hud.peak") : `${L.xpInLevel}/${L.xpForNext} XP`}</span></div>
        <div className="bar" role="progressbar" aria-valuenow={Math.round(L.ratio * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t("hud.level_progress")}><i style={{ width: `${Math.round(L.ratio * 100)}%` }} /></div>
      </div>
      <div className="flex gap-2 flex-wrap">
        <span className="pill" title={t("hud.streak")} aria-label={t("hud.streak_n", { n: me.streak.current })}><Art emoji="🔥" size={22} />{me.streak.current}</span>
        {me.streak.shields > 0 && <span className="pill" title={t("hud.shields")} aria-label={t("hud.shields_n", { n: me.streak.shields })}><Art emoji="🛡️" size={22} />{me.streak.shields}</span>}
        <span className="pill" title={t("common.coins")} aria-label={t("hud.coins_n", { n: me.wallet.coins })}><Art emoji="🪙" size={22} />{me.wallet.coins}</span>
      </div>
    </header>
  );
}
