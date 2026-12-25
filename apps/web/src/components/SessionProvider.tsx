"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Me } from "@/lib/api";
import { configureEvents } from "@/lib/events";
import { applyStyle, restoreStyle } from "@/lib/style";
import { Auth } from "./Auth";
import { Onboarding } from "./Onboarding";
import { GameButton } from "./ui/GameButton";
import { Mascot } from "./ui/Mascot";
import { Modal } from "./ui/Modal";

interface Ctx { me: Me; refresh: () => Promise<void>; logout: () => Promise<void>; immersive: boolean; setImmersive: (v: boolean) => void; /** trang đang có cảnh 3D phủ màn hình */ onStage: boolean; setOnStage: (v: boolean) => void }
const SessionCtx = createContext<Ctx | null>(null);
export const useSession = () => { const c = useContext(SessionCtx); if (!c) throw new Error("useSession must be used inside SessionProvider"); return c; };

/** Tải hồ sơ một lần, xử lý: chưa đăng nhập → Auth; chưa onboarding → Onboarding; điều khoản đổi → xin đồng ý lại (US-10.4). */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const [immersive, setImmersive] = useState(false);
  const [onStage, setOnStage] = useState(false);

  const refresh = useCallback(async () => {
    try { const m = await api<Me>("/api/me"); applyStyle(m.settings); setMe(m); setErr(""); }
    catch (e) { if (e instanceof ApiError && e.status === 401) setMe(null); else setErr(e instanceof ApiError ? e.message : t("common.network_error")); }
  }, []);
  useEffect(() => { restoreStyle(); void refresh(); }, [refresh]);
  // Máy chủ/DB chưa sẵn sàng (vừa khởi động…): tự thử lại sau vài giây thay vì để người dùng kẹt ở màn hình lỗi
  useEffect(() => { if (me !== undefined || !err) return; const id = setTimeout(() => void refresh(), 4000); return () => clearTimeout(id); }, [me, err, refresh]);
  useEffect(() => {
    if (!me) return;
    configureEvents({ optOut: !!me.settings.analytics_opt_out });
    document.documentElement.dataset.reduced = me.settings.reduced_effects ? "1" : "0";
  }, [me]);

  const logout = useCallback(async () => { await api("/api/auth/logout", "POST").catch(() => {}); setMe(null); }, []);
  const value = useMemo(() => (me ? { me, refresh, logout, immersive, setImmersive, onStage, setOnStage } : null), [me, refresh, logout, immersive, onStage]);

  if (me === undefined) return (
    <main className="p-8 min-h-screen flex flex-col items-center justify-center text-center gap-2" role="status" aria-live="polite">
      <div className="bob"><Mascot mood={err ? "sleepy" : "idle"} size={112} /></div>
      <p className="font-extrabold text-lg">{err ? t("common.server_wait") : t("common.loading")}</p>
      {err && <p className="muted text-sm max-w-sm">{err}</p>}
      {err && <p className="muted text-xs max-w-sm">{t("common.server_wait_hint")}</p>}
      {err && <div className="mt-3"><GameButton onClick={() => void refresh()}>{t("common.retry")}</GameButton></div>}
    </main>
  );
  if (me === null) return <Auth onDone={() => { setMe(undefined); void refresh(); }} />;
  if (!me.onboarded) return <Onboarding me={me} onDone={refresh} />;
  return (
    <SessionCtx.Provider value={value!}>
      {children}
      {me.consent.required && <ConsentModal version={me.consent.terms_version} onDone={refresh} />}
    </SessionCtx.Provider>
  );
}

function ConsentModal({ version, onDone }: { version: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={t("consent.title")} dismissible={false}>
      <h2 className="text-lg font-extrabold mb-2">{t("consent.title")}</h2>
      <p className="mb-3 text-sm">{t("consent.body")} <a href="/terms" target="_blank" rel="noreferrer">{t("legal.terms")}</a> · <a href="/privacy" target="_blank" rel="noreferrer">{t("legal.privacy")}</a></p>
      <GameButton block loading={busy} onClick={async () => { setBusy(true); try { await api("/api/me/consent", "POST", { terms_version: version }); onDone(); } finally { setBusy(false); } }}>{t("consent.accept")}</GameButton>
    </Modal>
  );
}
