import { NextResponse } from "next/server";
import { windowsPackage } from "@/server/download";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Cho giao diện biết có gói tải Windows hay không. Bên trong chính app Windows tự chạy thì không hiện nút. */
export async function GET() {
  const offlineApp = process.env.LUCY_OFFLINE_APP === "1";
  const w = offlineApp ? null : await windowsPackage();
  return NextResponse.json(
    { offline_app: offlineApp, windows: w && w.available ? { size_mb: Math.round(w.size / 1048576), version: w.version } : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
