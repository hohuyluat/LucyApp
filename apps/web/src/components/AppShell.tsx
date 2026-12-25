"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { useSession } from "./SessionProvider";
import { Art } from "./ui/Art";
import { LucyFace, Mascot } from "./ui/Mascot";
import { DownloadApp } from "./DownloadApp";

const NAV = [
  { href: "/", key: "nav.play", icon: "🎮" }, { href: "/shop", key: "nav.shop", icon: "🛍️" },
  { href: "/inventory", key: "nav.inventory", icon: "🎒" }, { href: "/profile", key: "nav.profile", icon: "🧑" },
];

/** US-3.4: khung ứng dụng — BottomNav (mobile) / Sidebar cố định (≥ md, thu gọn ở tablet); banner offline (US-10.1); ẩn khi đang trong bài học (immersive). */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { me, immersive, onStage } = useSession();
  const wide = (c: string) => (onStage ? "" : c); // có cảnh 3D: sidebar luôn thu gọn để nhường chỗ cho thế giới
  const [online, setOnline] = useState(true);
  useEffect(() => { setOnline(navigator.onLine); const u = () => setOnline(true), d = () => setOnline(false); window.addEventListener("online", u); window.addEventListener("offline", d); return () => { window.removeEventListener("online", u); window.removeEventListener("offline", d); }; }, []);
  const items = [...NAV.slice(0, 1), ...(me.flags.exam_enabled ? [{ href: "/exam", key: "nav.exam", icon: "📋" }] : []), ...(me.flags.arcade_enabled ? [{ href: "/arcade", key: "nav.arcade", icon: "🕹️" }] : []), ...NAV.slice(1), ...(me.flags.leaderboard_enabled ? [{ href: "/leaderboard", key: "nav.leaderboard", icon: "🏆" }] : []), ...(me.role === "admin" ? [{ href: "/admin", key: "nav.admin", icon: "🛠️" }] : [])];
  // điện thoại: tối đa 6 mục, riêng Quản trị luôn có mặt (mục thứ 7, chỉ admin thấy)
  const tabs = [...items.filter((n) => n.href !== "/admin").slice(0, 6), ...items.filter((n) => n.href === "/admin")];
  return (
    <div>
      {!immersive && (
        <nav aria-label={t("nav.main")} className={`sidebar ${onStage ? "rail" : ""} hidden md:flex flex-col gap-2 fixed inset-y-0 left-0 z-30 w-24 p-2 overflow-y-auto ${wide("lg:w-64 lg:p-4")}`}>
          <div className={`flex items-center justify-center gap-2 py-2 mb-2 ${wide("lg:justify-start")}`}>
            <LucyFace size={48} /><span className={`hidden ${wide("lg:inline")} text-3xl font-black tracking-tight`} style={{ color: "var(--pink-dark)" }}>Lucy</span>
          </div>
          {items.map((n) => <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined} className="nav-item"><Art emoji={n.icon} size={30} /><span>{t(n.key)}</span></Link>)}
          <div className="mt-auto flex flex-col items-center gap-3 pt-4">
            <DownloadApp variant="nav" />
            <div className={`bob hidden ${wide("lg:block")} [@media(max-height:700px)]:!hidden`}><Mascot mood="happy" size={132} items={me.equipped} /></div>
            <div className={`flex flex-col gap-2 items-center ${wide("lg:flex-row")}`}>
              <span className="pill text-sm"><Art emoji="🪙" size={20} />{me.wallet.coins}<span className="sr-only">{t("common.coins")}</span></span>
              <span className="pill text-sm"><Art emoji="🔥" size={20} />{me.streak.current}<span className="sr-only">{t("hud.streak")}</span></span>
            </div>
          </div>
        </nav>
      )}
      <div className={`min-w-0 has-bottom-nav ${immersive ? "" : `md:ml-24 ${wide("lg:ml-64")}`}`} style={{ paddingBottom: immersive ? 0 : "calc(5.5rem + var(--safe-b))" }}>
        {!online && <div className="banner off" role="status">{t("pwa.offline")}</div>}
        {children}
      </div>
      {!immersive && (
        <nav aria-label={t("nav.main")} className="tabbar md:hidden fixed bottom-0 left-0 right-0 px-1.5 pt-2 flex gap-0.5 justify-around z-30" style={{ paddingBottom: "calc(.45rem + var(--safe-b))" }}>
          {tabs.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined} className={`nav-item stacked flex-1 ${tabs.length > 6 ? "dense" : ""}`}>
              <Art emoji={n.icon} size={28} /><span>{t(n.key)}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
