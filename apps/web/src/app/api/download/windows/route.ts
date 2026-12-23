import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { WINDOWS_ZIP, windowsPackage, windowsZipPath } from "@/server/download";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Tải gói Windows. Hỗ trợ Range (file vài trăm MB: tải lại được khi đứt mạng) và HEAD. Đường dẫn cố định, không nhận tên file từ client. */
async function serve(req: Request, head: boolean): Promise<Response> {
  const pkg = await windowsPackage();
  if (!pkg.available || process.env.LUCY_OFFLINE_APP === "1") return NextResponse.json({ error: { code: "NOT_FOUND", message: "Chưa có gói tải" } }, { status: 404 });
  const base = {
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="${WINDOWS_ZIP}"`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    ...(pkg.sha256 ? { "X-Content-SHA256": pkg.sha256 } : {}),
  };
  let start = 0, end = pkg.size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
    else { start = Math.max(0, pkg.size - Number(m[2])); }
    if (start > end || start >= pkg.size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${pkg.size}` } });
    status = 206;
  }
  const headers: Record<string, string> = { ...base, "Content-Length": String(end - start + 1), ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${pkg.size}` } : {}) };
  if (head) return new Response(null, { status, headers });
  return new Response(Readable.toWeb(createReadStream(windowsZipPath(), { start, end })) as ReadableStream, { status, headers });
}
export const GET = (req: Request) => serve(req, false);
export const HEAD = (req: Request) => serve(req, true);
