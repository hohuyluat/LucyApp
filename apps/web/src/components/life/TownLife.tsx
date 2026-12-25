"use client";
import Link from "next/link";
import type { LifeAct } from "@lucy/game-engine";
import { t } from "@/i18n";
import type { Life } from "@/lib/use-life";
import { Art } from "@/components/ui/Art";
import { useState } from "react";
import type { StreetAct } from "@lucy/game-engine";
import { Street } from "./Street";
import { Acts, ClockChip, MOOD_ART, NeedBars, People, Things, Today } from "./Bits";

/** Bảng đời sống ở thị trấn: sức khỏe của Lucy, việc hôm nay, người đang ngoài phố, đồ vật để chạm. Mọi thứ làm được trong cảnh 3D đều có nút ở đây. */
export function TownLife({ life, word, busy, onThing, onAct, onTalk, onStreet, onScene }: { /** dựng cảnh của tình huống; `at` = số bước đã xong */ onScene?: (s: { id: string; at: number } | null) => void; /** nhân vật trong cảnh 3D làm theo bước của tình huống */ onStreet?: (a: StreetAct) => void; life: Life; word: string | null; busy: string | null; onThing: (w: string) => void; onAct: (a: LifeAct) => void; onTalk: (npc: string) => void }) {
  const [street, setStreet] = useState(false);
  if (street) return <Street onAct={onStreet} onScene={onScene} onQuit={() => setStreet(false)} />;
  if (!life.state) return <p role="status">{t("common.loading")}</p>;
  const s = life.state, stamps = s.rooms.filter((r) => r.stamped).length;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap"><ClockChip /><span className="pill"><Art emoji={MOOD_ART[s.mood]} size={22} />{t(`life.mood.${s.mood}`)}</span><span className="pill"><Art emoji="🏅" size={22} />{t("life.stamps", { a: stamps, b: s.rooms.length })}</span></div>
      <button type="button" className="cmd-dare" onClick={() => setStreet(true)}><Art emoji="🚦" size={34} /><span><b>{t("life.street.title")}</b><span className="vi">{t("life.street.card")}</span></span></button>
      <Link href="/folk" className="cmd-dare"><Art emoji="🪨" size={34} /><span><b>{t("folk.title")}</b><span className="vi">{t("folk.card")}</span></span></Link>
      <NeedBars s={s} />
      <Link href="/house" className="btn3d purple sm"><Art emoji="🏠" size={22} />{t("life.go_home")}</Link>
      <Today life={life} />
      <h3 className="font-extrabold">{t("life.people")}</h3><People life={life} onTalk={onTalk} />
      <h3 className="font-extrabold">{t("life.acts")}</h3><Acts life={life} place="TOWN" busy={busy} onAct={onAct} />
      <h3 className="font-extrabold">{t("life.things")}</h3><Things life={life} place="TOWN" on={word} onPick={onThing} />
    </div>
  );
}
