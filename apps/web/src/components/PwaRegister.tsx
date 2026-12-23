"use client";
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { GameButton } from "./ui/GameButton";

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const DISMISS_KEY = "lucy.install.dismissed";

/** US-10.1: đăng ký SW, gợi ý cài đặt (sau tương tác, nhớ lựa chọn "Để sau"), báo có bản mới. */
export function PwaRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [install, setInstall] = useState<BIPEvent | null>(null);
  const updating = useRef(false); // chỉ reload khi CHÍNH người dùng bấm "Cập nhật" (lần cài đầu clients.claim() không được làm trang tự tải lại giữa bài học)
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Dev: gỡ service worker/cache còn sót từ bản production từng chạy ở cùng cổng, nếu không sẽ phục vụ chunk cũ → lỗi khó hiểu
      void navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))).then(() => caches.keys()).then((ks) => Promise.all(ks.filter((k) => k.startsWith("lucy-")).map((k) => caches.delete(k)))).catch(() => {});
      return;
    }
    let reg: ServiceWorkerRegistration | undefined;
    navigator.serviceWorker.register("/sw.js").then((r) => {
      reg = r;
      if (r.waiting) setWaiting(r.waiting);
      r.addEventListener("updatefound", () => { const w = r.installing; w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) setWaiting(w); }); });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (updating.current && !reloaded) { reloaded = true; location.reload(); } });
    const onBip = (e: Event) => { e.preventDefault(); if (!localStorage.getItem(DISMISS_KEY)) setInstall(e as BIPEvent); };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => { window.removeEventListener("beforeinstallprompt", onBip); void reg; };
  }, []);
  return (
    <>
      {waiting && <div className="banner upd" role="status">{t("pwa.update")} <button className="underline font-extrabold min-h-[44px]" onClick={() => { updating.current = true; waiting.postMessage("SKIP_WAITING"); }}>{t("pwa.update_btn")}</button></div>}
      {install && (
        <div className="card flex items-center gap-2 fixed left-3 right-3 z-50" style={{ bottom: "calc(5.5rem + var(--safe-b))", maxWidth: 480, margin: "0 auto" }} role="dialog" aria-label={t("pwa.install")}>
          <span className="flex-1 text-sm">{t("pwa.install_hint")}</span>
          <GameButton size="sm" onClick={async () => { await install.prompt(); setInstall(null); }}>{t("pwa.install")}</GameButton>
          <GameButton size="sm" variant="alt" onClick={() => { localStorage.setItem(DISMISS_KEY, "1"); setInstall(null); }}>{t("pwa.dismiss")}</GameButton>
        </div>
      )}
    </>
  );
}
