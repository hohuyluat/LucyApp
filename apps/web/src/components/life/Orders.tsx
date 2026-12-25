"use client";
import { useState } from "react";
import { commandOf, gradeOrder, keyOf, parseCommand, type Command } from "@lucy/game-engine";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import type { LifeResult, OrdersStart } from "@/lib/life";
import { commandVi } from "@/lib/say-vi";
import { playSfx } from "@/lib/sfx";
import { speak } from "@/lib/speech";
import type { Lucy } from "@/lib/use-lucy";
import { putLife } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { LevelUpModal } from "@/components/LevelUpModal";
import { Compose } from "./Command";
import { Reward } from "./Reward";

/** Thử thách: đọc việc bằng tiếng Việt, tự nói câu lệnh bằng tiếng Anh. Phản hồi ngay ở máy, server chấm lại khi nộp. */
export function Orders({ lucy, onQuit }: { lucy: Lucy; onQuit: () => void }) {
  const { me, refresh } = useSession(), [run, setRun] = useState<OrdersStart | null>(null), [at, setAt] = useState(0), [said, setSaid] = useState<Record<string, string>>({}), [done, setDone] = useState<LifeResult | null>(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [level, setLevel] = useState(false);
  async function call<T>(f: () => Promise<T>) { setBusy(true); setErr(""); try { return await f(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); return null; } finally { setBusy(false); } }
  const start = async () => { const s = await call(() => api<OrdersStart>("/api/life/start", "POST", { kind: "ORDERS" })); if (s) { setRun(s); setAt(0); setSaid({}); setDone(null); } };
  const finish = async (s: OrdersStart) => {
    const r = await call(() => api<LifeResult>("/api/life/finish", "POST", { run_id: s.run_id, answers: Object.entries(said).map(([qid, value]) => ({ qid, value })) }));
    if (r) { putLife(r.state); setDone(r); setLevel(r.level_after > r.level_before); playSfx(r.correct * 2 >= r.total ? "star" : "wrong", me.settings.sfx); void refresh(); }
  };
  if (!run || done) return (
    <section className="life-quiz" aria-label={t("life.orders.title", { n: run?.orders.length ?? 5 })}>
      <h3 className="font-black text-lg">{t("life.orders.title", { n: run?.orders.length ?? 5 })}</h3>
      {done ? <><Reward r={done} /><ul className="cmd-review">{done.results.map((r) => <li key={r.qid} className={r.correct ? "good" : "bad"}><Icon name={r.correct ? "check" : "x"} size={16} stroke={4} /><b lang="en">{r.answer}</b><button type="button" className="icon-btn" aria-label={t("life.hear_line", { s: r.answer })} onClick={() => speak(r.answer)}><Icon name="speaker" size={18} /></button></li>)}</ul></> : <p>{t("life.orders.intro")}</p>}
      <GameButton block variant="warn" loading={busy} onClick={start}>{t(done ? "life.orders.again" : "life.orders.start")}</GameButton>
      <GameButton block variant="alt" onClick={onQuit}>{t(done ? "life.back" : "life.orders.quit")}</GameButton>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      {level && done && <LevelUpModal award={done} maxLevel={me.level.max_level} titleOf={(lv) => (lv === me.level.level ? me.level.title : "")} onClose={() => setLevel(false)} />}
    </section>
  );
  const q = run.orders[at]!, c = commandOf(q.id, q.x) as Command, mine = said[q.qid], ok = mine !== undefined && gradeOrder(mine, keyOf(c)), last = at === run.orders.length - 1, p = mine ? parseCommand(mine) : null, exact = ok && p?.kind === "OK" && p.cmd.say.toLowerCase().replace(/[^a-z ]/g, "") === mine!.trim().toLowerCase().replace(/[^a-z ]/g, "");
  const answer = (text: string) => { const right = gradeOrder(text, keyOf(c)); setSaid({ ...said, [q.qid]: text }); playSfx(right ? "right" : "wrong", me.settings.sfx); lucy.answer(c, right); return true; };
  const ask = ["HOW", "DOING", "TIME", "WEATHER", "NIGHT", "THANKS"].includes(c.id);
  return (
    <section className="life-quiz" aria-label={t("life.orders.title", { n: run.orders.length })}>
      <p className="font-bold" style={{ color: "var(--warn)" }}>{t("game.progress", { n: at + 1, total: run.orders.length })}</p>
      <p className="life-prompt">{t(ask ? "life.orders.ask" : "life.orders.tell")} <q>{commandVi(c)}</q></p>
      {mine === undefined ? <><Compose key={q.qid} label={t("life.ask.label")} button={t("life.orders.check")} onSend={answer} tiles={false} /><button type="button" className="underline min-h-[44px] self-start" onClick={() => answer("?")}>{t("life.orders.dont_know")}</button></>
        : <><div className="cmd-back" role="status"><div className={ok ? "good" : "bad"}><Icon name={ok ? "check" : "x"} size={18} stroke={4} /><p>{t(exact ? "life.orders.right" : ok ? "life.orders.better" : "life.orders.wrong")} {!exact && <b lang="en">{c.say}</b>}</p></div></div>
          <GameButton block loading={busy} onClick={() => (last ? void finish(run) : setAt(at + 1))}>{t(last ? "life.see_result" : "life.next")}</GameButton></>}
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
    </section>
  );
}
