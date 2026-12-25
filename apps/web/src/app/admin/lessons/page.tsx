"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface Row { lesson_id: string; zone: string; difficulty: number; title_vi: string; state: "DRAFT" | "REVIEWED" | "PUBLISHED"; qa: "PASS" | "WARN" | "FAIL"; image_pct: number; audio_file_pct: number; clip_pct: number; open_reports: number }
const QA_COLOR = { PASS: "var(--brand)", WARN: "var(--warn)", FAIL: "var(--bad)" } as const;

export default function LessonsAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ zone: "", state: "", qa: "" });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = () => api<{ lessons: Row[] }>("/api/admin/lessons").then((d) => setRows(d.lessons)).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error")));
  useEffect(() => { void load(); }, []);
  const bulk = async (publish: boolean) => {
    setBusy(true); setMsg("");
    try {
      const ids = [...picked];
      let done = 0;
      const failed: string[] = [];
      for (let i = 0; i < ids.length; i += 50) {
        const r = await api<{ done: string[]; failed: { lesson_id: string; message: string }[] }>("/api/admin/lessons/bulk", "POST", { ids: ids.slice(i, i + 50), publish });
        done += r.done.length;
        failed.push(...r.failed.map((f) => `${f.lesson_id}: ${f.message}`));
      }
      setMsg(`${t("admin.lessons.bulk_done", { n: done, failed: failed.length })} ${failed.slice(0, 5).join(" · ")}`);
      setPicked(new Set()); setChecked(false);
      await load();
    } catch (e) { setMsg(e instanceof ApiError ? e.message : t("common.network_error")); }
    finally { setBusy(false); }
  };
  if (err) return <p role="alert">{err}</p>;
  if (!rows) return <p role="status">{t("common.loading")}</p>;
  const zones = [...new Set(rows.map((r) => r.zone))];
  const list = rows.filter((r) => (!f.zone || r.zone === f.zone) && (!f.state || r.state === f.state) && (!f.qa || r.qa === f.qa));
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-extrabold">{t("admin.nav.lessons")} ({list.length}/{rows.length})</h1>
      <div className="flex gap-2 flex-wrap">
        <select className="input !w-auto" aria-label={t("admin.lessons.zone")} value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })}><option value="">{t("admin.all")}</option>{zones.map((z) => <option key={z}>{z}</option>)}</select>
        <select className="input !w-auto" aria-label={t("admin.lessons.state")} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">{t("admin.all")}</option>{["DRAFT", "REVIEWED", "PUBLISHED"].map((z) => <option key={z} value={z}>{t(`admin.state.${z}`)}</option>)}</select>
        <select className="input !w-auto" aria-label="QA" value={f.qa} onChange={(e) => setF({ ...f, qa: e.target.value })}><option value="">QA</option>{["PASS", "WARN", "FAIL"].map((z) => <option key={z}>{z}</option>)}</select>
      </div>
      <div className="card flex gap-3 flex-wrap items-center">
        <label className="text-sm flex gap-2 items-center"><input type="checkbox" checked={list.length > 0 && list.every((r) => picked.has(r.lesson_id))} onChange={(e) => setPicked(e.target.checked ? new Set(list.map((r) => r.lesson_id)) : new Set())} />{t("admin.lessons.pick_all", { n: list.length })}</label>
        <label className="text-sm flex gap-2 items-center"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{t("admin.lessons.i_checked")}</label>
        <button className="btn3d sm" disabled={busy || !checked || picked.size === 0} onClick={() => void bulk(true)}>{t("admin.lessons.bulk_publish", { n: picked.size })}</button>
        <button className="btn3d sm alt" disabled={busy || picked.size === 0} onClick={() => void bulk(false)}>{t("admin.lessons.bulk_unpublish")}</button>
      </div>
      {msg && <p role="status">{msg}</p>}
      {rows.length === 0 && <p className="card">{t("admin.lessons.empty")}</p>}
      <div className="card overflow-x-auto !p-2"><table className="w-full text-sm">
        <thead><tr className="text-left"><th scope="col">ID</th><th scope="col">{t("admin.lessons.zone")}</th><th scope="col">{t("admin.lessons.title")}</th><th scope="col">{t("admin.lessons.state")}</th><th scope="col">QA</th><th scope="col">{t("admin.lessons.image")}</th><th scope="col">{t("admin.lessons.audio")}</th><th scope="col">{t("admin.lessons.clip")}</th><th scope="col">{t("admin.lessons.reports")}</th></tr></thead>
        <tbody>{list.map((r) => (
          <tr key={r.lesson_id} className="border-t" style={{ borderColor: "var(--line)" }}>
            <td className="p-2"><input type="checkbox" className="mr-2" aria-label={t("admin.lessons.pick", { id: r.lesson_id })} checked={picked.has(r.lesson_id)} onChange={() => setPicked((s) => { const n = new Set(s); if (!n.delete(r.lesson_id)) n.add(r.lesson_id); return n; })} /><Link href={`/admin/lessons/${r.lesson_id}`} className="underline">{r.lesson_id}</Link></td><td>{r.zone}·{r.difficulty}</td><td>{r.title_vi}</td><td>{t(`admin.state.${r.state}`)}</td>
            <td><b style={{ color: QA_COLOR[r.qa] }}>{r.qa}</b></td><td>{r.image_pct}%</td><td>{r.audio_file_pct}%</td><td>{r.clip_pct}%</td><td>{r.open_reports || ""}</td>
          </tr>))}</tbody>
      </table></div>
    </div>
  );
}
