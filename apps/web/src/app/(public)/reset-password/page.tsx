"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { GameButton } from "@/components/ui/GameButton";

function Form() {
  const token = useSearchParams().get("token") ?? "";
  const [pw, setPw] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api("/api/auth/reset", "POST", { token, password: pw }); setDone(true); } catch (x) { setErr(x instanceof ApiError ? x.message : t("common.network_error")); } finally { setBusy(false); }
  }
  if (!token) return <p className="card" role="alert">{t("reset.invalid")}</p>;
  return done ? (
    <div className="card flex flex-col gap-3" role="status"><p>{t("reset.done")}</p><a className="btn3d" href="/">{t("reset.login")}</a></div>
  ) : (
    <form className="card flex flex-col gap-3" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-sm">{t("reset.new_password")}<input className="input" type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
      {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      <GameButton type="submit" loading={busy} block>{t("reset.submit")}</GameButton>
    </form>
  );
}
export default function ResetPage() {
  return <main id="main" className="flex flex-col gap-3"><h1 className="text-2xl font-extrabold">{t("reset.title")}</h1><Suspense fallback={null}><Form /></Suspense></main>;
}
