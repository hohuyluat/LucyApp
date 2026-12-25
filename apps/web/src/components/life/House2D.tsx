"use client";
import { useEffect, useRef } from "react";
import type { FeelingId } from "@lucy/game-engine";
import { t } from "@/i18n";
import { actNow } from "@/lib/home-store";
import { nounVi } from "@/lib/say-vi";
import { tvVideo } from "@/lib/tv";
import type { Lucy } from "@/lib/use-lucy";
import { Mascot, type Mood, type WornItem } from "@/components/ui/Mascot";

const MOOD: Record<FeelingId, Mood> = { HAPPY: "happy", OK: "idle", HUNGRY: "sad", THIRSTY: "sad", SLEEPY: "sleepy", TIRED: "sleepy", DIRTY: "sad", SAD: "sad", BORED: "idle" };
const THINGS = ["tv", "radio", "lamp", "window", "refrigerator", "box", "door"] as const;
/** Nhà của Lucy ở bản đồ họa nhẹ: Lucy, ti vi đang chiếu và đồ đạc đang ra sao. */
export function House2D({ lucy, items }: { lucy: Lucy; items: WornItem[] }) {
  const h = lucy.house.shown, act = actNow(lucy.house), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; if (!h.tv || !el) return; const v = tvVideo(); el.appendChild(v); return () => { if (v.parentNode === el) el.removeChild(v); }; }, [h.tv]);
  const mood: Mood = h.asleep || act === "sleep" ? "sleepy" : act === "cry" ? "sad" : ["laugh", "dance", "sing", "jump", "hug", "smile"].includes(act) ? "cheer" : ["eat", "drink", "watch", "listen", "guitar", "read"].includes(act) ? "happy" : MOOD[lucy.feel.id];
  const facts = [...THINGS.filter((k) => h[k]).map((k) => t(`life.fact.${k}`)), ...(h.hand ? [t("life.fact.hand", { x: nounVi(h.hand.w) })] : []), ...(h.table.length ? [t("life.fact.table", { x: h.table.map((x) => nounVi(x.w)).join(", ") })] : [])];
  return (
    <div className="house-2d">
      <Mascot mood={mood} size={120} items={items} />
      {h.tv && <div ref={box} className="tv" />}
      {facts.length > 0 && <ul aria-label={t("life.ask.state")}>{facts.map((f) => <li key={f} className="pill">{f}</li>)}</ul>}
    </div>
  );
}
