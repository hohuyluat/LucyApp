"use client";
import { useEffect, useRef, useState } from "react";
import { parseRps, RPS, rpsJudge, typingRps, type Rps } from "@lucy/game-engine";
import { t } from "@/i18n";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { useSession } from "@/components/SessionProvider";
import { Compose } from "@/components/life/Command";
import { Art } from "@/components/ui/Art";

const HAND: Record<Rps, string> = { rock: "✊", paper: "✋", scissors: "✌️" };
/** Oẳn tù tì với Mia: nói "I choose …" để ra tay. */
export function RpsGame() {
  const { me } = useSession(), [round, setRound] = useState<{ me: Rps; foe: Rps; en: string; vi: string; win: number } | null>(null), [score, setScore] = useState([0, 0]), [wait, setWait] = useState(false), [huh, setHuh] = useState(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); window.speechSynthesis?.cancel(); }, []);
  const send = (text: string): boolean => {
    const p = parseRps(text); if (wait || p.kind === "EMPTY") return false;
    if (p.kind === "HUH") { setHuh(true); return false; }
    const foe = RPS[Math.floor(Math.random() * 3)]!, r = rpsJudge(p.hit.pick, foe);
    setHuh(false); setWait(true); setRound(null); speak("Rock, paper, scissors!");
    timer.current = setTimeout(() => { setRound({ me: p.hit.pick, foe, ...r }); setScore(([a, b]) => [a! + (r.win > 0 ? 1 : 0), b! + (r.win < 0 ? 1 : 0)]); setWait(false); playSfx(r.win > 0 ? "star" : r.win < 0 ? "wrong" : "tick", me.settings.sfx); speak(r.en); }, 1_400);
    return true;
  };
  return (
    <section className="card flex flex-col gap-3" aria-label={t("folk.rps")}>
      <p className="pill self-start">{t("folk.score_mia", { a: score[0]!, b: score[1]! })}</p>
      <div className="rps" aria-hidden><span className={wait ? "shake" : ""}><Art emoji={round ? HAND[round.me] : "✊"} size={96} /></span><b>VS</b><span className={wait ? "shake" : ""}><Art emoji={round ? HAND[round.foe] : "✊"} size={96} /></span></div>
      <p role="status" className="cmd-say !m-0"><span>{round ? <><b lang="en">{round.en}</b><span className="vi">{round.vi}</span></> : wait ? <b lang="en">Rock, paper, scissors!</b> : t("folk.rps_start")}</span></p>
      <Compose label={t("folk.rps_label")} button={t("folk.send")} ph={t("folk.rps_ph")} busy={wait} ahead={typingRps} onSend={send} />
      {huh && <p role="alert" style={{ color: "var(--bad)" }}>{t("folk.rps_huh")}</p>}
    </section>
  );
}
