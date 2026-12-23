"use client";
import { useEffect, useRef, useState } from "react";
import { speedBonusOf } from "@lucy/game-engine";
import { t } from "@/i18n";
import { haptic, playSfx } from "@/lib/sfx";
import { Art } from "@/components/ui/Art";
import { Mascot } from "@/components/ui/Mascot";
import { Pop } from "./fx";
import type { StageProps } from "./types";

const NITRO_MAX = 3;
const HERO_X = 20; // % chiều ngang nơi Lucy đứng
const GATE_SPAN = 70; // quãng đường (% ngang) cổng chạy từ mép phải tới Lucy
const LANE_TINT = ["#42b8ff", "#c79bff", "#ffb52e"];
const SCENES = ["meadow", "desert", "snow"];
const laneBase = (i: number) => 58 + i * 16; // % chiều cao: chân nhân vật/cổng/chướng ngại cùng đứng trên vạch này
type Kind = "star" | "rock" | "log";
interface Item { id: number; lane: number; z: number; kind: Kind; hit: boolean }
let uid = 1;

/** Sao hứng được; đá/khúc gỗ phải nhảy qua hoặc đổi làn. Luôn chừa quãng trống trước cổng để người chơi kịp chọn làn. */
const spawn = (): Item[] => [0.84, 0.66, 0.5, 0.36].flatMap((z) => {
  const lane = Math.floor(Math.random() * 3);
  const out: Item[] = [{ id: uid++, lane, z, kind: "star", hit: false }];
  if (Math.random() < 0.75) out.push({ id: uid++, lane: (lane + 1 + Math.floor(Math.random() * 2)) % 3, z: z + 0.04, kind: Math.random() < 0.5 ? "rock" : "log", hit: false });
  return out;
});

/**
 * Vượt chướng ngại: nhìn ngang, đường 3 làn chạy từ phải sang trái. Lucy tự chạy; VUỐT lên/xuống (hoặc ↑ ↓) đổi làn,
 * CHẠM (hoặc Space) để nhảy qua đá & khúc gỗ, hứng sao nạp Nitro. Cuối đường là 3 cổng từ vựng — Lucy chạy vào cổng của làn đang đứng.
 * Vướng chướng ngại: mất đà (cổng lùi xa) và tụt Nitro. Nitro đầy: gạch bớt một cổng sai.
 */
