"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { SCENE_CREDITS } from "@/lib/scene-credits";

interface Topic { kind: string; title: string; by: string; license: string; url: string; license_url?: string }
interface Row { type: string; license: string; attribution: string; count: number }

/** US-2.12/10.4: trang nguồn dữ liệu — đọc từ dữ liệu đã publish, không gõ tay. */
export default function SourcesPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [world, setWorld] = useState<Omit<Row, "type">[]>([]);
  const [exam, setExam] = useState<Omit<Row, "type">[]>([]);
  const [err, setErr] = useState(false);
  useEffect(() => { fetch("/api/sources").then((r) => r.json()).then((d) => { setRows(d.rows); setTopics(d.topics ?? []); setWorld(d.world ?? []); setExam(d.exam ?? []); }).catch(() => setErr(true)); }, []);
  return (
    <main id="main" className="flex flex-col gap-3">
      <h1 className="page-title">{t("legal.sources")}</h1>
      <p className="muted text-sm">{t("sources.intro")}</p>
      <p className="text-sm">{t("sources.art")} <a href="/art/LICENSE.txt">{t("sources.art_license")}</a></p>
      {err && <p role="alert">{t("common.network_error")}</p>}
      {!rows && !err && <p role="status">{t("common.loading")}</p>}
      {rows && (
        <div className="card overflow-x-auto !p-2" tabIndex={0} role="region" aria-label={t("sources.table")}><table className="w-full text-sm">
          <thead><tr className="text-left"><th scope="col" className="p-2">{t("sources.type")}</th><th scope="col" className="p-2">{t("sources.license")}</th><th scope="col" className="p-2">{t("sources.attribution")}</th><th scope="col" className="p-2">{t("sources.count")}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t" style={{ borderColor: "var(--line)" }}><td className="p-2">{r.type}</td><td className="p-2">{r.license}</td><td className="p-2">{r.attribution}</td><td className="p-2">{r.count}</td></tr>)}</tbody>
        </table></div>
      )}
      {world.length > 0 && <>
        <h2 className="sect mt-3">{t("sources.world")}</h2><p className="muted text-sm">{t("sources.world_intro")}</p>
        <ul className="list-disc pl-5 text-sm">{world.map((w) => <li key={w.license + w.attribution}>{w.attribution} · {w.license} · {t("sources.n_items", { n: w.count })}</li>)}</ul>
      </>}
      {exam.length > 0 && <>
        <h2 className="sect mt-3">{t("sources.exam")}</h2><p className="muted text-sm">{t("sources.exam_intro")}</p>
        <ul className="list-disc pl-5 text-sm">{exam.map((w) => <li key={w.license + w.attribution}>{w.attribution} · {w.license} · {t("sources.n_items", { n: w.count })}</li>)}</ul>
      </>}
      <h2 className="sect mt-3">{t("sources.scene")}</h2><p className="muted text-sm">{t("sources.scene_intro")}</p>
      <ul className="list-disc pl-5 text-sm">{SCENE_CREDITS.map((c) => <li key={c.url}><a href={c.url} lang="en" className="underline">{c.title}</a> · {c.by} · {c.license}</li>)}</ul>
      {topics.length > 0 && <>
        <h2 className="sect mt-3">{t("sources.topics")}</h2><p className="muted text-sm">{t("sources.topics_intro")}</p>
        <div className="card overflow-x-auto !p-2" tabIndex={0} role="region" aria-label={t("sources.topics")}><table className="w-full text-sm">
          <thead><tr className="text-left"><th scope="col" className="p-2">{t("sources.type")}</th><th scope="col" className="p-2">{t("sources.name")}</th><th scope="col" className="p-2">{t("sources.attribution")}</th><th scope="col" className="p-2">{t("sources.license")}</th></tr></thead>
          <tbody>{topics.map((r) => <tr key={r.kind + r.url} className="border-t" style={{ borderColor: "var(--line)" }}><td className="p-2">{t(`sources.k_${r.kind}`)}</td><td className="p-2"><a href={r.url} lang="en">{r.title}</a></td><td className="p-2">{r.by}</td><td className="p-2">{r.license_url ? <a href={r.license_url}>{r.license}</a> : r.license}</td></tr>)}</tbody>
        </table></div>
      </>}
    </main>
  );
}
