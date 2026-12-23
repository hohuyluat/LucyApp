"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Me } from "@/lib/api";

const LINKS = [["/admin", "admin.nav.metrics"], ["/admin/lessons", "admin.nav.lessons"], ["/admin/import", "admin.nav.import"], ["/admin/reports", "admin.nav.reports"], ["/admin/shop", "admin.nav.shop"], ["/admin/users", "admin.nav.users"], ["/admin/feedback", "admin.nav.feedback"], ["/admin/audit", "admin.nav.audit"]] as const;

/** US-8.1: chỉ role=admin; người khác thấy 403 (API cũng chặn độc lập ở server). */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [state, setState] = useState<"loading" | "ok" | "denied" | "anon">("loading");
  useEffect(() => { api<Me>("/api/me").then((m) => setState(m.role === "admin" ? "ok" : "denied")).catch((e) => setState(e instanceof ApiError && e.status === 401 ? "anon" : "denied")); }, []);
  if (state === "loading") return <main className="p-6 text-center" role="status">{t("common.loading")}</main>;
  if (state !== "ok") return <main className="p-8 text-center flex flex-col gap-3 items-center"><h1 className="text-2xl font-extrabold">403</h1><p>{t("admin.denied")}</p><Link className="btn3d" href="/">{t("common.home")}</Link></main>;
  return (
    <div className="mx-auto max-w-5xl p-4 flex flex-col gap-4">
      <nav aria-label={t("admin.nav.label")} className="flex gap-2 flex-wrap items-center">
        <Link href="/" className="pill">← {t("common.home")}</Link>
        {LINKS.map(([h, k]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className={`btn3d sm ${path === h ? "" : "alt"}`}>{t(k)}</Link>)}
      </nav>
      <div id="main">{children}</div>
    </div>
  );
}