export function ObstacleRun({ round, index, picked, step, state, hopeArmed, onPick, unlimited, reduced, sfx, equipped }: StageProps) {
  const gates = useRef<(HTMLDivElement | null)[]>([]);
  const things = useRef(new Map<number, HTMLElement>());
  const track = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const live = useRef({ z: 1, jumpUntil: 0, boost: false, picked: null as string | null, rid: "", t0: 0, items: [] as Item[] });
  const [lane, setLane] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [nitro, setNitro] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [speedTier, setSpeedTier] = useState(50);
  const [jumping, setJumping] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [bumped, setBumped] = useState(0);
  const [boosting, setBoosting] = useState(false);
  const [pops, setPops] = useState<{ id: number; kind: "star" | "bump" }[]>([]);
  const done = picked !== null;
  const ok = picked === round.answer;
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  live.current.picked = picked;
  const cfg = useRef({ unlimited, reduced, sfx, index, boss: round.kind === "GRAMMAR", round, lane });
  cfg.current = { unlimited, reduced, sfx, index, boss: round.kind === "GRAMMAR", round, lane };

  useEffect(() => {
    const L = live.current;
    L.rid = round.rid; L.z = 1; L.boost = false; L.jumpUntil = 0; L.t0 = performance.now();
    const list = unlimited ? [] : spawn();
    L.items = list; things.current.clear();
    setItems(list); setHint(null); setSpeedTier(50); setJumping(false); setBoosting(false); setPops([]);
  }, [round.rid, unlimited]);

  useEffect(() => {
    if (nitro < NITRO_MAX || done) return;
    setHint(round.options.find((o) => o !== round.answer) ?? null);
    setNitro(0);
    playSfx("combo", sfx);
  }, [nitro, done, round, sfx]);

  const gateX = (z: number) => HERO_X + z * GATE_SPAN;
  const paint = () => {
    const L = live.current;
    const sc = String(0.8 + (1 - L.z) * 0.3);
    gates.current.forEach((el) => { if (el) { el.style.left = `${gateX(L.z)}%`; el.style.scale = sc; } });
    for (const it of L.items) {
      const el = things.current.get(it.id);
      if (el) { el.style.left = `${gateX(it.z)}%`; el.style.opacity = it.hit && it.kind === "star" ? "0" : "1"; }
    }
    if (track.current) track.current.style.transform = `scaleX(${Math.max(0.001, 1 - L.z)})`;
  };
  const pop = (kind: "star" | "bump") => {
    const id = uid++;
    setPops((p) => [...p.slice(-2), { id, kind }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1000);
  };

  useEffect(() => {
    let last = performance.now(), raf = 0;
    const loop = (now: number) => {
      const L = live.current, c = cfg.current;
      const dt = document.hidden ? 0 : Math.min(100, now - last);
      last = now;
      if (L.picked === null && L.rid === c.round.rid) {
        const duration = (c.boss ? 1.6 : 1) * Math.max(6_000, 10_500 - c.index * 350);
        const dz = (dt / duration) * (L.boost ? 3.5 : 1);
        L.z = Math.max(c.unlimited ? 0.3 : 0, L.z - dz);
        if (!c.unlimited) setSpeedTier(speedBonusOf(now - L.t0));
        const airborne = now < L.jumpUntil;
        for (const it of L.items) {
          it.z -= dz;
          if (it.hit || it.z > 0.015) continue;
          it.hit = true;
          if (it.lane !== c.lane) continue;
          if (it.kind === "star") { setNitro((n) => Math.min(NITRO_MAX, n + 1)); playSfx("coin", c.sfx); haptic(8, !c.reduced); pop("star"); }
          else if (!airborne) {
            setNitro((n) => Math.max(0, n - 2));
            L.z = Math.min(1, L.z + 0.09); // vấp: mất đà, cổng lùi xa
            setBumped((b) => b + 1);
            setHurt(true); setTimeout(() => setHurt(false), 460);
            playSfx("crash", c.sfx); haptic([30, 30, 50], !c.reduced); pop("bump");
          }
        }
        if (L.z <= 0) pickRef.current(c.round.options[c.lane]!);
      }
      paint();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const go = (d: number) => { if (!done) setLane((l) => Math.max(0, Math.min(2, l + d))); };
  function jump() {
    if (done || unlimited) return;
    const now = performance.now();
    if (now < live.current.jumpUntil) return;
    live.current.jumpUntil = now + 720;
    setJumping(true);
    setTimeout(() => setJumping(false), 720);
    playSfx("whoosh", sfx);
  }
  function boost() {
    if (done || unlimited) return;
    live.current.boost = true;
    setBoosting(true);
    playSfx("combo", sfx);
  }
  function choose(i: number) {
    if (done) return;
    if (unlimited) { setLane(i); onPick(round.options[i]!); return; }
    if (i === lane) boost(); else setLane(i);
  }
  const act = useRef({ jump, boost, choose, go });
  act.current = { jump, boost, choose, go };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === "ArrowUp" || k === "w") act.current.go(-1);
      else if (e.key === "ArrowDown" || k === "s") act.current.go(1);
      else if (e.key === " ") { if ((e.target as HTMLElement).closest("button")) return; act.current.jump(); }
      else if (e.key === "ArrowRight" || k === "d") act.current.boost();
      else if (["1", "2", "3"].includes(e.key)) act.current.choose(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const boss = round.kind === "GRAMMAR";
  const scene = SCENES[Math.min(2, Math.floor(index / 4))]!;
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
        {!unlimited && <span className="rn-track" aria-hidden title={t("arcade.time_bar")}><i ref={track} /><b /></span>}
        <div className={`rn-prompt ${boss ? "grammar" : ""} ${done ? (ok ? "good" : "bad") : ""}`} key={`prompt-${round.rid}`}>
          {boss && <span className="monster-boss">{t("arcade.gate_grammar")}</span>}
          <span lang={boss ? "en" : "vi"}>{round.prompt}</span>
          {done && <span className="ans" lang="en">{ok ? `✓ ${round.answer}` : t("arcade.right_answer", { w: round.answer })}{!ok && <span className="tap" lang="vi">{t("arcade.skip")} ›</span>}</span>}
        </div>
        {!unlimited && !done && speedTier > 0 && <span className="arena-speed" aria-hidden style={{ top: "1rem" }}>⚡ +{speedTier}</span>}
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
          <span key={it.id} ref={(el) => { if (el) things.current.set(it.id, el); }} className={`rn-item ${it.kind}`} style={{ top: `${laneBase(it.lane)}%`, left: `${gateX(it.z)}%` }} aria-hidden>
            {it.kind === "star" ? <Art emoji="⭐" size={34} /> : it.kind === "rock" ? <i className="rn-rock" /> : <i className="rn-log" />}
          </span>
        ))}
        <div className={`rn-hero ${jumping ? "jump" : ""} ${hurt ? "hurt" : ""} ${done ? (ok ? "win" : "lose") : ""} ${hopeArmed ? "hope-glow" : ""}`} style={{ top: `${laneBase(lane)}%`, left: `${HERO_X}%` }} aria-hidden>
          <div className="rn-hero-bob"><Mascot mood={done ? (ok ? "cheer" : "sad") : hurt ? "sad" : hopeArmed ? "happy" : "idle"} size={92} items={equipped} /></div>
          <span className="rn-shadow" />
          {boosting && !done && <span className="rn-dust" />}
          {pops.map((p) => <Pop key={p.id} tone={p.kind === "star" ? "cyan" : "bad"}>{p.kind === "star" ? t("arcade.star_got") : t("arcade.stumble")}</Pop>)}
        </div>
        {!unlimited && <div className="rn-nitro" role="img" aria-label={t("arcade.nitro", { n: nitro, max: NITRO_MAX })}>{Array.from({ length: NITRO_MAX }, (_, i) => <span key={i} className={i < nitro ? "on" : ""} />)}<b aria-hidden>NITRO</b></div>}
        {done && ok && <b className="eg-gain" aria-hidden>+{step?.gained}{step?.speed_bonus ? <small className="speed-tag"> ⚡+{step.speed_bonus}</small> : null}{step?.hope_placed ? <small className="hope-tag"> ×2</small> : null}</b>}
        {step?.shield_earned && <p className="mh-banner"><Art emoji="🛡️" size={36} />{t("arcade.shield_earned")}</p>}
        {step?.hope && <p className="mh-banner hope"><Art emoji="⭐" size={36} />{t("arcade.hope_healed")}</p>}
      </div>
      <div className="sr-controls">
        <div className="sr-lanes" role="group" aria-label={t("arcade.lanes")}>
          {round.options.map((o, i) => (
            <button key={o} className={`spell-btn s${i} ${done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : lane === i && !unlimited ? "on" : ""} ${hint === o && !done ? "struck" : ""}`} aria-pressed={lane === i} disabled={done} onClick={() => choose(i)}><span lang="en">{o}</span></button>
          ))}
        </div>
        {!unlimited && (
          <div className="mh-powers">
            <button type="button" className="power-btn" disabled={done} onClick={jump}><Art emoji="⬆" size={22} />{t("arcade.jump")}</button>
            <button type="button" className="power-btn" disabled={done} onClick={boost}><Art emoji="⚡" size={22} />{t("arcade.boost")}</button>
          </div>
        )}
        <p className="text-xs muted text-center hint-long">{unlimited ? t("arcade.runner_hint_calm") : t("arcade.runner_hint")}</p>
      </div>
    </div>
  );
}
