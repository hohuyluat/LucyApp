"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Art } from "./ui/Art";

interface Info { offline_app: boolean; windows: { size_mb: number; version: string | null } | null }

/** Nút/thẻ tải app Windows chơi offline. Chỉ hiện khi server có gói (dist/Lucy-Windows.zip) và khi không ở trong chính app offline. */
export function DownloadApp({ variant = "card" }: { variant?: "card" | "nav" }) {
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => { fetch("/api/download", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setInfo).catch(() => setInfo(null)); }, []);
  const w = info?.windows;
  if (!w) return null;
  if (variant === "nav") {
    return <a href="/api/download/windows" download className="nav-item" title={t("download.title")}><Art emoji="📦" size={30} /><span>{t("download.nav")}</span></a>;
  }
  return (
    <section className="card hero-card flex flex-col gap-3 lg:col-span-2" aria-labelledby="dl-title">
      <div className="flex items-center gap-3">
        <Art emoji="📦" size={56} />
        <div className="min-w-0 flex-1">
          <h2 id="dl-title" className="font-extrabold text-lg">{t("download.title")}</h2>
          <p className="text-sm muted">{t("download.body")}</p>
          <p className="text-xs muted">{t("download.meta", { mb: w.size_mb, v: w.version ?? "—" })}</p>
        </div>
      </div>
      <a href="/api/download/windows" download className="btn3d warn lg block text-center">{t("download.btn")}</a>
      <details className="text-sm">
        <summary className="cursor-pointer font-bold min-h-[44px] flex items-center">{t("download.steps_title")}</summary>
        <ol className="list-decimal pl-5 flex flex-col gap-1 muted">
          <li>{t("download.step1")}</li>
          <li>{t("download.step2")}</li>
          <li>{t("download.step3")}</li>
          <li>{t("download.step4")}</li>
        </ol>
      </details>
    </section>
  );
}
