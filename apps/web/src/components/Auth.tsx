"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { GameButton } from "./ui/GameButton";
import { Mascot } from "./ui/Mascot";
import { Note } from "./ui/Note";

/** US-1.2/1.3/1.4/1.11: đăng ký/đăng nhập; nút Google chỉ hiện khi máy chủ bật; mã mời khi beta kín. */
export function Auth({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [f, setF] = useState({ email: "", password: "", display_name: "", accept: false, invite: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    fetch("/api/auth/providers").then((r) => r.json()).then((d) => setGoogle(!!d.google)).catch(() => setGoogle(false));
    const q = new URLSearchParams(location.search).get("auth_error");
    if (q) setErr(t("auth.google_failed"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (mode === "register") await api("/api/auth/register", "POST", { email: f.email, password: f.password, display_name: f.display_name, accept_terms: f.accept, invite_code: f.invite || undefined });
      else await api("/api/auth/login", "POST", { email: f.email, password: f.password });
      onDone();
    } catch (x) { setErr(x instanceof ApiError ? x.message.replace(/^EMAIL_TAKEN: /, "") : t("common.network_error")); }
    finally { setBusy(false); }
  }
  return (
    <main id="main" className="mx-auto max-w-md md:max-w-4xl p-4 min-h-screen grid content-center gap-x-10 gap-y-4 md:grid-cols-2 md:items-center">
      <div className="text-center pt-6 flex flex-col items-center md:row-span-3"><div className="stage-art"><div className="bob"><Mascot mood="happy" size={180} /></div></div><h1 className="text-5xl font-black mt-2 text-[var(--primary)]">Lucy</h1><p className="muted text-lg">{t("auth.tagline")}</p></div>
      <form onSubmit={submit} className="card flex flex-col gap-3 !p-5 !pt-9 ![background:var(--awning),var(--card)]">
        {mode === "register" && (<label className="flex flex-col gap-1 text-sm font-bold">{t("auth.display_name")}<input className="input" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} required minLength={2} maxLength={20} autoComplete="nickname" /></label>)}
        <label className="flex flex-col gap-1 text-sm font-bold">{t("auth.email")}<input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoComplete="email" /></label>
        <label className="flex flex-col gap-1 text-sm font-bold">{t("auth.password")}<input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
        {mode === "register" && (<label className="flex flex-col gap-1 text-sm font-bold">{t("auth.invite")}<input className="input" value={f.invite} onChange={(e) => setF({ ...f, invite: e.target.value.toUpperCase() })} maxLength={40} autoComplete="off" /></label>)}
        {mode === "register" && (<label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={f.accept} onChange={(e) => setF({ ...f, accept: e.target.checked })} className="mt-1 w-5 h-5" required /><span>{t("auth.accept_prefix")} <a href="/terms" target="_blank" rel="noreferrer">{t("legal.terms")}</a> {t("auth.and")} <a href="/privacy" target="_blank" rel="noreferrer">{t("legal.privacy")}</a>.</span></label>)}
        {err && <Note bad>{err}</Note>}
        <GameButton type="submit" loading={busy} block>{mode === "register" ? t("auth.register_cta") : t("auth.login_cta")}</GameButton>
        {google && <a className="btn3d alt block" href="/api/auth/google">{t("auth.google")}</a>}
        {mode === "login" && <Link href="/forgot-password" className="text-sm text-center underline">{t("auth.forgot")}</Link>}
      </form>
      <button className="underline text-sm muted min-h-[44px]" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>{mode === "login" ? t("auth.to_register") : t("auth.to_login")}</button>
      <nav className="flex gap-3 justify-center text-xs muted" aria-label={t("legal.nav")}><a href="/terms">{t("legal.terms")}</a><a href="/privacy">{t("legal.privacy")}</a><a href="/contact">{t("legal.contact")}</a></nav>
    </main>
  );
}
