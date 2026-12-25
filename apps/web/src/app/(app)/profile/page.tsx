"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Study } from "@/lib/api";
import { useSession } from "@/components/SessionProvider";
import { DownloadApp } from "@/components/DownloadApp";
import { StylePicker } from "@/components/StylePicker";
import { styleNow, type Style } from "@/lib/style";
import { StudyPlan, WordStats } from "@/components/StudyPlan";
import { GameButton } from "@/components/ui/GameButton";
import { Modal } from "@/components/ui/Modal";
import { Mascot } from "@/components/ui/Mascot";
import { Art } from "@/components/ui/Art";
import { Note } from "@/components/ui/Note";
import { Backdrop, useStage } from "@/components/three/Backdrop";
import { setViewPref, useView3D } from "@/lib/view3d";

type Toggle = "music" | "sfx" | "analytics_opt_out" | "reduced_effects" | "unlimited_time";

export default function ProfilePage() {
  const { me, refresh, logout } = useSession();
  const [name, setName] = useState(me.display_name);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const [proof, setProof] = useState("");
  const [opt, setOpt] = useState<Partial<Record<Toggle, boolean>>>({}); // cập nhật lạc quan: đổi ngay, hoàn lại nếu lỗi
  const view = useView3D(me), stage = useStage();
  const [study, setStudy] = useState<Study | null>(null);
  useEffect(() => { api<Study>("/api/review").then(setStudy).catch(() => {}); }, []); // phần phụ: lỗi thì ẩn thẻ này
  const say = (m: string, bad = false) => { setMsg(bad ? "" : m); setErr(bad ? m : ""); };

  async function patch(body: object, ok = t("profile.saved")) {
    try { await api("/api/me/settings", "PATCH", body); await refresh(); say(ok); } catch (e) { say(e instanceof ApiError ? e.message : t("common.network_error"), true); }
  }
  // vật liệu 3D dùng chung cả trang nên tải lại để tô màu mới
  async function restyle(s: Partial<Style>) {
    setBusy(true);
    try { await api("/api/me/settings", "PATCH", s); location.reload(); } catch (e) { setBusy(false); say(e instanceof ApiError ? e.message : t("common.network_error"), true); }
  }
  async function exportData() {
    setBusy(true);
    try {
      const r = await fetch("/api/me/export", { credentials: "same-origin" });
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: "lucy-data.json" });
      a.click(); URL.revokeObjectURL(url);
    } catch { say(t("common.network_error"), true); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await api("/api/me", "DELETE", me.auth.has_password ? { password: proof } : { confirm_email: proof }); location.href = "/"; }
    catch (e) { say(e instanceof ApiError ? e.message : t("common.network_error"), true); } finally { setBusy(false); }
  }
  const sw = (k: Toggle, label: string, hint?: string) => (
    <label className="flex items-center justify-between gap-3 min-h-[52px] py-1.5 font-bold border-b-2 border-dashed border-[var(--line)] last:border-b-0">
      <span>{label}{hint && <span className="block text-xs font-normal muted">{hint}</span>}</span>
      <input type="checkbox" className="switch" checked={opt[k] ?? !!me.settings[k]} onChange={async (e) => {
        const v = e.target.checked;
        setOpt((o) => ({ ...o, [k]: v }));
        if (k === "reduced_effects") document.documentElement.dataset.reduced = v ? "1" : "0";
        try { await api("/api/me/settings", "PATCH", { [k]: v }); await refresh(); say(t("profile.saved")); }
        catch (x) { if (k === "reduced_effects") document.documentElement.dataset.reduced = v ? "0" : "1"; say(x instanceof ApiError ? x.message : t("common.network_error"), true); }
        finally { setOpt((o) => { const n = { ...o }; delete n[k]; return n; }); }
      }} />
    </label>
  );
  return (
    <>
    <Backdrop on={stage} theme="house" items={me.equipped} />
    <main id="main" className={`page grid gap-4 items-start content-start ${stage ? "on-stage" : "max-w-5xl lg:p-8 lg:grid-cols-2"}`}>
      <h1 className="page-title wide-2"><Art emoji="🧑" size={40} />{t("nav.profile")}</h1>
      <section className="card hero-card flex gap-4 items-center wide-2"><span className="grid place-items-center shrink-0 rounded-full border-4 border-[var(--card)] bg-[var(--card-2)] shadow-[var(--shadow-sm)]"><Mascot mood="happy" size={84} items={me.equipped} /></span><div className="min-w-0 flex flex-col items-start gap-1"><div className="text-xl font-black leading-tight break-words">{me.display_name}</div><div className="text-sm muted break-all">{me.email}</div><div className="text-sm font-bold rounded-[var(--r-sm)] border-2 border-dashed border-[var(--line)] bg-[var(--card)] px-3 py-1">{t("profile.stats", { lv: me.level.level, xp: me.level.total_xp, n: me.stats.lessons_completed, best: me.streak.longest })}</div></div></section>
      {msg && <Note className="wide-2">{msg}</Note>}
      {err && <Note bad className="wide-2">{err}</Note>}

      {study && <section className="card flex flex-col gap-3 wide-2" aria-labelledby="p-words"><h2 id="p-words" className="sect">{t("review.words_title")}</h2><WordStats study={study} /><StudyPlan study={study} /></section>}

      <section className="card flex flex-col gap-3 wide-2" aria-labelledby="p-style">
        <h2 id="p-style" className="sect">{t("style.title")}</h2>
        <StylePicker value={styleNow()} onPick={(s) => void restyle(s)} disabled={busy} />
        <p className="text-xs muted text-center">{t("style.hint")}</p>
      </section>

      <DownloadApp />

      <section className="card flex flex-col gap-3" aria-labelledby="p-info">
        <h2 id="p-info" className="sect">{t("profile.info")}</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void patch({ display_name: name }); }}>
          <label className="flex-1"><span className="sr-only">{t("auth.display_name")}</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={20} required /></label>
          <GameButton type="submit" size="sm" disabled={name === me.display_name}>{t("common.save")}</GameButton>
        </form>
        <label className="flex flex-col gap-1 text-sm font-bold">{t("profile.target")}
          <select className="input" value={me.toeic_target ?? ""} onChange={(e) => void patch({ toeic_target: Number(e.target.value) })}><option value="" disabled>—</option>{[500, 750, 850].map((g) => <option key={g} value={g}>TOEIC {g}+</option>)}</select>
        </label>
      </section>

      <section className="card flex flex-col gap-1 wide-r2" aria-labelledby="p-set">
        <h2 id="p-set" className="sect mb-1">{t("profile.settings")}</h2>
        {sw("music", t("profile.music"))}{sw("sfx", t("profile.sfx"))}
        {sw("unlimited_time", t("profile.unlimited"), t("profile.unlimited_hint"))}
        {sw("reduced_effects", t("profile.reduced"), t("profile.reduced_hint"))}
        {view.available && (
          <label className="flex items-center justify-between gap-3 min-h-[52px] py-1.5 font-bold border-b-2 border-dashed border-[var(--line)] last:border-b-0">
            <span>{t("profile.light")}<span className="block text-xs font-normal muted">{t("profile.light_hint")}</span></span>
            <input type="checkbox" className="switch" checked={!view.on} onChange={(e) => setViewPref(e.target.checked ? "2d" : "3d")} />
          </label>
        )}
        {sw("analytics_opt_out", t("profile.optout"), t("profile.optout_hint"))}
      </section>

      <section className="card flex flex-col gap-3" aria-labelledby="p-acc">
        <h2 id="p-acc" className="sect mb-1">{t("profile.account")}</h2>
        <GameButton variant="alt" onClick={() => void logout()}>{t("profile.logout")}</GameButton>
        <GameButton variant="alt" onClick={async () => { await api("/api/auth/logout-all", "POST"); location.reload(); }}>{t("profile.logout_all")}</GameButton>
        <GameButton variant="alt" loading={busy} onClick={exportData}>{t("profile.export")}</GameButton>
        <GameButton variant="bad" onClick={() => setDel(true)}>{t("profile.delete")}</GameButton>
      </section>
      <nav className="text-xs muted flex flex-wrap gap-x-4 gap-y-1 justify-center wide-2 rounded-[var(--r-md)] bg-[var(--card)] px-3 py-2" aria-label={t("legal.nav")}>
        {["terms", "privacy", "virtual-items", "cookies", "sources", "contact"].map((p) => <a key={p} href={`/${p}`}>{t(`legal.${p}`)}</a>)}
      </nav>
      {del && (
        <Modal title={t("profile.delete")} onClose={() => setDel(false)}>
          <h2 className="text-lg font-extrabold mb-2">{t("profile.delete_title")}</h2>
          <p className="text-sm mb-3">{t("profile.delete_body")}</p>
          <label className="flex flex-col gap-1 text-sm mb-3">{me.auth.has_password ? t("profile.delete_pw") : t("profile.delete_email")}
            <input className="input" type={me.auth.has_password ? "password" : "email"} value={proof} onChange={(e) => setProof(e.target.value)} autoComplete={me.auth.has_password ? "current-password" : "off"} />
          </label>
          <GameButton block variant="bad" loading={busy} disabled={!proof} onClick={remove}>{t("profile.delete_confirm")}</GameButton>
        </Modal>
      )}
    </main>
    </>
  );
}
