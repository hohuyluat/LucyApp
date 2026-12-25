"use client";
import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { Oaq } from "@/components/folk/Oaq";
import { RpsGame } from "@/components/folk/RpsGame";
import { Art } from "@/components/ui/Art";

const TABS = ["oaq", "rps"] as const;
export default function FolkPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("oaq");
  return (
    <main id="main" className="page flex flex-col gap-4 max-w-4xl lg:p-8">
      <h1 className="page-title"><Art emoji="🪨" size={40} />{t("folk.title")}</h1>
      <p className="muted">{t("folk.intro")}</p>
      <div className="talk-modes" role="group" aria-label={t("folk.title")}>{TABS.map((x) => <button key={x} type="button" aria-pressed={tab === x} onClick={() => setTab(x)}>{t(`folk.${x}`)}</button>)}</div>
      {tab === "oaq" ? <Oaq /> : <RpsGame />}
      <Link href="/arcade" className="btn3d alt self-start">{t("folk.back")}</Link>
    </main>
  );
}
