"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/components/SessionProvider";
import { GameButton } from "@/components/ui/GameButton";
import { Mascot } from "@/components/ui/Mascot";
import { Art } from "@/components/ui/Art";
import { Note } from "@/components/ui/Note";
import { Backdrop, useStage } from "@/components/three/Backdrop";

interface Item { sku: string; name_vi: string; emoji: string; slot: string; rarity: string; quantity: number; is_equipped: boolean; source: string }

export default function InventoryPage() {
  const { me, refresh } = useSession();
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState("");
  const stage = useStage();
  const load = useCallback(() => api<{ items: Item[] }>("/api/inventory").then((d) => setItems(d.items)).catch((e) => setMsg(e instanceof ApiError ? e.message : t("common.network_error"))), []);
  useEffect(() => { void load(); }, [load]);
  async function toggle(it: Item) {
    setMsg("");
    try { await api(`/api/inventory/${it.is_equipped ? "unequip" : "equip"}`, "POST", { sku: it.sku }); await load(); await refresh(); } catch (e) { setMsg(e instanceof ApiError ? e.message : t("common.network_error")); }
  }
  if (!items) return <main id="main" className="p-6 text-center" role="status">{msg || t("common.loading")}</main>;
  const groups = [...new Set(items.map((i) => i.slot))];
  return (
    <>
    <Backdrop on={stage} theme="house" items={me.equipped} />
    <main id="main" className={`page flex flex-col gap-4 ${stage ? "on-stage" : "max-w-5xl lg:p-8"}`}>
      <h1 className="page-title"><Art emoji="🎒" size={40} />{t("nav.inventory")}</h1>
      <Link href="/house" className="btn3d sm purple self-start"><Art emoji="🏠" size={22} />{t("life.go_home")}</Link>
      <div className={stage ? "" : "grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] items-start"}>
      {stage ? <div role="img" className="sr-only" aria-label={t("inventory.preview")}>{me.equipped.map((i) => i.emoji).join(" ")}</div> : <div className="card hero-card flex justify-center lg:sticky lg:top-8"><div className="stage-art"><Mascot mood="happy" size={200} items={me.equipped} label={t("inventory.preview")} /></div></div>}
      <div className="flex flex-col gap-4 min-w-0">
      {msg && <Note bad>{msg}</Note>}
      {items.length === 0 && <div className="card text-center flex flex-col gap-3 items-center"><Art emoji="🎒" size={96} /><p>{t("inventory.empty")}</p><Link className="btn3d" href="/shop">{t("inventory.to_shop")}</Link></div>}
      {groups.map((g) => (
        <section key={g} className="flex flex-col gap-3" aria-label={t(`slot.${g}`)}>
          <h2 className="sect">{t(`slot.${g}`)}</h2>
          {items.filter((i) => i.slot === g).map((it) => (
            <div key={it.sku} className={`card flex items-center gap-3 !p-3 ${it.is_equipped ? "hero-card" : ""}`}>
              <span className="grid place-items-center shrink-0 size-[4.25rem] rounded-[var(--r-md)] border-2 border-dashed border-[var(--line)] bg-[var(--card-2)]"><Art emoji={it.emoji} size={50} /></span>
              <div className="flex-1 min-w-0 flex flex-col items-start gap-0.5"><div className="font-extrabold leading-snug">{it.name_vi}{it.quantity > 1 ? ` ×${it.quantity}` : ""}</div><div className="text-xs muted">{t(`source.${it.source}`)}</div>{it.is_equipped && <span className="mt-0.5 rounded-full bg-[var(--pink)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--pink-ink)]">{t("inventory.on")}</span>}</div>
              {it.slot !== "NONE" && <GameButton size="sm" variant={it.is_equipped ? "alt" : "primary"} aria-pressed={it.is_equipped} onClick={() => toggle(it)}>{it.is_equipped ? t("inventory.unequip") : t("inventory.equip")}</GameButton>}
            </div>
          ))}
        </section>
      ))}
      </div>
      </div>
    </main>
    </>
  );
}
