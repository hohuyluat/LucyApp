"use client";
import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { readTable } from "@/lib/table-file";

interface Report { dry_run: boolean; total_rows: number; lessons: { lesson_id: string; zone: string }[]; words_added: number; errors: { line: number; message: string }[]; duplicates: string[]; leftovers: Record<string, string[]> }

/** US-8.9: tải file mẫu → chọn file → kiểm tra → nhập (bài luôn ở dạng bản nháp). */
export default function ImportAdmin() {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [license, setLicense] = useState("");
  const [attribution, setAttribution] = useState("");
  const [rights, setRights] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    setRows(null); setReport(null); setErr("");
    if (!file) return;
    try { setRows(await readTable(file)); } catch { setErr(t("admin.import.bad_file")); }
  };
  const send = async (dry_run: boolean) => {
    setBusy(true); setErr("");
    try { setReport(await api<Report>("/api/admin/import", "POST", { rows, license, attribution, dry_run })); }
    catch (x) { setReport(null); setErr(x instanceof ApiError ? x.message : t("common.network_error")); }
    finally { setBusy(false); }
  };
  const ready = !!rows?.length && !!license.trim() && !!attribution.trim() && rights && !busy;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">{t("admin.nav.import")}</h1>
      <section className="card flex flex-col gap-2">
        <h2 className="font-bold">{t("admin.import.step_template")}</h2>
        <p className="muted text-sm">{t("admin.import.template_help")}</p>
        <div className="flex gap-2 flex-wrap">
          <a className="btn3d sm" href="/templates/lucy-tu-vung-mau.xlsx" download>{t("admin.import.template_xlsx")}</a>
          <a className="btn3d sm alt" href="/templates/lucy-tu-vung-mau.csv" download>{t("admin.import.template_csv")}</a>
        </div>
      </section>
      <section className="card flex flex-col gap-2">
        <h2 className="font-bold">{t("admin.import.step_upload")}</h2>
        <label className="text-sm flex flex-col gap-1">{t("admin.import.file")}<input className="input" type="file" accept=".csv,.xlsx" onChange={(e) => void pick(e.target.files?.[0])} /></label>
        {rows && <p className="text-sm" role="status">{t("admin.import.read", { n: rows.length })}</p>}
        <div className="grid md:grid-cols-2 gap-2">
          <label className="text-sm flex flex-col">{t("admin.import.license")}<input className="input" value={license} placeholder={t("admin.import.license_ph")} onChange={(e) => setLicense(e.target.value)} /></label>
          <label className="text-sm flex flex-col">{t("admin.import.attribution")}<input className="input" value={attribution} placeholder={t("admin.import.attribution_ph")} onChange={(e) => setAttribution(e.target.value)} /></label>
        </div>
        <label className="text-sm flex gap-2 items-center"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />{t("admin.import.rights")}</label>
        <div className="flex gap-2 flex-wrap">
          <button className="btn3d sm alt" disabled={!ready} onClick={() => void send(true)}>{t("admin.import.check")}</button>
          <button className="btn3d sm" disabled={!ready || !report?.dry_run || report.lessons.length === 0} onClick={() => void send(false)}>{t("admin.import.run")}</button>
        </div>
      </section>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      {report && (
        <section className="card flex flex-col gap-2" aria-live="polite">
          <h2 className="font-bold">{report.dry_run ? t("admin.import.preview") : t("admin.import.done")}</h2>
          <p>{t("admin.import.summary", { lessons: report.lessons.length, words: report.words_added, rows: report.total_rows })}</p>
          {report.duplicates.length > 0 && <p className="text-sm">{t("admin.import.duplicates", { n: report.duplicates.length })} {report.duplicates.slice(0, 30).join(", ")}</p>}
          {Object.entries(report.leftovers).map(([zone, words]) => <p key={zone} className="text-sm">{t("admin.import.leftover", { zone, n: words.length, need: 15 - (words.length % 15) })} {words.slice(0, 30).join(", ")}</p>)}
          {report.errors.length > 0 && <ul className="text-sm" style={{ color: "var(--bad)" }}>{report.errors.slice(0, 50).map((e) => <li key={`${e.line}-${e.message}`}>{t("admin.import.line", { n: e.line })} {e.message}</li>)}</ul>}
          {!report.dry_run && <Link className="btn3d sm self-start" href="/admin/lessons">{t("admin.import.review_now")}</Link>}
        </section>
      )}
    </div>
  );
}
