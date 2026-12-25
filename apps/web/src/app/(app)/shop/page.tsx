"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, newKey } from "@/lib/api";
import { trackClient } from "@/lib/events";
import { useSession } from "@/components/SessionProvider";
import { GameButton } from "@/components/ui/GameButton";
import { Modal } from "@/components/ui/Modal";
import { Art } from "@/components/ui/Art";
import { Note } from "@/components/ui/Note";
import { Backdrop, useStage } from "@/components/three/Backdrop";
import { TRY_ON } from "@/lib/wearables";

interface Entry { sku: string; name_vi: string; emoji: string; slot: string; rarity: string; price_coins: number; min_level: number; stackable: boolean; quantity: number; status: "BUYABLE" | "NEED_COINS" | "LOCKED_BY_LEVEL" | "OWNED" | "MAXED"; missing_coins: number }
const SLOTS = ["ALL", "OUTFIT", "FRAME", "PET", "ROOM", "NONE"] as const;

export default function ShopPage() {
  const { me, refresh } = useSession();
  const [data, setData] = useState<{ coins: number; level: number; items: Entry[] } | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [slot, setSlot] = useState<(typeof SLOTS)[number]>("ALL");
  const [confirm, setConfirm] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const stage = useStage();
  const [trying, setTrying] = useState<Entry | null>(null); // chỉ thử ở máy người chơi, chưa mua
  const [cheer, setCheer] = useState(0);
  const look = trying ? [...me.equipped.filter((i) => i.slot !== trying.slot), trying] : me.equipped;
  const load = useCallback(() => api<{ coins: number; level: number; items: Entry[] }>("/api/shop/items").then(setData).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))), []);
  useEffect(() => { void load(); trackClient("shop_viewed"); }, [load]);

  async function buy(it: Entry) {
    setBusy(true); setMsg(""); setErr("");
    try { await api("/api/shop/purchase", "POST", { sku: it.sku, idempotency_key: newKey() }); setMsg(t("shop.bought", { name: `${it.emoji} ${it.name_vi}` })); setCheer((n) => n + 1); await load(); await refresh(); setConfirm(null); }
    // tải lại số dư/kho: request quá hạn vẫn có thể đã được server xử lý
    catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); setConfirm(null); void load(); void refresh(); }
    finally { setBusy(false); }
  }
  if (!me.flags.shop_enabled) return <main id="main" className="p-6 text-center">{t("shop.disabled")}</main>;
  if (!data) return <main id="main" className="p-6 text-center" role="status">{err || t("common.loading")}</main>;
  const items = data.items.filter((i) => slot === "ALL" || i.slot === slot || (slot === "ROOM" && i.slot.startsWith("ROOM_")));
  return (
    <>
    <Backdrop on={stage} theme="shop" items={look} cheer={cheer} />
    <main id="main" className={`page flex flex-col gap-4 ${stage ? "on-stage" : "max-w-6xl lg:p-8"}`}>
      <div className="flex justify-between items-center"><h1 className="page-title"><Art emoji="🛍️" size={40} />{t("nav.shop")}</h1><span className="pill" aria-label={t("hud.coins_n", { n: data.coins })}><Art emoji="🪙" size={22} />{data.coins}</span></div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={t("shop.filter")}>
        {SLOTS.map((s) => <button key={s} role="tab" aria-selected={slot === s} className={`btn3d sm shrink-0 ${slot === s ? "purple" : "alt"}`} onClick={() => setSlot(s)}>{t(`slot.${s}`)}</button>)}
      </div>
      {msg && <Note>{msg}</Note>}
      {err && <Note bad>{err}</Note>}
      <p className="text-xs muted self-start rounded-[var(--r-sm)] bg-[var(--card)] px-3 py-1.5">{t("shop.virtual_note")} <a href="/virtual-items">{t("legal.virtual")}</a></p>
      <div className={`grid grid-cols-2 sm:grid-cols-3 gap-4 ${stage ? "" : "xl:grid-cols-4"}`}>
        {items.map((it) => { const worn = me.equipped.some((e) => e.sku === it.sku), has = it.status === "OWNED" || it.status === "MAXED"; return (
          <div key={it.sku} style={{ "--rc": `var(--rarity-${it.rarity.toLowerCase()})` } as React.CSSProperties} className={`card flex flex-col items-center gap-1.5 text-center !p-3 ${worn ? "!border-[var(--pink)]" : has ? "!border-[var(--mint)]" : ""}`}>
            <div className="stage-art w-full !p-3 !rounded-[var(--r-md)] border-2 border-dashed border-[color-mix(in_srgb,var(--rc)_32%,var(--card))] !bg-[color-mix(in_srgb,var(--rc)_10%,var(--card-2))]"><Art emoji={it.emoji} size={80} />{worn && <span className="absolute -top-2 -right-1 rotate-6 rounded-full bg-[var(--pink)] px-2.5 py-1 text-xs font-extrabold text-[var(--pink-ink)] shadow-[0_2px_0_var(--pink-dark)]">{t("inventory.on")}</span>}</div>
            <div className="font-extrabold leading-snug">{it.name_vi}</div>
            <div className={`rarity-${it.rarity} rounded-[var(--r-sm)] border-2 border-[color-mix(in_srgb,var(--rc)_38%,var(--card))] bg-[color-mix(in_srgb,var(--rc)_5%,var(--card))] px-2.5 py-0.5 text-xs font-extrabold`}>{t(`rarity.${it.rarity}`)} · {t(`slot.${it.slot}`)}</div>
            <div className="mt-auto pt-1 text-lg font-black text-[var(--warn)] flex items-center gap-1"><Art emoji="🪙" size={24} />{it.price_coins}</div>
            {stage && TRY_ON.has(it.sku) && <GameButton block size="sm" variant="purple" aria-label={t("shop.try_aria", { action: t(trying?.sku === it.sku ? "shop.try_off" : "shop.try"), name: it.name_vi })} onClick={() => { setTrying(trying?.sku === it.sku ? null : it); if (window.innerWidth < 1024) window.scrollTo({ top: 0, behavior: "smooth" }); /* điện thoại: cuộn lên để thấy Lucy */ }}>{trying?.sku === it.sku ? t("shop.try_off") : t("shop.try")}</GameButton>}
            {it.status === "BUYABLE" && <GameButton block size="sm" onClick={() => setConfirm(it)} aria-label={t("shop.buy_aria", { name: it.name_vi, price: it.price_coins })}>{t("shop.buy")}</GameButton>}
            {it.status === "NEED_COINS" && <GameButton block size="sm" variant="alt" disabled>{t("shop.need", { n: it.missing_coins })}</GameButton>}
            {it.status === "LOCKED_BY_LEVEL" && <GameButton block size="sm" variant="alt" disabled><Art emoji="🔒" size={18} />{t("shop.need_level", { lv: it.min_level })}</GameButton>}
            {has && <GameButton block size="sm" variant="alt" disabled className="!bg-[color-mix(in_srgb,var(--mint)_26%,var(--card))] !text-[var(--brand-dark)]"><span aria-hidden>✓</span>{it.status === "MAXED" ? t("shop.maxed") : t("shop.owned")}</GameButton>}
          </div>
        ); })}
      </div>
      {confirm && (
        <Modal title={t("shop.confirm")} onClose={() => setConfirm(null)}>
          <h2 className="text-xl font-black mb-2">{confirm.emoji} {confirm.name_vi}</h2>
          <p className="card inset mb-4">{t("shop.confirm_body", { price: confirm.price_coins, after: data.coins - confirm.price_coins })}</p>
          <GameButton block loading={busy} onClick={() => buy(confirm)}>{t("shop.confirm_yes")}</GameButton>
        </Modal>
      )}
    </main>
    </>
  );
}
