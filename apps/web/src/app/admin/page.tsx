"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { kpiStatusClient, type Kpis, type Ratio } from "@/lib/kpi-client";

const COLOR = { green: "var(--mint)", yellow: "var(--warn-dark)", red: "var(--bad)", unknown: "var(--line)" } as const;
const pct = (r: Ratio) => (r.value === null ? "—" : `${(r.value * 100).toFixed(1)}%`);

function Card({ label, value, n, status, target }: { label: string; value: string; n?: number; status: keyof typeof COLOR; target?: string }) {
  return (
    <div className="card" style={{ borderLeft: `6px solid ${COLOR[status]}` }}>
      <div className="text-sm muted">{label}</div>
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs muted">{target && t("admin.metrics.target", { v: target })}{n !== undefined && ` · n=${n}`}{n !== undefined && n < 30 && <b style={{ color: "var(--warn)" }}> · {t("admin.metrics.low_n")}</b>}</div>
    </div>
  );
}

export default function MetricsPage() {
  const [k, setK] = useState<Kpis | null>(null);
  const [err, setErr] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const load = (r = range) => api<Kpis>(`/api/admin/metrics${r.from ? `?from=${r.from}&to=${r.to}` : ""}`).then(setK).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error")));
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  if (err) return <p role="alert" className="card">{err}</p>;
  if (!k) return <p role="status">{t("common.loading")}</p>;
  const s = kpiStatusClient;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">{t("admin.nav.metrics")} <span className="text-sm muted">{k.range.from} → {k.range.to}</span></h1>
      <form className="flex gap-2 flex-wrap items-end" onSubmit={(e) => { e.preventDefault(); void load(range); }}>
        <label className="text-sm flex flex-col">{t("admin.from")}<input className="input" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="text-sm flex flex-col">{t("admin.to")}<input className="input" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <button className="btn3d sm">{t("admin.apply")}</button>
        <a className="btn3d sm alt" href={`/api/admin/metrics?format=csv${range.from ? `&from=${range.from}&to=${range.to}` : ""}`}>CSV</a>
      </form>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card label={t("admin.metrics.completion")} value={pct(k.completion_rate)} n={k.completion_rate.n} status={s("completion", k.completion_rate)} target="≥ 60%" />
        <Card label="D1" value={pct(k.retention.d1)} n={k.retention.d1.n} status={s("d1", k.retention.d1)} target="≥ 40%" />
        <Card label="D7" value={pct(k.retention.d7)} n={k.retention.d7.n} status={s("d7", k.retention.d7)} target="≥ 20%" />
        <Card label="D30" value={pct(k.retention.d30)} n={k.retention.d30.n} status={s("d30", k.retention.d30)} target="≥ 10%" />
        <Card label={t("admin.metrics.lesson_d1")} value={pct(k.retention_lesson.d1)} n={k.retention_lesson.d1.n} status="unknown" />
        <Card label={t("admin.metrics.lessons_per_day")} value={k.lessons_per_active_user_day.value?.toFixed(2) ?? "—"} n={k.lessons_per_active_user_day.n} status={s("lessons", k.lessons_per_active_user_day)} target="≥ 1.5" />
        <Card label={t("admin.metrics.buyers7")} value={pct(k.economy.buyers_7d)} n={k.economy.buyers_7d.n} status={s("buyers", k.economy.buyers_7d)} target="≥ 50%" />
        <Card label={t("admin.metrics.cap_hit")} value={pct(k.economy.cap_hit_rate)} n={k.economy.cap_hit_rate.n} status="unknown" />
        <Card label={t("admin.metrics.video_fallback")} value={pct(k.video_fallback_rate)} n={k.video_fallback_rate.n} status="unknown" />
      </div>
      <section className="card"><h2 className="sect mb-2">{t("admin.metrics.funnel")}</h2>
        <ol className="flex flex-col gap-1">{([["lesson_started", k.funnel.lesson_started], ["stage1", k.funnel.stage1], ["stage2", k.funnel.stage2], ["stage3", k.funnel.stage3], ["lesson_completed", k.funnel.lesson_completed]] as const).map(([n, v]) => (
          <li key={n} className="flex items-center gap-2"><span style={{ width: 150 }}>{t(`admin.funnel.${n}`)}</span><div className="bar flex-1"><i style={{ width: `${k.funnel.lesson_started ? Math.min(100, (v / k.funnel.lesson_started) * 100) : 0}%` }} /></div><b>{v}</b></li>
        ))}</ol>
      </section>
      <section className="card"><h2 className="sect mb-2">{t("admin.metrics.economy")}</h2><p>{t("admin.metrics.earned", { n: k.economy.coins_earned })} · {t("admin.metrics.spent", { n: k.economy.coins_spent })} · {t("admin.metrics.first_buy", { n: k.economy.median_days_to_first_purchase ?? "—" })}</p>
        <p className="text-sm muted">{t("admin.metrics.levels", { a: pct(k.level_distribution.lv5), b: pct(k.level_distribution.lv10), c: pct(k.level_distribution.max), n: k.level_distribution.total })}</p></section>
      <div className="grid md:grid-cols-2 gap-3">
        <section className="card"><h2 className="sect mb-2">{t("admin.metrics.top_wrong")}</h2>{k.top_wrong_words.length === 0 ? <p className="muted text-sm">{t("admin.empty")}</p> : <ul className="text-sm">{k.top_wrong_words.map((w) => <li key={w.word_id}>{w.word_id}: {w.wrong}/{w.total}</li>)}</ul>}</section>
        <section className="card"><h2 className="sect mb-2">{t("admin.metrics.top_reported")}</h2>{k.top_reported_words.length === 0 ? <p className="muted text-sm">{t("admin.empty")}</p> : <ul className="text-sm">{k.top_reported_words.map((w) => <li key={w.word_id}>{w.word_id}: {w.open}</li>)}</ul>}</section>
      </div>
      <section className="card overflow-x-auto"><h2 className="sect mb-2">{t("admin.metrics.daily")}</h2>
        <table className="text-sm w-full"><thead><tr className="text-left"><th scope="col">{t("admin.date")}</th><th scope="col">{t("admin.funnel.lesson_started")}</th><th scope="col">{t("admin.funnel.lesson_completed")}</th></tr></thead><tbody>{k.daily.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.started}</td><td>{d.completed}</td></tr>)}</tbody></table>
      </section>
    </div>
  );
}
