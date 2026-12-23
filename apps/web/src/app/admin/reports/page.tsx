"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface R { word_id: string; lesson_id: string; count: number; kinds: string[]; notes: string[]; last: string; hot: boolean }

export default function ReportsAdmin() {
  const [rows, setRows] = useState<R[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => api<{ rows: R[] }>("/api/admin/reports").then((d) => setRows(d.rows)).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))), []);
  useEffect(() => { void load(); }, [load]);
  const set = async (word_id: string, status: "FIXED" | "REJECTED") => { await api("/api/admin/reports", "POST", { word_id, status }); await load(); };
  if (err) return <p role="alert">{err}</p>;
  if (!rows) return <p role="status">{t("common.loading")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-extrabold">{t("admin.nav.reports")}</h1>
      {rows.length === 0 && <p className="card">{t("admin.reports.empty")}</p>}
      {rows.map((r) => (
        <div key={r.word_id} className="card flex flex-col gap-1" style={{ borderLeft: r.hot ? "6px solid var(--bad)" : undefined }}>
          <div className="flex justify-between gap-2 flex-wrap"><b>{r.word_id}{r.hot && <span className="pill ml-2">🔥 {t("admin.reports.hot")}</span>}</b><span>{t("admin.reports.count", { n: r.count })}</span></div>
          <div className="text-sm muted">{r.kinds.map((k) => t(`report.kinds.${k}`)).join(", ")}</div>
          {r.notes.map((n, i) => <p key={i} className="text-sm">“{n}”</p>)}
          <div className="flex gap-2 mt-1"><a className="btn3d sm alt" href={`/admin/lessons/${r.lesson_id}`}>{t("admin.reports.open_lesson")}</a><button className="btn3d sm" onClick={() => set(r.word_id, "FIXED")}>{t("admin.reports.fixed")}</button><button className="btn3d sm alt" onClick={() => set(r.word_id, "REJECTED")}>{t("admin.reports.reject")}</button></div>
        </div>
      ))}
    </div>
  );
}
