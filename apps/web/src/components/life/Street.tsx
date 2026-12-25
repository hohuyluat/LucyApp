"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { STREET, streetById, streetSay, typingStreet, type Line, type StreetAct } from "@lucy/game-engine";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import type { LifeResult, StreetStart } from "@/lib/life";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { putLife } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { LevelUpModal } from "@/components/LevelUpModal";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { Compose } from "./Command";
import { Reward } from "./Reward";

/** Tình huống ngoài phố: ghép từ thành câu, nhân vật làm theo từng bước. Được nói lại tới khi đúng; server chấm câu ĐẦU TIÊN của mỗi bước. */
export function Street({ onAct, onScene, onQuit }: { onScene?: (s: { id: string; at: number } | null) => void; /** cảnh 3D diễn theo */ onAct?: (a: StreetAct) => void; onQuit: () => void }) {
  const { me, refresh } = useSession(), [run, setRun] = useState<StreetStart | null>(null), [at, setAt] = useState(0), [first, setFirst] = useState<Record<string, string>>({}), [log, setLog] = useState<{ who: "npc" | "you"; l: Line }[]>([]);
  const [back, setBack] = useState<{ ok: boolean; text: string } | null>(null), [miss, setMiss] = useState(0), [done, setDone] = useState<LifeResult | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [level, setLevel] = useState(false);
  const box = useRef<HTMLOListElement>(null), ask = useRef<HTMLDivElement>(null), later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (later.current) clearTimeout(later.current); window.speechSynthesis?.cancel(); }, []);
  useEffect(() => { box.current?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [log]);
  // ô ghép câu và thẻ từ luôn nằm trong tầm nhìn, kể cả trên điện thoại
  useEffect(() => { ask.current?.scrollIntoView({ block: "nearest" }); }, [run, at, back]);
  useEffect(() => { onScene?.(run ? { id: run.scene, at } : null); }, [run, at, onScene]);
  useEffect(() => () => onScene?.(null), [onScene]);
  const scene = run ? streetById(run.scene) ?? null : null, ahead = useMemo(() => (scene ? typingStreet(scene) : undefined), [scene]), step = scene?.steps[at];
  async function call<T>(f: () => Promise<T>) { setBusy(true); setErr(""); try { return await f(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); return null; } finally { setBusy(false); } }
  const start = async (id?: string) => {
    const s = await call(() => api<StreetStart>("/api/life/start", "POST", { kind: "STREET", ...(id ? { scene: id } : {}) })), x = s && streetById(s.scene);
    if (s && x) { setRun(s); setAt(0); setFirst({}); setBack(null); setMiss(0); setDone(null); setLog([{ who: "npc", l: x.intro }]); speak(x.intro.en); }
  };
  const finish = async (s: StreetStart, said: Record<string, string>) => {
    const r = await call(() => api<LifeResult>("/api/life/finish", "POST", { run_id: s.run_id, answers: Object.entries(said).map(([qid, value]) => ({ qid, value })) }));
    if (r) { putLife(r.state); setDone(r); setLevel(r.level_after > r.level_before); playSfx("star", me.settings.sfx); void refresh(); }
  };
  if (!run || !scene) return (
    <section className="life-quiz" aria-label={t("life.street.title")}>
      <p>{t("life.street.intro")}</p>
      <GameButton block variant="warn" loading={busy} onClick={() => void start()}>{t("life.street.start")}</GameButton>
      <h3 className="font-extrabold">{t("life.street.pick")}</h3>
      <ul className="cmd-chips two">{STREET.map((s) => <li key={s.id} className="cmd-chip"><button type="button" disabled={busy} onClick={() => void start(s.id)}><span className="flex items-center gap-2 text-left"><Art emoji={s.emoji} size={28} /><b>{s.title}</b></span></button></li>)}</ul>
      <GameButton block variant="alt" onClick={onQuit}>{t("life.back")}</GameButton>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
    </section>
  );
  const say = (text: string): boolean => {
    if (!step) return false;
    const r = streetSay(scene, at, text), qid = String(at + 1);
    if (r.kind === "EMPTY") return false;
    const said = first[qid] === undefined ? { ...first, [qid]: text } : first; setFirst(said);
    if (r.kind !== "OK") { setMiss(miss + 1); playSfx("wrong", me.settings.sfx); setBack({ ok: false, text: r.kind === "TRAP" ? r.why : t(`life.street.${r.kind}`) }); return r.kind !== "HUH"; }
    playSfx("right", me.settings.sfx); speak(step.say); onAct?.(step.act); setMiss(0);
    setBack({ ok: true, text: r.mend ? t("life.street.mend") : t("life.street.right") });
    const last = at === scene.steps.length - 1;
    setLog((l) => [...l, { who: "you", l: { en: step.say, vi: step.goal } }, { who: "npc", l: step.done }, ...(last ? [{ who: "npc" as const, l: scene.end }] : [])]); setAt(at + 1);
    later.current = setTimeout(() => speak(last ? `${step.done.en} ${scene.end.en}` : step.done.en), 1_500);
    if (last) { onAct?.("cheer"); void finish(run, said); }
    return true;
  };
  return (
    <section className="life-quiz" aria-label={t("life.street.title")}>
      <h3 className="font-black text-lg flex items-center gap-2"><Art emoji={scene.emoji} size={34} /><span className="flex-1">{scene.title}</span>{step && <span className="pill text-sm">{t("game.progress", { n: at + 1, total: scene.steps.length })}</span>}</h3>
      <ol ref={box} className="life-log short" aria-live="polite" tabIndex={0} aria-label={t("life.log")}>
        {log.map((x, i) => <li key={i} className={x.who}><button type="button" onClick={() => speak(x.l.en)} aria-label={t("life.hear_line", { s: x.l.en })}><Icon name="speaker" size={16} /></button><span><span lang="en">{x.l.en}</span><span className="block text-sm vi">{x.l.vi}</span></span></li>)}
      </ol>
      {back && !done && <div className="cmd-back" role="status"><div className={back.ok ? "good" : "bad"}><Icon name={back.ok ? "check" : "x"} size={18} stroke={4} /><p>{back.text}</p></div></div>}
      {step && <div ref={ask} className="flex flex-col gap-2">
        <p className="life-prompt">{t("life.street.goal")} <q>{step.goal}</q></p>
        <Compose key={at} label={t("life.street.label")} button={t("life.street.send")} ph={t("life.street.ph")} ahead={ahead} onSend={say} />
        {miss > 1 && <button type="button" className="underline min-h-[44px] self-start" onClick={() => setBack({ ok: false, text: t("life.street.answer", { s: step.say }) })}>{t("life.street.hint")}</button>}
      </div>}
      {done && <><Reward r={done} /><GameButton block variant="warn" loading={busy} onClick={() => void start()}>{t("life.street.next")}</GameButton></>}
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err} {!step && !done && <button className="underline min-h-[44px]" onClick={() => void finish(run, first)}>{t("common.retry")}</button>}</p>}
      <GameButton block variant="alt" onClick={onQuit}>{t("life.back")}</GameButton>
      {level && done && <LevelUpModal award={done} maxLevel={me.level.max_level} titleOf={(lv) => (lv === me.level.level ? me.level.title : "")} onClose={() => setLevel(false)} />}
    </section>
  );
}
