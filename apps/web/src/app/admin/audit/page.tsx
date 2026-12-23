"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface A { id: string; admin_id: string; action: string; target: string; reason: string | null; ts: string; diff: unknown }

export default function AuditAdmin() {
  const [rows, setRows] = useState<A[] | null>(null);
  const [action, setAction] = useState("");
  const [err, setErr] = useState("");
  const load = (a = action) => api<{ rows: A[] }>(`/api/admin/audit?limit=200${a ? `&action=${encodeURIComponent(a)}` : ""}`).then((d) => setRows(d.rows)).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error")));
  useEffect(() => { void load(""); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  if (err) return <p role="alert">{err}</p>;
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-extrabold">{t("admin.nav.audit")}</h1>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(); }}><input className="input" aria-label={t("admin.audit.action")} placeholder="lesson.publish, wallet.adjust…" value={action} onChange={(e) => setAction(e.target.value)} /><button className="btn3d sm">{t("admin.apply")}</button></form>
      {!rows ? <p role="status">{t("common.loading")}</p> : rows.length === 0 ? <p className="card">{t("admin.empty")}</p> : (
        <ul className="flex flex-col gap-2">{rows.map((r) => (
          <li key={r.id} className="card text-sm"><b>{r.action}</b> · {r.target} · <span className="muted">{r.admin_id === "cli" ? "CLI" : r.admin_id.slice(-6)} · {new Date(r.ts).toLocaleString("vi-VN")}</span>{r.reason && <div>“{r.reason}”</div>}
            {r.diff != null && <details><summary className="muted cursor-pointer">diff</summary><pre className="text-xs overflow-x-auto">{JSON.stringify(r.diff, null, 2)}</pre></details>}</li>))}</ul>
      )}
    </div>
  );
}
