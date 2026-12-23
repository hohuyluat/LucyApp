"use client";
import { useRef } from "react";
import { t } from "@/i18n";
import { Art } from "@/components/ui/Art";
import { Mascot } from "@/components/ui/Mascot";
import { Pop } from "./fx";
import { RunnerControls, RunnerOverlay } from "./RunnerHud";
import type { StageProps } from "./types";
import { LANE_TINT, sceneOf, useRunner } from "./useRunner";

const HERO_X = 20; // % chiều ngang nơi Lucy đứng
const GATE_SPAN = 70; // quãng đường (% ngang) cổng chạy từ mép phải tới Lucy
const laneBase = (i: number) => 58 + i * 16; // % chiều cao: chân nhân vật/cổng/chướng ngại cùng đứng trên vạch này
const gateX = (z: number) => HERO_X + z * GATE_SPAN;

/**
 * Vượt chướng ngại: nhìn ngang, đường 3 làn chạy từ phải sang trái. Lucy tự chạy; VUỐT lên/xuống (hoặc ↑ ↓) đổi làn,
 * CHẠM (hoặc Space) để nhảy qua đá & khúc gỗ, hứng sao nạp Nitro. Cuối đường là 3 cổng từ vựng — Lucy chạy vào cổng của làn đang đứng.
 * Vướng chướng ngại: mất đà (cổng lùi xa) và tụt Nitro. Nitro đầy: gạch bớt một cổng sai.
 */
export function ObstacleRun(props: StageProps) {
  const { round, index, picked, state, hopeArmed, unlimited, reduced, equipped } = props;
  const gates = useRef<(HTMLDivElement | null)[]>([]);
  const things = useRef(new Map<number, HTMLElement>());
  const track = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const run = useRunner(props, "y", (L) => {
    const sc = String(0.8 + (1 - L.z) * 0.3);
    gates.current.forEach((el) => { if (el) { el.style.left = `${gateX(L.z)}%`; el.style.scale = sc; } });
    for (const it of L.items) {
      const el = things.current.get(it.id);
      if (el) { el.style.left = `${gateX(it.z)}%`; el.style.opacity = it.hit && it.kind === "star" ? "0" : "1"; }
    }
    if (track.current) track.current.style.transform = `scaleX(${Math.max(0.001, 1 - L.z)})`;
  });
  const { lane, items, hint, jumping, hurt, bumped, boosting, pops, done, ok, go, jump, choose } = run;
  const scene = sceneOf(index);
  return (
    <div className="rn">
      <div
        className={`rn-view scene-${scene} ${done || reduced ? "" : "run"} ${state.combo >= 3 ? "fast" : ""} ${boosting && !done ? "boost" : ""} ${bumped % 2 === 1 && !reduced ? "shake" : ""} ${done && ok ? "flash" : ""}`}
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const s0 = swipe.current; swipe.current = null;
          if (done || !s0) return;
          const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
          if (Math.abs(dy) > 26 && Math.abs(dy) > Math.abs(dx)) { go(dy < 0 ? -1 : 1); return; }
          if (unlimited) { const r = e.currentTarget.getBoundingClientRect(); const y = ((e.clientY - r.top) / r.height) * 100; choose(y < 62 ? 0 : y < 78 ? 1 : 2); }
          else jump();
        }}
      >
        <span className="rn-sun" aria-hidden /><span className="rn-cloud c1" aria-hidden /><span className="rn-cloud c2" aria-hidden />
        <span className="rn-far" aria-hidden /><span className="rn-near" aria-hidden /><span className="rn-fence" aria-hidden />
        {[0, 1, 2].map((i) => <span key={i} className={`rn-lane l${i} ${lane === i && !done ? "on" : ""}`} style={{ ["--tint" as string]: LANE_TINT[i] }} aria-hidden />)}
        <span className="rn-speedlines" aria-hidden />
        <RunnerOverlay p={props} run={run} track={track} />
        {round.options.map((o, i) => {
          const struck = hint === o && !done;
          const cls = done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : "";
          return (
            <div key={o} ref={(el) => { gates.current[i] = el; }} className={`rn-gate ${cls} ${struck ? "struck" : ""} ${lane === i && !done ? "mine" : ""}`} style={{ top: `${laneBase(i)}%`, left: `${gateX(1)}%`, ["--tint" as string]: LANE_TINT[i] }} aria-hidden>
              <span className="rn-post" /><b lang="en">{o}</b><span className="rn-post" />
            </div>
          );
        })}
        {items.map((it) => (
          <span key={it.id} ref={(el) => { if (el) things.current.set(it.id, el); else things.current.delete(it.id); }} className={`rn-item ${it.kind}`} style={{ top: `${laneBase(it.lane)}%`, left: `${gateX(it.z)}%` }} aria-hidden>
            {it.kind === "star" ? <Art emoji="⭐" size={34} /> : it.kind === "rock" ? <i className="rn-rock" /> : <i className="rn-log" />}
          </span>
        ))}
        <div className={`rn-hero ${jumping ? "jump" : ""} ${hurt ? "hurt" : ""} ${done ? (ok ? "win" : "lose") : ""} ${hopeArmed ? "hope-glow" : ""}`} style={{ top: `${laneBase(lane)}%`, left: `${HERO_X}%` }} aria-hidden>
          <div className="rn-hero-bob"><Mascot mood={done ? (ok ? "cheer" : "sad") : hurt ? "sad" : hopeArmed ? "happy" : "idle"} size={92} items={equipped} /></div>
          <span className="rn-shadow" />
          {boosting && !done && <span className="rn-dust" />}
          {pops.map((p) => <Pop key={p.id} tone={p.kind === "star" ? "cyan" : "bad"}>{p.kind === "star" ? t("arcade.star_got") : t("arcade.stumble")}</Pop>)}
        </div>
      </div>
      <RunnerControls p={props} run={run} hint={t("arcade.runner_hint")} />
    </div>
  );
}
