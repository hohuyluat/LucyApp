"use client";
import { t } from "@/i18n";
import { Art } from "@/components/ui/Art";
import { Pop } from "./fx";
import type { StageProps } from "./types";
import type { Quest } from "./useQuest";

/** Lớp chữ nổi trên sân: đồng hồ, bảng đề, lời khen, khiên/sao. Dùng chung cho mọi game chọn đáp án, cả 2D và 3D. `bossKey` = nhãn câu ngữ pháp. */
export function StageOverlay({ p, g, bossKey, finaleKey = bossKey, miss = 0 }: { p: StageProps; g: Quest; bossKey: string; finaleKey?: string; miss?: number }) {
  const { round, step, unlimited } = p, { boss, finale, done, hit, speedTier } = g;
  const cheer = done && hit ? (step?.speed_bonus === 50 ? t("arcade.perfect") : step?.speed_bonus ? t("arcade.great") : t("arcade.nice")) : "";
  return (
    <>
      {!unlimited && <span className="arena-timer" aria-hidden title={t("arcade.time_bar")}><i /></span>}
      {!unlimited && !done && speedTier > 0 && <span className="arena-speed" aria-hidden style={{ top: "1rem" }}>⚡ +{speedTier}</span>}
      <div className={`eg-sign ${done ? (hit ? "good" : "bad") : ""}`} key={`sign-${round.rid}`}>
        {boss && <span className="monster-boss">{t(finale ? finaleKey : bossKey)}</span>}
        <span lang={boss ? "en" : "vi"}>{round.prompt}</span>
        {done && <span className="ans" lang="en">{hit ? `✓ ${round.answer}` : t("arcade.right_answer", { w: round.answer })}{!hit && <span className="tap" lang="vi">{t("arcade.skip")} ›</span>}</span>}
      </div>
      {cheer && <span className="eg-cheer" key={`c${round.rid}`}><Pop tone={step?.speed_bonus ? "cyan" : "good"}>{cheer}</Pop></span>}
      {miss > 0 && !done && <span className="eg-cheer" key={`m${miss}`}><Pop tone="bad">{t("arcade.miss_shot")}</Pop></span>}
      {step?.shield_earned && <p className="mh-banner"><Art emoji="🛡️" size={36} />{t("arcade.shield_earned")}</p>}
      {step?.hope && <p className="mh-banner hope"><Art emoji="⭐" size={36} />{t("arcade.hope_healed")}</p>}
    </>
  );
}

/** Nút đáp án + quyền năng: HTML thật để dùng được bằng bàn phím và trình đọc màn hình ở mọi game. */
export function StageControls({ p, g, choose, label, hint, on = -1 }: { p: StageProps; g: Quest; choose: (i: number) => void; label: string; hint: string; on?: number }) {
  const { round, picked, unlimited } = p, { done, hidden, freezes, halves, frozen, freeze, half } = g;
  return (
    <div className="mh-controls">
      <div className={round.options.length === 3 ? "sr-lanes" : "mh-spells"} role="group" aria-label={label}>
        {round.options.map((o, i) => (
          <button key={o} className={`spell-btn s${i} ${done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : hidden.includes(o) ? "gone" : on === i ? "on" : ""}`} disabled={done || hidden.includes(o)} onClick={() => choose(i)}>
            <kbd aria-hidden>{i + 1}</kbd><span lang="en">{o}</span>
          </button>
        ))}
      </div>
      <div className="mh-powers">
        {!unlimited && <button className="power-btn" disabled={freezes === 0 || done || frozen} onClick={freeze}><Art emoji="❄️" size={24} />{t("arcade.freeze", { n: freezes })}</button>}
        <button className="power-btn" disabled={halves === 0 || done || hidden.length > 0} onClick={half}><Art emoji="✨" size={24} />{t("arcade.fifty", { n: halves })}</button>
      </div>
      <p className="text-xs muted text-center hint-long">{hint}</p>
    </div>
  );
}
