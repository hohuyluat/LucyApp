"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, newKey } from "@/lib/api";
import { useDoing } from "@/lib/use-doing";
import { rise } from "@/lib/home-store";
import { useLife } from "@/lib/use-life";
import { useLucy } from "@/lib/use-lucy";
import { markView3DFailed } from "@/lib/view3d";
import { ClockChip, Things } from "@/components/life/Bits";
import { CommandPanel, WordCommands } from "@/components/life/Command";
import { House2D } from "@/components/life/House2D";
import { Talk } from "@/components/life/Talk";
import { WordPop } from "@/components/life/WordPop";
import { useSession } from "@/components/SessionProvider";
import { useStage } from "@/components/three/Backdrop";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";

const HouseRoom = dynamic(() => import("@/components/three/HouseRoom"), { ssr: false });
const TABS = ["live", "things", "talk", "decor"] as const;
type Tab = (typeof TABS)[number];
const TAB_ART: Record<Tab, string> = { live: "🏠", things: "🔎", talk: "💬", decor: "🎨" };

export default function HousePage() {
  const { me } = useSession(), stage = useStage(), life = useLife(), router = useRouter();
  const [tab, setTab] = useState<Tab>("live"), [who, setWho] = useState<"npc" | "you" | null>(null);
  const d = useDoing(life, "HOME"), go = (k: Tab) => { setTab(k); d.clear(); if (k === "talk") rise(); };
  const lucy = useLucy(life, { quiet: tab === "talk", onTalk: () => go("talk") }), out = useCallback(() => router.push("/"), [router]);
  // bản 2D không có cảnh đi ra cửa: làm xong việc "đi ra ngoài" thì sang thị trấn
  const left = !stage && lucy.house.over && lucy.house.play?.did.act === "out";
  useEffect(() => { if (left) out(); }, [left, out]);
  const onKey = (e: React.KeyboardEvent) => { const n = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!n) return; e.preventDefault(); const k = TABS[(TABS.indexOf(tab) + n + TABS.length) % TABS.length]!; go(k); document.getElementById(`tab-${k}`)?.focus(); };
  if (!life.on) return <main id="main" className="page p-6 text-center">{t("life.off")} <Link className="underline" href="/inventory">{t("nav.inventory")}</Link></main>;
  const s = life.state;
  return (
    <>
      {stage && <SceneBoundary fallback={null} onFail={markView3DFailed}><HouseRoom house={lucy.house} items={me.equipped} decor={me.equipped.map((e) => e.sku)} feel={lucy.feel.id} sound={me.settings.sfx} line={lucy.bubble && tab !== "talk" ? lucy.line : null} hints={tab === "things"} onWord={(w) => { if (tab !== "live") setTab("things"); d.pick(w); }} talking={tab === "talk"} onMeet={() => go("talk")} speaking={who} onOut={out} /></SceneBoundary>}
      <main id="main" className={`page zone-page house-page flex flex-col gap-3 ${stage ? "on-stage" : "max-w-4xl lg:p-8"}`}>
        <header className="flex items-center gap-3">
          <Link href="/" className="icon-btn" aria-label={t("zone.back")}><Icon name="right" size={22} className="rotate-180" /></Link>
          <h1 className="page-title flex-1 min-w-0"><Art emoji="🏠" size={40} />{t("world.house")}</h1><ClockChip />
        </header>
        <div className="zone-tabs four" role="tablist" aria-label={t("life.house_tabs")} onKeyDown={onKey}>
          {TABS.map((k) => <button key={k} id={`tab-${k}`} role="tab" type="button" aria-selected={tab === k} aria-controls="house-tab" tabIndex={tab === k ? 0 : -1} onClick={() => go(k)}><Art emoji={TAB_ART[k]} size={26} />{t(`life.house_tab.${k}`)}</button>)}
        </div>
        {!stage && tab !== "talk" && <House2D lucy={lucy} items={me.equipped} />}
        {d.pop && tab !== "talk" && <><WordPop w={d.pop.w} title={d.pop.title} onClose={d.closePop} /><WordCommands w={d.pop.w.word} onSay={(s) => { go("live"); lucy.tell(s); }} /></>}
        {d.note && <p role="alert" style={{ color: "var(--bad)" }}>{d.note}</p>}
        <section id="house-tab" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className="flex flex-col gap-3">
          {!s ? <p role="status">{t("common.loading")}</p> : <>
            {tab === "live" && <CommandPanel life={life} lucy={lucy} />}
            {tab === "things" && <><p className="text-sm muted">{t("life.things_hint")}</p><Things life={life} place="HOME" on={d.focus} onPick={d.pick} /></>}
            {tab === "talk" && <Talk npc="MOM" place="HOME" onSpeaker={setWho} />}
            {tab === "decor" && <Decor />}
          </>}
        </section>
      </main>
    </>
  );
}

