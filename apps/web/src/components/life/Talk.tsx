"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { npcById } from "@lucy/game-engine";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import type { LifeResult, TalkStart } from "@/lib/life";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { putLife } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { LevelUpModal } from "@/components/LevelUpModal";
import { Chat } from "./Chat";
import { Reward } from "./Reward";

interface TalkProps { npc: string; place: string; /** mở là nói luôn (vừa chạm vào người ấy) */ auto?: boolean; /** ai đang nói, để cảnh 3D diễn */ onSpeaker?: (who: "npc" | "you" | null) => void }
/** Hai cách nói chuyện: theo kịch bản (có điểm và Xu) hoặc tự ghép câu hỏi. */
export function Talk(p: TalkProps) {
  const [free, setFree] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="talk-modes" role="group" aria-label={t("life.chat.mode")}>
        {[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={free === v} onClick={() => setFree(v)}>{t(v ? "life.chat.free" : "life.chat.script")}</button>)}
      </div>
      {free ? <Chat npc={p.npc} onSpeaker={p.onSpeaker} /> : <Scripted {...p} />}
    </div>
  );
}
/**
 * Nói chuyện với một cư dân: người ấy nói tiếng Anh, người chơi thấy ý cần nói bằng tiếng Việt và chọn đúng câu tiếng Anh.
 * Phản hồi ngay ở máy; điểm và thưởng do server chấm lại khi xong.
 */
function Scripted({ npc, place, auto = false, onSpeaker }: TalkProps) {
  const { me, refresh } = useSession(), name = npcById(npc)?.name ?? npc;
  const [run, setRun] = useState<TalkStart | null>(null), [at, setAt] = useState(0), [picks, setPicks] = useState<Record<string, string>>({});
  const [vi, setVi] = useState(false), [done, setDone] = useState<LifeResult | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [level, setLevel] = useState(false);
  const log = useRef<HTMLOListElement>(null), timers = useRef<ReturnType<typeof setTimeout>[]>([]), say = useRef(onSpeaker); say.current = onSpeaker;
  const later = (f: () => void, ms: number) => { timers.current.push(setTimeout(f, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); window.speechSynthesis?.cancel(); say.current?.(null); }, []);

  const start = useCallback(async () => {
    setBusy(true); setErr("");
    try {
      const s = await api<TalkStart>("/api/life/start", "POST", { kind: "TALK", npc, place });
      setRun(s); setAt(0); setPicks({}); setDone(null);
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
    finally { setBusy(false); }
  }, [npc, place]);
  const opened = useRef(false);
  useEffect(() => { if (auto && !opened.current) { opened.current = true; void start(); } }, [auto, start]);

  const finish = useCallback(async (s: TalkStart, all: Record<string, string>) => {
    setBusy(true); setErr("");
    try {
      const r = await api<LifeResult>("/api/life/finish", "POST", { run_id: s.run_id, answers: Object.entries(all).map(([qid, value]) => ({ qid, value })) });
      putLife(r.state); setDone(r); setLevel(r.level_after > r.level_before); playSfx(r.correct * 2 >= r.total ? "star" : "wrong", me.settings.sfx); void refresh();
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
    finally { setBusy(false); }
  }, [me.settings.sfx, refresh]);

  const turn = run?.turns[at];
  // lượt của cư dân: nói xong thì tới lượt mình; hết chuyện thì nộp
  useEffect(() => {
    if (!run || done) return;
    log.current?.scrollTo({ top: 1e6, behavior: "smooth" });
    if (!turn) { say.current?.(null); void finish(run, picks); return; }
    say.current?.(turn.who);
    if (turn.who === "npc") { speak(turn.en); const id = setTimeout(() => setAt((n) => n + 1), run.turns[at + 1] ? 900 : 1800); return () => clearTimeout(id); }
  }, [run, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (o: string) => {
    if (!turn || picks[turn.qid] !== undefined) return;
    const ok = o === turn.en;
    setPicks((p) => ({ ...p, [turn.qid]: o })); playSfx(ok ? "right" : "wrong", me.settings.sfx); speak(turn.en);
    if (ok) later(() => setAt((n) => n + 1), 1500);
  };
  const said = run?.turns.slice(0, at + (turn?.who === "npc" ? 1 : 0)) ?? [], mine = turn?.who === "you" ? turn : null, picked = mine ? picks[mine.qid] : undefined;

  return (
    <section className="life-talk" aria-label={t("life.talk_with", { name })}>
      {!run && <><p>{t("life.talk_intro", { name })}</p><GameButton block variant="warn" loading={busy} onClick={start}>{t("life.talk_start", { name })}</GameButton></>}
      {run && (
        <>
          <div className="flex items-center justify-between gap-2"><h3 className="font-black">{name}</h3><button type="button" className="btn3d sm alt" aria-pressed={vi} onClick={() => setVi(!vi)}>{t(vi ? "life.hide_vi" : "life.show_vi")}</button></div>
          <ol ref={log} className="life-log" aria-live="polite" tabIndex={0} aria-label={t("life.log")}>
            {said.map((l) => (
              <li key={l.qid} className={l.who}>
                <button type="button" onClick={() => speak(l.en)} aria-label={t("life.hear_line", { s: l.en })}><Icon name="speaker" size={16} /></button>
                <span><span lang="en">{l.en}</span>{(vi || l.who === "you") && <span className="block text-sm vi">{l.vi}</span>}</span>
              </li>
            ))}
          </ol>
          {mine && !done && (
            <div className="flex flex-col gap-2">
              <p className="font-bold">{t("life.your_turn")} <q>{mine.vi}</q></p>
              <div className="flex flex-col gap-2" role="group" aria-label={t("life.choose_line")}>
                {mine.options.map((o) => <button key={o} type="button" lang="en" disabled={picked !== undefined} className={`life-opt ${picked === undefined ? "" : o === mine.en ? "good" : o === picked ? "bad" : ""}`} onClick={() => choose(o)}>{o}</button>)}
              </div>
              {picked !== undefined && picked !== mine.en && <><p role="status">{t("life.should_say")} <b lang="en">{mine.en}</b></p><GameButton block onClick={() => setAt(at + 1)}>{t("life.next")}</GameButton></>}
            </div>
          )}
          {done && <><Reward r={done} /><GameButton block variant="purple" loading={busy} onClick={start}>{t("life.talk_more")}</GameButton></>}
        </>
      )}
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err} {run && !turn && !done && <button className="underline min-h-[44px]" onClick={() => void finish(run, picks)}>{t("common.retry")}</button>}</p>}
      {level && done && <LevelUpModal award={done} maxLevel={me.level.max_level} titleOf={(lv) => (lv === me.level.level ? me.level.title : "")} onClose={() => setLevel(false)} />}
    </section>
  );
}
