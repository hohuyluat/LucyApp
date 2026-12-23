"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface F { avg: number | null; n: number; by_group: { group: string; avg: number; n: number }[]; recent: { score: number; comment: string; lesson_id: string | null; milestone: number; created_at: string }[] }

export default function FeedbackAdmin() {
  const [d, setD] = useState<F | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<F>("/api/admin/feedback").then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))); }, []);
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p role="status">{t("common.loading")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-extrabold">{t("admin.nav.feedback")}</h1>
      <p className="card">{t("admin.feedback.avg", { v: d.avg?.toFixed(2) ?? "—", n: d.n })}{d.n < 30 && <b style={{ color: "var(--warn)" }}> · {t("admin.metrics.low_n")}</b>}</p>
      <section className="card"><h2 className="font-bold mb-1">{t("admin.feedback.by_group")}</h2>{d.by_group.map((g) => <div key={g.group} className="text-sm">{g.group}: {g.avg.toFixed(2)} (n={g.n})</div>)}</section>
      <section className="flex flex-col gap-2">{d.recent.map((r, i) => <div key={i} className="card text-sm">{"⭐".repeat(r.score)} · #{r.milestone} · {r.lesson_id ?? ""}{r.comment && <p>“{r.comment}”</p>}</div>)}</section>
    </div>
  );
}
