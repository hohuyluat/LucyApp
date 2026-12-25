"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { answerAsk, askKey, ASKS, npcById, parseAsk, suggestAsks, typingAsk, type Ask } from "@lucy/game-engine";
import { t } from "@/i18n";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { lifeNow } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { Icon } from "@/components/ui/Icon";
import { Compose } from "./Command";

interface Said { n: number; who: "npc" | "you"; en: string; vi: string; /** câu người chơi gõ lệch: ghi lại để đối chiếu */ typed?: string }
const KEEP = 40, REPLY_MS = 1_300, TALK_MS = 2_600;

/** Hỏi chuyện tự do: ghép từ (hoặc gõ) thành câu hỏi, cư dân trả lời theo hồ sơ của mình. Chạy ở máy, không tính điểm. */
export function Chat({ npc, onSpeaker }: { npc: string; onSpeaker?: (who: "npc" | "you" | null) => void }) {
  const { me } = useSession(), name = npcById(npc)?.name ?? npc;
  const [said, setSaid] = useState<Said[]>([]), [vi, setVi] = useState(true), [asked, setAsked] = useState<ReadonlySet<string>>(new Set()), [near, setNear] = useState<Ask[] | null>(null), [wait, setWait] = useState(false);
  const log = useRef<HTMLOListElement>(null), n = useRef(0), timers = useRef<ReturnType<typeof setTimeout>[]>([]), who = useRef(onSpeaker); who.current = onSpeaker;
  useEffect(() => () => { timers.current.forEach(clearTimeout); window.speechSynthesis?.cancel(); who.current?.(null); }, []);
  useEffect(() => { log.current?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [said, wait]);
  const ideas = useMemo(() => suggestAsks(asked, asked.size), [asked]);
  const add = (s: Omit<Said, "n">) => setSaid((l) => [...l, { ...s, n: ++n.current }].slice(-KEEP));
  const ask = (text: string): boolean => {
    if (wait) return false;
    const p = parseAsk(text, name);
    if (p.kind === "EMPTY") return false;
    if (p.kind === "HUH") { setNear(p.near); playSfx("wrong", me.settings.sfx); return false; }
    const a = p.hit, reply = answerAsk(npc, a, lifeNow());
    setNear(null); setWait(true); setAsked((s) => new Set(s).add(askKey(a)));
    add({ who: "you", en: a.say, vi: a.vi, typed: p.mend ? text.trim() : undefined }); who.current?.("you"); speak(a.say);
    timers.current.push(setTimeout(() => {
      add({ who: "npc", ...reply }); setWait(false); who.current?.("npc"); speak(reply.en);
      timers.current.push(setTimeout(() => who.current?.(null), TALK_MS));
    }, REPLY_MS));
    return true;
  };
  const chip = (a: Ask) => <li key={askKey(a)} className="cmd-chip"><button type="button" disabled={wait} onClick={() => ask(a.say)}><b lang="en">{a.say}</b><span className="vi">{a.vi}</span></button></li>;
  return (
    <section className="life-talk" aria-label={t("life.chat.with", { name })}>
      <div className="flex items-center justify-between gap-2"><p className="text-sm">{t("life.chat.intro", { name })}</p><button type="button" className="btn3d sm alt shrink-0" aria-pressed={vi} onClick={() => setVi(!vi)}>{t(vi ? "life.hide_vi" : "life.show_vi")}</button></div>
      {said.length > 0 && (
        <ol ref={log} className="life-log" aria-live="polite" tabIndex={0} aria-label={t("life.log")}>
          {said.map((l) => (
            <li key={l.n} className={l.who}>
              <button type="button" onClick={() => speak(l.en)} aria-label={t("life.hear_line", { s: l.en })}><Icon name="speaker" size={16} /></button>
              <span><span lang="en">{l.en}</span>{vi && <span className="block text-sm vi">{l.vi}</span>}{l.typed && <span className="block text-sm vi">{t("life.chat.typed", { s: l.typed })}</span>}</span>
            </li>
          ))}
        </ol>
      )}
      <Compose label={t("life.chat.label", { name })} button={t("life.chat.send")} ph={t("life.chat.ph")} busy={wait} ahead={typingAsk} onSend={ask} />
      {near && <div className="flex flex-col gap-2" role="status"><p className="font-bold">{t(near.length ? "life.chat.near" : "life.chat.huh", { name })}</p>{near.length > 0 && <ul className="cmd-chips">{near.map(chip)}</ul>}</div>}
      {ideas.length > 0 && <section className="flex flex-col gap-2" aria-label={t("life.chat.ideas")}><h3 className="font-extrabold">{t("life.chat.ideas")}</h3><ul className="cmd-chips two">{ideas.map(chip)}</ul></section>}
      <p className="text-sm muted">{t("life.chat.count", { n: asked.size, all: ASKS.length })}</p>
    </section>
  );
}
