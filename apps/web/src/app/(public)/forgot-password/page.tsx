"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { GameButton } from "@/components/ui/GameButton";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api("/api/auth/forgot", "POST", { email }); setDone(true); } catch (x) { setErr(x instanceof ApiError ? x.message : t("common.network_error")); } finally { setBusy(false); }
  }
  return (
    <main id="main" className="flex flex-col gap-3">
      <h1 className="text-2xl font-extrabold">{t("forgot.title")}</h1>
      {done ? <p className="card" role="status">{t("forgot.sent")}</p> : (
        <form className="card flex flex-col gap-3" onSubmit={submit}>
          <p className="text-sm muted">{t("forgot.hint")}</p>
          <label className="flex flex-col gap-1 text-sm">{t("auth.email")}<input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
          <GameButton type="submit" loading={busy} block>{t("forgot.send")}</GameButton>
        </form>
      )}
      <a href="/" className="underline text-sm">{t("forgot.back")}</a>
    </main>
  );
}
