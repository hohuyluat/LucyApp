"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { COMMANDS, keyOf, nameOf, typing, type Command, type Fix, type Typing } from "@lucy/game-engine";
import { t } from "@/i18n";
import { commandVi, lineVi } from "@/lib/say-vi";
import { speak } from "@/lib/speech";
import { CHANNELS } from "@/lib/tv";
import type { Heard, Lucy } from "@/lib/use-lucy";
import type { Life } from "@/lib/use-life";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { NeedBars, Today } from "./Bits";
import { Orders } from "./Orders";

const HIDE = "lucy.cmd.hide_en";
/** "Tự nhớ": giấu câu tiếng Anh ở các gợi ý. Nhớ lại lựa chọn trên máy này. */
function useHide(): [boolean, (v: boolean) => void] {
  const [on, set] = useState(false);
  useEffect(() => { try { set(localStorage.getItem(HIDE) === "1"); } catch { /* bị chặn lưu trữ thì thôi */ } }, []);
  return [on, (v) => { set(v); try { localStorage.setItem(HIDE, v ? "1" : "0"); } catch { /* như trên */ } }];
}
const fixText = (f: Fix) => (f.kind === "ARTICLE" && f.from ? t("life.fix.AN", { from: f.from, to: f.to! }) : t(`life.fix.${f.kind}`, { from: f.from ?? "", to: f.to ?? "" }));

/** Một câu lệnh bấm được: bấm là Lucy làm ngay. Đang "tự nhớ" thì chỉ hiện nghĩa, bấm con mắt để xem câu tiếng Anh. */
export function Say({ c, hide, onSay }: { c: Command; hide?: boolean; onSay: (text: string) => void }) {
  const [peek, setPeek] = useState(false), vi = commandVi(c);
  useEffect(() => setPeek(false), [c, hide]);
  if (hide && !peek) return <li className="cmd-chip"><button type="button" aria-label={t("life.ask.peek", { vi })} onClick={() => setPeek(true)}><span className="vi">{vi}</span><Icon name="eye" size={18} /></button></li>;
  return <li className="cmd-chip"><button type="button" onClick={() => onSay(c.say)}><b lang="en">{c.say}</b><span className="vi">{vi}</span></button></li>;
}
/** Các câu dùng được với một đồ vật vừa chạm. */
export function WordCommands({ w, onSay }: { w: string; onSay: (text: string) => void }) {
  const list = useMemo(() => { const own = COMMANDS.filter((c) => c.x === w && c.id !== "WHERE" && c.id !== "GO"), more = COMMANDS.filter((c) => c.x !== w && c.words.includes(w)), last = COMMANDS.filter((c) => c.x === w && (c.id === "GO" || c.id === "WHERE")); return [...own, ...more, ...last].slice(0, 5); }, [w]);
  if (!list.length) return null;
  return <section aria-label={t("life.ask.for_word", { w: nameOf(w) })} className="flex flex-col gap-2"><h3 className="font-extrabold">{t("life.ask.for_word", { w: nameOf(w) })}</h3><ul className="cmd-chips">{list.map((c) => <Say key={keyOf(c)} c={c} onSay={onSay} />)}</ul></section>;
}

