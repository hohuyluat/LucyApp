"use client";
import type { RefObject } from "react";
import { t } from "@/i18n";
import { Art } from "@/components/ui/Art";
import type { StageProps } from "./types";
import { NITRO_MAX, type Runner } from "./useRunner";

/** Lớp chữ nằm trên khung cảnh (2D lẫn 3D): đề bài, thanh thời gian, thưởng tốc độ, nitro, điểm vừa được, khiên/hồi mạng. */
export function RunnerOverlay({ p, run, track }: { p: StageProps; run: Runner; track: RefObject<HTMLElement | null> }) {
  const { round, step, unlimited } = p;
  const { done, ok, boss, nitro, speedTier } = run;
  return (
    <>
      {!unlimited && <span className="rn-track" aria-hidden title={t("arcade.time_bar")}><i ref={track} /><b /></span>}
      <div className={`rn-prompt ${boss ? "grammar" : ""} ${done ? (ok ? "good" : "bad") : ""}`} key={`prompt-${round.rid}`}>
        {boss && <span className="monster-boss">{t("arcade.gate_grammar")}</span>}
        <span lang={boss ? "en" : "vi"}>{round.prompt}</span>
        {done && <span className="ans" lang="en">{ok ? `✓ ${round.answer}` : t("arcade.right_answer", { w: round.answer })}{!ok && <span className="tap" lang="vi">{t("arcade.skip")} ›</span>}</span>}
      </div>
      {!unlimited && !done && speedTier > 0 && <span className="arena-speed" aria-hidden style={{ top: "1rem" }}>⚡ +{speedTier}</span>}
      {!unlimited && <div className="rn-nitro" role="img" aria-label={t("arcade.nitro", { n: nitro, max: NITRO_MAX })}>{Array.from({ length: NITRO_MAX }, (_, i) => <span key={i} className={i < nitro ? "on" : ""} />)}<b aria-hidden>NITRO</b></div>}
      {done && ok && <b className="eg-gain" aria-hidden>+{step?.gained}{step?.speed_bonus ? <small className="speed-tag"> ⚡+{step.speed_bonus}</small> : null}{step?.hope_placed ? <small className="hope-tag"> ×2</small> : null}</b>}
      {step?.shield_earned && <p className="mh-banner"><Art emoji="🛡️" size={36} />{t("arcade.shield_earned")}</p>}
      {step?.hope && <p className="mh-banner hope"><Art emoji="⭐" size={36} />{t("arcade.hope_healed")}</p>}
    </>
  );
}

/** Nút chọn cổng + nhảy/tăng tốc: HTML thật để dùng được bằng bàn phím và trình đọc màn hình ở cả hai bản. */
export function RunnerControls({ p, run, hint }: { p: StageProps; run: Runner; hint: string }) {
  const { round, picked, unlimited } = p;
  const { done, lane, hint: struck, choose, jump, boost } = run;
  return (
    <div className="sr-controls">
      <div className="sr-lanes" role="group" aria-label={t("arcade.lanes")}>
        {round.options.map((o, i) => (
          <button key={o} className={`spell-btn s${i} ${done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : lane === i && !unlimited ? "on" : ""} ${struck === o && !done ? "struck" : ""}`} aria-pressed={lane === i} disabled={done} onClick={() => choose(i)}><span lang="en">{o}</span></button>
        ))}
      </div>
      {!unlimited && (
        <div className="mh-powers">
          <button type="button" className="power-btn" disabled={done} onClick={jump}><Art emoji="⬆" size={22} />{t("arcade.jump")}</button>
          <button type="button" className="power-btn" disabled={done} onClick={boost}><Art emoji="⚡" size={22} />{t("arcade.boost")}</button>
        </div>
      )}
      <p className="text-xs muted text-center hint-long">{unlimited ? t("arcade.runner_hint_calm") : hint}</p>
    </div>
  );
}