interface Item { sku: string; name_vi: string; emoji: string; slot: string; price_coins: number; min_level: number; status: "BUYABLE" | "NEED_COINS" | "LOCKED_BY_LEVEL" | "OWNED" | "MAXED"; missing_coins: number }
/** Mua và bày đồ trong nhà bằng Xu; đồ đang bày hiện ngay trong căn phòng 3D. */
function Decor() {
  const { me, refresh } = useSession(), [items, setItems] = useState<Item[] | null>(null), [busy, setBusy] = useState(""), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : t("common.network_error"));
  const load = useCallback(async () => {
    try {
      const [shop, own] = await Promise.all([api<{ items: Item[] }>("/api/shop/items"), api<{ items: (Omit<Item, "status" | "missing_coins" | "price_coins" | "min_level">)[] }>("/api/inventory")]);
      const list = shop.items.filter((i) => i.slot.startsWith("ROOM_")), sold = new Set(list.map((i) => i.sku));
      // quà tặng không bán (cúp) vẫn bày được
      setItems([...list, ...own.items.filter((i) => i.slot.startsWith("ROOM_") && !sold.has(i.sku)).map((i) => ({ ...i, price_coins: 0, min_level: 1, missing_coins: 0, status: "OWNED" as const }))]);
    } catch (e) { fail(e); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (sku: string, f: () => Promise<unknown>, ok: string) => { setBusy(sku); setMsg(""); setErr(""); try { await f(); setMsg(ok); } catch (e) { fail(e); } finally { await load(); await refresh(); setBusy(""); } };
  const label = (i: Item) => (i.status === "NEED_COINS" ? t("shop.need", { n: i.missing_coins }) : i.status === "LOCKED_BY_LEVEL" ? t("shop.need_level", { lv: i.min_level }) : t("shop.buy"));
  const on = new Set(me.equipped.map((e) => e.sku));
  if (!me.flags.shop_enabled) return <p>{t("shop.disabled")}</p>;
  if (!items) return <p role="status">{err || t("common.loading")}</p>;
  return (
    <>
      <p className="font-bold flex items-center gap-2"><Art emoji="🪙" size={22} />{t("hud.coins_n", { n: me.wallet.coins })}</p>
      {msg && <p role="status" style={{ color: "var(--brand)" }}>{msg}</p>}{err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      <ul className="life-decor">
        {items.map((i) => (
          <li key={i.sku}>
            <Art emoji={i.emoji} size={44} /><span className="min-w-0 flex-1"><b className="block">{i.name_vi}</b><span className="text-sm muted">{t(`slot.${i.slot}`)}{i.price_coins > 0 && i.status !== "OWNED" && <> · {t("life.price", { n: i.price_coins })}</>}</span></span>
            {i.status === "OWNED" || i.status === "MAXED"
              ? <GameButton size="sm" variant={on.has(i.sku) ? "alt" : "primary"} loading={busy === i.sku} aria-pressed={on.has(i.sku)} aria-label={`${t(on.has(i.sku) ? "life.put_away" : "life.put_out")}: ${i.name_vi}`} onClick={() => run(i.sku, () => api(`/api/inventory/${on.has(i.sku) ? "unequip" : "equip"}`, "POST", { sku: i.sku }), "")}>{t(on.has(i.sku) ? "life.put_away" : "life.put_out")}</GameButton>
              : <GameButton size="sm" variant="warn" loading={busy === i.sku} disabled={i.status !== "BUYABLE"} aria-label={i.status === "BUYABLE" ? t("shop.buy_aria", { name: i.name_vi, price: i.price_coins }) : `${label(i)}: ${i.name_vi}`} onClick={() => run(i.sku, async () => { await api("/api/shop/purchase", "POST", { sku: i.sku, idempotency_key: newKey() }); await api("/api/inventory/equip", "POST", { sku: i.sku }); }, t("shop.bought", { name: i.name_vi }))}>{label(i)}</GameButton>}
          </li>
        ))}
      </ul>
      <Link href="/inventory" className="underline min-h-[44px] flex items-center">{t("life.to_wardrobe")}</Link>
    </>
  );
}