const GROUPS: Record<string, string[]> = {
  MOVE: ["SIT", "SITDOWN", "STAND", "LIE", "LIEDOWN", "SLEEP", "WAKE", "REST", "GO", "COME", "WALK", "RUN", "OUT"],
  HOUSE: ["ON", "OFF", "WATCH", "CHANNEL", "LOUDER", "QUIETER", "LISTEN", "OPEN", "CLOSE"],
  FOOD: ["TAKE", "PUT", "KEEP", "EAT", "DRINK", "COOK", "MAKE", "PREPARE", "MEAL"],
  CARE: ["HANDS", "FACE", "BRUSH", "BATH", "WASH", "CLEAN", "SWEEP", "BED", "WATER"],
  FUN: ["JUMP", "DANCE", "SING", "LAUGH", "SMILE", "CRY", "WAVE", "HUG", "LOOK", "READ", "STUDY", "WRITE", "PLAY"],
  ASK: ["HELLO", "HOW", "DOING", "TIME", "WEATHER", "WHERE", "HAVE", "NAME", "TALK", "THANKS", "PRAISE", "LOVE", "NIGHT", "STOP"],
};
export const GROUPED = Object.values(GROUPS).flat();
/** Toàn bộ câu lệnh, xếp theo nhóm; câu có đồ vật thì chọn đồ vật. */
function AllCommands({ onSay }: { onSay: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="cmd-all" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("life.ask.all", { n: COMMANDS.length })}</summary>
      {open && Object.entries(GROUPS).map(([g, ids]) => (
        <section key={g} aria-label={t(`life.group.${g}`)}>
          <h4 className="font-extrabold">{t(`life.group.${g}`)}</h4>
          <ul>{ids.map((id) => {
            const list = COMMANDS.filter((c) => c.id === id), c = list[0]!;
            if (!c.x) return <li key={id}><button type="button" className="line" onClick={() => onSay(c.say)}><b lang="en">{c.say}</b> <span className="vi">{commandVi(c)}</span></button></li>;
            return <li key={id}><p><b lang="en">{c.say.replace(nameOf(c.x), "…")}</b> <span className="vi">{commandVi(c)}…</span></p><div className="cmd-tiles free">{list.map((k) => <button key={k.x} type="button" lang="en" aria-label={k.say} title={commandVi(k)} onClick={() => onSay(k.say)}>{nameOf(k.x!)}</button>)}</div></li>;
          })}</ul>
        </section>
      ))}
    </details>
  );
}

/** Ô gõ câu và các thẻ từ để ghép câu (không cần bàn phím). */
export function Compose({ label, button, busy, onSend, tiles = true, ahead = typing, ph }: { /** gợi ý từ tiếp theo (mặc định: câu lệnh trong nhà) */ ahead?: (text: string) => Typing<unknown>; ph?: string; label: string; button: string; busy?: boolean; onSend: (text: string) => boolean; tiles?: boolean }) {
  const [text, setText] = useState(""), box = useRef<HTMLInputElement>(null), hint = useMemo(() => ahead(text), [text, ahead]);
  const send = (e?: FormEvent) => { e?.preventDefault(); if (text.trim() && onSend(text)) setText(""); };
  return (
    <form className="flex flex-col gap-2" onSubmit={send}>
      <div className="cmd-form">
        <input ref={box} className="input" lang="en" type="text" value={text} maxLength={120} autoComplete="off" autoCapitalize="sentences" spellCheck={false} enterKeyHint="send" aria-label={label} placeholder={ph ?? t("life.ask.ph")} onChange={(e) => setText(e.target.value)} />
        <GameButton type="submit" variant={hint.done ? "good" : "warn"} loading={busy} disabled={!text.trim()}>{button}</GameButton>
      </div>
      {tiles && (hint.words.length > 0 || !!text) && (
        <div className="cmd-tiles" role="group" aria-label={t("life.ask.tiles")}>
          {!!text.trim() && <button type="button" className="undo" aria-label={t("life.ask.undo")} onClick={() => setText(text.trim().split(/\s+/).slice(0, -1).map((w) => `${w} `).join(""))}><Icon name="undo" size={18} /></button>}
          {hint.words.map((w) => <button key={w} type="button" lang="en" onClick={() => setText(`${hint.base ? `${hint.base} ` : ""}${w} `)}>{w}</button>)}
        </div>
      )}
    </form>
  );
}

