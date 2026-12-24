"use client";
import { useRef } from "react";
import { t } from "@/i18n";
import { ARCADE_SPEC } from "@lucy/game-engine";
import { Art } from "@/components/ui/Art";
import { Mascot } from "@/components/ui/Mascot";
import { StageControls, StageOverlay } from "./StageHud";
import type { StageProps } from "./types";
import { useChoiceKeys, useQuest } from "./useQuest";

/** Bản 2D nhẹ của Giao hàng và Leo cây đậu (máy không có WebGL, giảm hiệu ứng): Lucy đi dần tới đích theo số câu đúng. Luật và nút giống bản 3D. */
export function QuickPick({ kind, ...p }: StageProps & { kind: "DELIVERY" | "BEANSTALK" }) {
  const box = useRef<HTMLDivElement>(null), ship = kind === "DELIVERY";
  const g = useQuest(p, {
    ms: (boss, index) => (boss ? 24_000 : Math.max(9_000, 16_000 - index * 600)), pace: ARCADE_SPEC[kind].pace,
    tick: () => box.current?.style.setProperty("--p", p.unlimited ? "0" : String(g.progress.current)),
  });
  const choose = (i: number) => { if (!g.done && !g.hidden.includes(p.round.options[i]!)) p.onPick(p.round.options[i]!); };
  useChoiceKeys(p, g, choose);
  const at = Math.min(100, (p.state.correct / p.total) * 100);
  return (
    <div className="egs">
      <div ref={box} className={`eg-field qp ${ship ? "qp-ship" : "qp-climb"} ${g.done && !g.hit ? "shake" : ""} ${g.done && g.hit ? "flash" : ""}`}>
        <StageOverlay p={p} g={g} bossKey={ship ? "arcade.ship_boss" : "arcade.climb_boss"} />
        <div className="qp-way" aria-hidden><i style={{ ["--at" as string]: `${at}%` }}>{ship ? <Art emoji="🚚" size={84} /> : <Mascot mood={g.done ? (g.hit ? "cheer" : "sad") : "idle"} size={88} items={p.equipped} />}</i><b><Art emoji={ship ? "🏠" : "👑"} size={72} /></b></div>
      </div>
      <StageControls p={p} g={g} choose={choose} label={t(ship ? "arcade.ship_pick" : "arcade.climb_pick")} hint={t("arcade.quick_hint")} />
    </div>
  );
}
