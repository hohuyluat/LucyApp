"use client";
import { t } from "@/i18n";
import type { LifeResult } from "@/lib/life";
import { Art } from "@/components/ui/Art";

/** Kết quả một lượt nói chuyện hoặc làm đề: số câu đúng và phần thưởng server đã cộng. */
export function Reward({ r }: { r: LifeResult }) {
  return (
    <div className="life-reward" role="status">
      <Art emoji={r.correct === r.total ? "🏆" : r.correct * 2 >= r.total ? "⭐" : "💪"} size={52} />
      <div className="min-w-0">
        <p className="font-black text-lg">{t("life.score", { a: r.correct, b: r.total })}</p>
        <p className="font-bold">{r.rewarded ? t("life.earned", { xp: r.xp_gained, coins: r.coins_gained }) : t(r.correct === 0 ? "life.none_right" : "life.no_reward")}</p>
        {r.bonus_xp > 0 && <p className="text-sm muted">{t("life.happy_bonus", { n: r.bonus_xp })}</p>}
      </div>
    </div>
  );
}
