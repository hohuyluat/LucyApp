"use client";
import { useEffect, useRef, useState } from "react";
import { NEW_OAQ, oaqBest, oaqLine, oaqMoves, oaqPlay, parseOaq, typingOaq, type Move, type Oaq as Game, type OaqBeat } from "@lucy/game-engine";
import { t } from "@/i18n";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { useSession } from "@/components/SessionProvider";
import { Compose } from "@/components/life/Command";
import { GameButton } from "@/components/ui/GameButton";

const STEP_MS = 260, LEVELS = [1, 2, 4] as const;
/** Vị trí 24 viên trong một ô, xếp hoa hướng dương để nhìn là đếm được. */
const SPOTS = Array.from({ length: 24 }, (_, i) => ({ left: `${50 + Math.cos(i * 2.4) * Math.sqrt(i + 0.4) * 8.2}%`, top: `${50 + Math.sin(i * 2.4) * Math.sqrt(i + 0.4) * 8.2}%` }));

/** Ô ăn quan đấu với Max. Đi quân bằng câu tiếng Anh ghép từ; bấm ô rồi bấm hướng cũng chỉ điền câu giúp, vẫn thấy câu. */
export function Oaq() {
  const { me } = useSession(), [g, setG] = useState<Game>(NEW_OAQ), [view, setView] = useState<Pick<OaqBeat, "cells" | "quan" | "score">>(NEW_OAQ), [hot, setHot] = useState<{ cell: number; kind: string } | null>(null), [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<number | null>(null), [line, setLine] = useState<{ en: string; vi: string } | null>(null), [huh, setHuh] = useState(""), [level, setLevel] = useState<(typeof LEVELS)[number]>(2), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => () => { clear(); window.speechSynthesis?.cancel(); }, []);
  const later = (f: () => void, ms: number) => { timers.current.push(setTimeout(f, ms)); };
  const run = (from: Game, m: Move) => {
    const { state, beats } = oaqPlay(from, m), mine = from.turn === 0, reduced = document.documentElement.dataset.reduced === "1", step = reduced ? 60 : beats.length > 40 ? 150 : STEP_MS;
    setBusy(true); setPick(null);
    beats.forEach((b, i) => later(() => { setView(b); setHot({ cell: b.cell, kind: b.kind }); if (b.kind === "EAT") playSfx(mine ? "star" : "wrong", me.settings.sfx); else if (b.kind === "DROP") playSfx("tick", me.settings.sfx); }, i * step));
    later(() => {
      const got = beats.filter((b) => b.kind === "EAT").reduce((n, b) => n + b.n, 0); setG(state); setView(state); setHot(null);
      const l = state.over ? { en: t(state.score[0] > state.score[1] ? "folk.en.win" : state.score[0] < state.score[1] ? "folk.en.lose" : "folk.en.tie"), vi: t(state.score[0] > state.score[1] ? "folk.win" : state.score[0] < state.score[1] ? "folk.lose" : "folk.tie") }
        : mine ? { en: got ? t("folk.en.you_got", { n: got }) : t("folk.en.my_turn"), vi: got ? t("folk.you_got", { n: got }) : t("folk.my_turn") } : { en: got ? t("folk.en.i_got", { n: got }) : t("folk.en.your_turn"), vi: got ? t("folk.i_got", { n: got }) : t("folk.your_turn") };
      setLine(l); speak(l.en);
      if (state.over) { setBusy(false); return; }
      if (state.turn === 1) later(() => { const b = oaqBest(state, level, Math.random()); if (b) run(state, b); }, 1_500); else setBusy(false);
    }, beats.length * step + 200);
  };
  const send = (text: string): boolean => {
    if (busy || g.over) return false;
    const p = parseOaq(text); if (p.kind === "EMPTY") return false;
    if (p.kind === "HUH") { setHuh(t("folk.huh")); return false; }
    const { move } = p.hit; if (!g.cells[move.cell]) { setHuh(t("folk.empty")); return false; }
    setHuh(""); setLine({ en: p.hit.say, vi: p.hit.vi }); speak(p.hit.say); run(g, move); return true;
  };
  const again = () => { clear(); setG(NEW_OAQ); setView(NEW_OAQ); setHot(null); setBusy(false); setPick(null); setLine(null); setHuh(""); };
  const stones = (n: number) => SPOTS.slice(0, Math.min(n, SPOTS.length)).map((p, i) => <i key={i} className="oaq-stone" style={p} data-c={i % 4} />);
  const can = new Set(!busy && g.turn === 0 ? oaqMoves(g).map((m) => m.cell) : []);
  const cell = (c: number) => {
    const n = view.cells[c]!, cls = `oaq-cell ${hot?.cell === c ? hot.kind : ""} ${pick === c ? "pick" : ""}`;
    return c < 5 ? <button key={c} type="button" className={cls} disabled={!can.has(c)} aria-pressed={pick === c} aria-label={t("folk.cell", { c: c + 1, n })} onClick={() => setPick(c)}>{stones(n)}<b>{n}</b><small>{c + 1}</small></button>
      : <div key={c} className={cls} role="img" aria-label={t("folk.foe_cell", { c: 11 - c, n })}>{stones(n)}<b>{n}</b></div>;
  };
  const quan = (c: 5 | 11) => { const on = view.quan[c === 5 ? 0 : 1], n = view.cells[c]!; return <div className={`oaq-quan ${c === 5 ? "right" : "left"} ${hot?.cell === c ? hot.kind : ""}`} role="img" aria-label={t(on ? "folk.quan_on" : "folk.quan_off", { n })}>{on && <i className="oaq-big" />}{stones(n)}<b>{n + (on ? 10 : 0)}</b></div>; };
  return (
    <section className="card flex flex-col gap-3" aria-label={t("folk.oaq")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="pill">{t("folk.score", { a: view.score[0], b: view.score[1] })}</p>
        <div className="flex gap-1.5" role="group" aria-label={t("folk.level")}>{LEVELS.map((l, i) => <button key={l} type="button" className={`btn3d sm ${level === l ? "purple" : "alt"}`} aria-pressed={level === l} onClick={() => setLevel(l)}>{t(`folk.lv${i + 1}`)}</button>)}</div>
      </div>
      <div className="oaq">{quan(11)}<div className="oaq-grid">{[10, 9, 8, 7, 6].map(cell)}{[0, 1, 2, 3, 4].map(cell)}</div>{quan(5)}</div>
      <p role="status" className="cmd-say !m-0"><span>{line ? <><b lang="en">{line.en}</b><span className="vi">{line.vi}</span></> : t("folk.start")}</span></p>
      {pick !== null && <div className="flex flex-wrap items-center gap-2"><b>{t("folk.which_way")}</b>{([-1, 1] as const).map((dir) => { const l = oaqLine({ cell: pick, dir }); return <button key={dir} type="button" className="btn3d sm warn" lang="en" onClick={() => send(l.say)}>{dir < 0 ? "←" : "→"} {l.say}</button>; })}</div>}
      {g.over ? <GameButton block variant="warn" onClick={again}>{t("folk.again")}</GameButton>
        : <Compose key={String(busy)} label={t("folk.label")} button={t("folk.send")} ph={t("folk.ph")} busy={busy} tiles={!busy} ahead={typingOaq(g)} onSend={send} />}
      {huh && <p role="alert" style={{ color: "var(--bad)" }}>{huh}</p>}
      <details className="cmd-all"><summary>{t("folk.rules_title")}</summary><ul className="list-disc pl-5 flex flex-col gap-1">{["r1", "r2", "r3", "r4", "r5"].map((k) => <li key={k}>{t(`folk.${k}`)}</li>)}</ul></details>
    </section>
  );
}
