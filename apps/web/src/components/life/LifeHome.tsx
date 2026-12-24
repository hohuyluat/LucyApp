"use client";
import { useState } from "react";
import { npcById } from "@lucy/game-engine";
import { t } from "@/i18n";
import { useDoing } from "@/lib/use-doing";
import { useLife } from "@/lib/use-life";
import { GameButton } from "@/components/ui/GameButton";
import { Talk } from "./Talk";
import { TownLife } from "./TownLife";
import { WordPop } from "./WordPop";

/** Đời sống của Lucy ở bản đồ họa nhẹ (2D): cùng nội dung với bảng trong thị trấn 3D. */
export function LifeHome() {
  const life = useLife(), d = useDoing(life, "TOWN"), [npc, setNpc] = useState<string | null>(null);
  if (!life.on) return null;
  return (
    <section className="card flex flex-col gap-3" aria-labelledby="life-h">
      <h2 id="life-h" className="page-title !text-xl">{t("life.title")}</h2>
      {d.pop && <WordPop w={d.pop.w} title={d.pop.title} onClose={d.closePop} />}
      {d.note && <p role="alert" style={{ color: "var(--bad)" }}>{d.note}</p>}
      {npc ? <><h3 className="font-black">{npcById(npc)!.name}</h3><Talk key={npc} npc={npc} place="TOWN" auto /><GameButton block variant="alt" onClick={() => setNpc(null)}>{t("life.back")}</GameButton></>
        : <TownLife life={life} word={d.focus} busy={d.busy} onThing={d.pick} onAct={(a) => void d.doAct(a)} onTalk={setNpc} />}
    </section>
  );
}
