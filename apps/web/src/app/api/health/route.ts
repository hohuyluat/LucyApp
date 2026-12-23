import { NextResponse } from "next/server";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { db } = await getDb();
    await db.command({ ping: 1 });
    return NextResponse.json({ ok: true, db: "up", version: process.env.APP_VERSION ?? "dev", uptime_s: Math.round(process.uptime()) });
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
}