/** Lucy vừa nói gì, kèm nghĩa; và câu của người chơi được sửa lại cho đúng. */
export function LucySays({ lucy, vi, onVi }: { lucy: Lucy; vi: boolean; onVi: (v: boolean) => void }) {
  return (
    <div className="cmd-say">
      <p className="min-w-0 flex-1" role="status" aria-label={t("life.ask.lucy_says")}><b lang="en">{lucy.line}</b>{vi && <span className="vi">{lineVi(lucy.line)}</span>}</p>
      <button type="button" className="icon-btn" aria-label={t("life.ask.hear")} onClick={() => speak(lucy.line)}><Icon name="speaker" size={20} /></button>
      <button type="button" className="icon-btn" aria-pressed={vi} aria-label={t("life.show_vi")} onClick={() => onVi(!vi)}><Icon name="eye" size={20} /></button>
    </div>
  );
}
function Feedback({ heard, onSay }: { heard: Heard; onSay: (text: string) => void }) {
  const { ok, huh } = heard, near = (huh?.near ?? []).map((s) => COMMANDS.find((c) => c.say === s)).filter((c): c is Command => !!c);
  return (
    <div className="cmd-back" aria-live="polite">
      {ok.map((r) => <div key={keyOf(r.cmd)} className={r.fix.length ? "mend" : "good"}><Icon name="check" size={18} stroke={4} /><p><b lang="en">{r.cmd.say}</b>{r.fix.length === 0 ? <span className="vi">{t("life.ask.right")}</span> : r.fix.map((f, i) => <span key={i} className="vi">{fixText(f)}</span>)}</p></div>)}
      {huh && <div className="bad"><Icon name="x" size={18} stroke={4} /><p>{t(`life.huh.${huh.kind}`, { word: "word" in huh ? huh.word : "" })}</p></div>}
      {near.length > 0 && <><p className="font-bold">{t("life.ask.near")}</p><ul className="cmd-chips">{near.map((c) => <Say key={keyOf(c)} c={c} onSay={onSay} />)}</ul></>}
    </div>
  );
}
/** Giấy phép CC BY yêu cầu ghi công ngay nơi chiếu. */
export function TvCredit({ lucy }: { lucy: Lucy }) {
  const h = lucy.house.shown, c = CHANNELS[h.channel];
  return h.tv && c ? <p className="credit">{t("life.ask.tv_now")} <a href={c.url} target="_blank" rel="noreferrer" className="underline" lang="en">{c.title}</a> · {c.credit} · {c.license}</p> : null;
}

/** Bảng sinh hoạt: Lucy nói, người chơi ra lệnh bằng tiếng Anh, Lucy làm theo ngay trong nhà. */
export function CommandPanel({ life, lucy }: { life: Life; lucy: Lucy }) {
  const [heard, setHeard] = useState<Heard | null>(null), [hide, setHide] = useHide(), [vi, setVi] = useState(true), [orders, setOrders] = useState(false), top = useRef<HTMLDivElement>(null);
  const tell = (text: string) => { const h = lucy.tell(text); if (h) setHeard(h); return !!h; };
  const say = (text: string) => { tell(text); top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  if (orders) return <Orders lucy={lucy} onQuit={() => setOrders(false)} />;
  return (
    <div className="flex flex-col gap-3">
      <div ref={top} className="cmd-top"><LucySays lucy={lucy} vi={vi} onVi={setVi} /></div>
      {lucy.need && <div className="flex flex-col gap-2"><p className="font-bold">{t("life.ask.need")}</p><ul className="cmd-chips"><Say c={lucy.need} hide={hide} onSay={say} /></ul></div>}
      <Compose label={t("life.ask.label")} button={t("life.ask.send")} onSend={tell} />
      {heard && <Feedback heard={heard} onSay={say} />}
      {lucy.note && <p role="alert" style={{ color: "var(--bad)" }}>{lucy.note}</p>}
      <section className="flex flex-col gap-2" aria-label={t("life.ask.ideas")}>
        <div className="flex items-center justify-between gap-2"><h3 className="font-extrabold">{t("life.ask.ideas")}</h3><label className="cmd-switch"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />{t("life.ask.hide_en")}</label></div>
        <ul className="cmd-chips two">{lucy.ideas.map((c) => <Say key={keyOf(c)} c={c} hide={hide} onSay={say} />)}</ul>
      </section>
      <TvCredit lucy={lucy} />
      {life.state && <NeedBars s={life.state} />}
      <button type="button" className="cmd-dare" onClick={() => { setHeard(null); setOrders(true); }}><Art emoji="🏆" size={34} /><span><b>{t("life.orders.title", { n: 5 })}</b><span className="vi">{t("life.orders.intro")}</span></span></button>
      <AllCommands onSay={say} />
      {life.state && <Today life={life} />}
      <p className="text-sm muted">{t("life.live_hint")}</p>
    </div>
  );
}
