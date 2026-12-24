"use client";
import { useEffect, useState } from "react";
import { clockText, gameClock, LIFE_ACTS, NEEDS, NPCS, npcSlot, weatherAt, type LifeAct, type Need, type RoomTask } from "@lucy/game-engine";
import { t } from "@/i18n";
import { ApiError } from "@/lib/api";
import type { LifeRoom, LifeState, LifeWord } from "@/lib/life";
import { lifeNow, type Life } from "@/lib/use-life";
import { useSession } from "@/components/SessionProvider";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";

export const WEATHER_ART = { SUNNY: "☀️", CLOUDY: "☁️", RAINY: "🌧️", WINDY: "🌬️" } as const;
const NEED_ART: Record<Need, string> = { energy: "🔋", food: "🍚", hygiene: "🧼", fun: "🎈" };
export const MOOD_ART = { HAPPY: "😊", OK: "🙂", TIRED: "😴" } as const;

/** Giờ game đổi mỗi vài giây: component nào cần thì dùng hook này. */
export function useGameNow(every = 3_000): number {
  const [n, set] = useState(lifeNow);
  useEffect(() => { const id = setInterval(() => set(lifeNow()), every); return () => clearInterval(id); }, [every]);
  return n;
}
export function ClockChip() {
  const now = useGameNow(), c = gameClock(now), w = weatherAt(now);
  return <span className="pill" role="img" aria-label={t("life.clock_aria", { time: clockText(c.hour), part: t(`life.part.${c.part}`), weather: t(`life.weather.${w}`) })}><Art emoji={c.part === "NIGHT" && w === "SUNNY" ? "🌙" : WEATHER_ART[w]} size={22} />{clockText(c.hour)}</span>;
}
export function NeedBars({ s }: { s: LifeState }) {
  return <ul className="life-needs" aria-label={t("life.needs")}>{NEEDS.map((k) => { const v = Math.round(s.needs[k]); return <li key={k}><Art emoji={NEED_ART[k]} size={22} /><span className="text-sm font-bold">{t(`life.need.${k}`)}</span><span className="bar" role="progressbar" aria-label={t(`life.need.${k}`)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}><i style={{ width: `${v}%`, background: v < 30 ? "var(--bad)" : v < 55 ? "var(--warn)" : undefined }} /></span></li>; })}</ul>;
}
/** Việc hôm nay: nói chuyện, từ mới, sinh hoạt. */
export function Today({ life }: { life: Life }) {
  const { refresh } = useSession(), d = life.state!.today, [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const claim = async () => { setBusy(true); try { const r = await life.claim({ kind: "DAILY" }); setMsg(r.coins ? t("life.claimed", { n: r.coins }) : t("life.claimed_before")); void refresh(); } catch (e) { setMsg(e instanceof ApiError ? e.message : t("common.network_error")); } finally { setBusy(false); } };
  return (
    <section className="card inset flex flex-col gap-2" aria-label={t("life.today")}>
      <h3 className="font-extrabold">{t("life.today")}</h3>
      <Tasks list={(["talk", "words", "act"] as const).map((id) => ({ id, done: d[id], goal: d.goals[id], label: t(`life.day.${id}`) }))} />
      {d.done && !d.claimed && <GameButton block variant="warn" loading={busy} onClick={claim}>{t("life.claim_daily", { n: d.coins })}</GameButton>}
      {(msg || d.claimed) && <p role="status" className="text-sm font-bold" style={{ color: "var(--brand)" }}>{msg || t("life.claimed_before")}</p>}
    </section>
  );
}
function Tasks({ list }: { list: { id: string; done: number; goal: number; label: string }[] }) {
  return <ul className="life-tasks">{list.map((x) => <li key={x.id} className={x.done >= x.goal ? "done" : ""}><span className="tick" aria-hidden>{x.done >= x.goal && <Icon name="check" size={14} stroke={4} />}</span><span className="flex-1">{x.label}</span><b>{x.done}/{x.goal}</b></li>)}</ul>;
}
/** Nhiệm vụ của phòng và con dấu. */
export function Mission({ life, room }: { life: Life; room: LifeRoom }) {
  const { refresh } = useSession(), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), all = life.state!.rooms, n = all.filter((r) => r.stamped).length;
  const claim = async () => { setBusy(true); try { const r = await life.claim({ kind: "STAMP", zone: room.zone }); setMsg(r.gift ? t("life.gift") : t("life.stamped", { n: r.coins })); void refresh(); } catch (e) { setMsg(e instanceof ApiError ? e.message : t("common.network_error")); } finally { setBusy(false); } };
  return (
    <details className="life-mission" open={room.ready || undefined}>
      <summary><Art emoji={room.stamped ? "🏅" : "📋"} size={26} /><span className="flex-1">{t(room.stamped ? "life.mission_done" : "life.mission")}</span><b>{room.stamped ? t("life.stamps", { a: n, b: all.length }) : `${room.tasks.filter((x: RoomTask) => x.done >= x.goal).length}/${room.tasks.length}`}</b></summary>
      <Tasks list={room.tasks.map((x) => ({ ...x, label: t(`life.room.${x.id}`) }))} />
      {room.ready && <GameButton block variant="warn" loading={busy} onClick={claim}>{t("life.claim_stamp", { n: life.state!.stamp_coins })}</GameButton>}
      {!room.stamped && <p className="text-sm muted">{t("life.stamps_hint", { a: n, b: all.length })}</p>}
      {msg && <p role="status" className="font-bold" style={{ color: "var(--brand)" }}>{msg}</p>}
    </details>
  );
}
/** Nút của từng đồ vật: cách chạm bằng bàn phím/trình đọc màn hình, và là danh sách từ của nơi này. */
export function Things({ life, place, on, onPick }: { life: Life; place: string; on: string | null; onPick: (w: string) => void }) {
  const list = (life.places[place] ?? []).map((w) => life.words.get(w)).filter((w): w is LifeWord => !!w);
  return <div className="life-things" role="group" aria-label={t("life.things")}>{list.map((w) => <button key={w.word} type="button" lang="en" className={on === w.word ? "on" : ""} aria-pressed={on === w.word} onClick={() => onPick(w.word)}>{w.emoji && <Art emoji={w.emoji} size={22} />}{w.word}</button>)}</div>;
}
/** Việc làm được ở nơi này (ăn, ngủ, đọc sách…). */
export function Acts({ life, place, busy, onAct }: { life: Life; place: string; busy: string | null; onAct: (a: LifeAct) => void }) {
  const { me } = useSession(), list = LIFE_ACTS.filter((a) => a.place === place);
  if (!list.length || !life.state) return null;
  return (
    <div className="life-acts" role="group" aria-label={t("life.acts")}>
      {list.map((a) => { const price = a.price ? life.state!.prices[a.price] : 0; return (
        <button key={a.id} type="button" disabled={!!busy || price > me.wallet.coins} aria-busy={busy === a.id} onClick={() => onAct(a)}>
          <Art emoji={life.words.get(a.words[a.words.length > 1 ? 1 : 0]!)?.emoji ?? life.words.get(a.words[0]!)?.emoji ?? "✨"} size={30} />
          <span className="min-w-0"><span className="block font-extrabold">{t(`life.act.${a.id}`)}</span><span className="block text-sm muted"><span lang="en">{a.words[0]}</span>{price > 0 && <> · {t("life.price", { n: price })}</>}</span></span>
        </button>); })}
    </div>
  );
}
/** Những người đang ở ngoài phố lúc này. */
export function People({ life, onTalk }: { life: Life; onTalk: (npc: string) => void }) {
  const now = useGameNow(5_000), out = NPCS.filter((n) => npcSlot(n, now).place === "PLAZA");
  return <div className="life-people" role="group" aria-label={t("life.people")}>{out.map((n) => <button key={n.id} type="button" onClick={() => onTalk(n.id)}><span className="dot" style={{ background: n.color }} aria-hidden />{n.name}{(life.state?.friends[n.id] ?? 0) > 0 && <span className="text-sm muted">{t("life.friend", { n: life.state!.friends[n.id]! })}</span>}</button>)}</div>;
}
