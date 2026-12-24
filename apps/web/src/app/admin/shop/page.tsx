"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface Item { sku: string; type: string; slot: string; name_vi: string; price_coins: number; min_level: number; rarity: string; emoji: string; is_active: boolean }
const BLANK = { sku: "", type: "OUTFIT", slot: "OUTFIT", name_vi: "", price_coins: 100, min_level: 1, rarity: "COMMON", emoji: "🎁", stackable: false, max_stack: 1 };

export default function ShopAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [f, setF] = useState(BLANK);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(() => api<{ items: Item[] }>("/api/admin/shop").then((d) => setItems(d.items)).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))), []);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>) => { setMsg(""); setErr(""); try { await fn(); setMsg(t("admin.saved")); await load(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } };
  if (!items) return <p role="status">{err || t("common.loading")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">{t("admin.nav.shop")}</h1>
      {msg && <p role="status" style={{ color: "var(--brand)" }}>{msg}</p>}{err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th scope="col">SKU</th><th scope="col">{t("admin.shop.name")}</th><th scope="col">{t("admin.shop.price")}</th><th scope="col">Lv</th><th scope="col">{t("admin.shop.active")}</th></tr></thead>
        <tbody>{items.map((i) => (
          <tr key={i.sku} className="border-t" style={{ borderColor: "var(--line)" }}><td className="p-2">{i.emoji} {i.sku}</td><td>{i.name_vi}</td>
            <td><input className="input !w-24 !p-1" type="number" defaultValue={i.price_coins} aria-label={t("admin.shop.price")} onBlur={(e) => { const v = Number(e.target.value); if (v !== i.price_coins) void run(() => api("/api/admin/shop", "PATCH", { sku: i.sku, patch: { price_coins: v } })); }} /></td><td>{i.min_level}</td>
            <td><input type="checkbox" className="w-5 h-5" checked={i.is_active} aria-label={t("admin.shop.active")} onChange={(e) => run(() => api("/api/admin/shop", "PATCH", { sku: i.sku, patch: { is_active: e.target.checked } }))} /></td></tr>))}</tbody></table></div>
      <form className="card grid grid-cols-2 md:grid-cols-4 gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api("/api/admin/shop", "POST", { ...f, slot: f.type === "CONSUMABLE" ? "NONE" : f.type })); }}>
        <h2 className="font-bold col-span-full">{t("admin.shop.create")}</h2>
        <label className="text-sm flex flex-col">SKU<input className="input" required pattern="[A-Z0-9_]{3,40}" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value.toUpperCase() })} /></label>
        <label className="text-sm flex flex-col">{t("admin.shop.name")}<input className="input" required value={f.name_vi} onChange={(e) => setF({ ...f, name_vi: e.target.value })} /></label>
        <label className="text-sm flex flex-col">{t("admin.shop.type")}<select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{["OUTFIT", "FRAME", "PET", "CONSUMABLE", "DECOR"].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-sm flex flex-col">{t("admin.shop.rarity")}<select className="input" value={f.rarity} onChange={(e) => setF({ ...f, rarity: e.target.value })}>{["COMMON", "RARE", "EPIC", "LEGENDARY"].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-sm flex flex-col">{t("admin.shop.price")}<input className="input" type="number" min={1} value={f.price_coins} onChange={(e) => setF({ ...f, price_coins: Number(e.target.value) })} /></label>
        <label className="text-sm flex flex-col">Lv<input className="input" type="number" min={1} value={f.min_level} onChange={(e) => setF({ ...f, min_level: Number(e.target.value) })} /></label>
        <label className="text-sm flex flex-col">Emoji<input className="input" value={f.emoji} onChange={(e) => setF({ ...f, emoji: e.target.value })} /></label>
        <button className="btn3d self-end">{t("admin.shop.create_btn")}</button>
      </form>
      <p className="text-xs muted">{t("admin.shop.locked_note")}</p>
    </div>
  );
}
