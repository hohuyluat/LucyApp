"use client";
import { Art } from "@/components/ui/Art";
import { t } from "@/i18n";
import type { Award } from "@/lib/api";
import { GameButton } from "./ui/GameButton";
import { Confetti, Modal } from "./ui/Modal";
import { Mascot } from "./ui/Mascot";

/** US-7.4: chúc mừng lên level + quà (Xu, vật phẩm; vật phẩm trùng → quy Xu). Gộp khi lên nhiều level một lúc. */
export function LevelUpModal({ award, maxLevel, titleOf, onClose }: { award: Award; maxLevel: number; titleOf: (lv: number) => string; onClose: () => void }) {
  const reachedMax = award.level_after >= maxLevel;
  return (
    <Modal title={t("levelup.title")} onClose={onClose} dismissible={false}>
      <Confetti />
      <div className="text-center flex flex-col gap-2 items-center">
        <Mascot mood="cheer" size={96} />
        <h2 className="text-2xl font-black text-[var(--primary-dark)]">{reachedMax ? t("levelup.max") : t("levelup.title")}</h2>
        <p className="text-lg">Lv {award.level_before} → <b className="text-[var(--pink-dark)]">Lv {award.level_after}</b> · {titleOf(award.level_after)}</p>
        <ul className="w-full flex flex-col gap-2 text-left">
          {award.gifts.map((g) => (
            <li key={g.level} className="card inset">
              <b>Lv {g.level}</b>: +{g.coins} {t("common.coins")}
              {g.items.map((it) => <div key={it.sku} className="text-sm flex items-center gap-1"><Art emoji="🎁" size={18} />{it.sku}{it.granted === 0 ? ` — ${t("levelup.duplicate", { n: it.refund_coins })}` : ""}</div>)}
            </li>
          ))}
        </ul>
        <GameButton block variant="warn" onClick={onClose}>{t("levelup.continue")}</GameButton>
      </div>
    </Modal>
  );
}
