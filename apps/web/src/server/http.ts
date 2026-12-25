import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";
import type { ObjectId } from "mongodb";
import { getDb, isDbUnavailable, type Database } from "./db";
import { AppError } from "./errors";
import { env } from "./env";
import { rateLimit } from "./ratelimit";
import { log, reportError } from "./log";
import { verifyAccess, ACCESS_TTL_S, REFRESH_TTL_S, type Tokens } from "./auth";

export const ACCESS_COOKIE = "lucy_at";
export const REFRESH_COOKIE = "lucy_rt";

export interface Ctx {
  req: NextRequest;
  db: Database;
  userId: ObjectId;
  role: "user" | "admin";
  requestId: string;
}

interface Opts<S extends ZodTypeAny | undefined> {
  /** mặc định true */
  auth?: boolean;
  body?: S;
  /** [số request, cửa sổ ms] theo user (hoặc IP khi chưa đăng nhập) */
  limit?: [number, number];
  admin?: boolean;
}

export function ip(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** US-0.6 #3: request ghi dùng cookie phải cùng Origin. */
export function checkOrigin(req: NextRequest): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) throw new AppError("FORBIDDEN", "Thiếu Origin");
  const allowed = new Set([env().APP_ORIGIN, ...env().APP_ORIGIN_EXTRA, req.nextUrl.origin]);
  // Dev mở qua IP LAN (điện thoại, máy khác): nextUrl.origin vẫn là localhost nên phải so với Host thật.
  // Production chỉ tin APP_ORIGIN/APP_ORIGIN_EXTRA/nextUrl, không tin Host.
  const host = req.headers.get("host");
  if (env().NODE_ENV !== "production" && host) allowed.add(`http://${host}`);
  if (!allowed.has(origin)) throw new AppError("FORBIDDEN", "Origin không hợp lệ");
}

export function errorResponse(e: unknown, requestId: string): NextResponse {
  if (e instanceof AppError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status, headers: { "x-request-id": requestId } });
  if (e instanceof ZodError) return NextResponse.json({ error: { code: "VALIDATION", message: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") } }, { status: 422, headers: { "x-request-id": requestId } });
  if (isDbUnavailable(e)) {
    log("error", "db_unavailable", { request_id: requestId, name: (e as Error)?.name });
    return NextResponse.json({ error: { code: "UNAVAILABLE", message: "Chưa kết nối được cơ sở dữ liệu. Hãy chạy `pnpm db:up` (hoặc `pnpm play`) rồi thử lại." } }, { status: 503, headers: { "x-request-id": requestId, "retry-after": "5" } });
  }
  // log có cấu trúc, không kèm PII
  log("error", "unhandled", { request_id: requestId, name: (e as Error)?.name, message: (e as Error)?.message });
  void reportError(e, { request_id: requestId });
  return NextResponse.json({ error: { code: "INTERNAL", message: "Có lỗi xảy ra, vui lòng thử lại" } }, { status: 500, headers: { "x-request-id": requestId } });
}

export function route<S extends ZodTypeAny | undefined = undefined>(
  opts: Opts<S>,
  handler: (ctx: Ctx, body: S extends ZodTypeAny ? z.infer<S> : undefined) => Promise<unknown | NextResponse>,
) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const requestId = randomUUID();
    try {
      checkOrigin(req);
      const db = await getDb();
      let userId: ObjectId | null = null;
      let role: "user" | "admin" = "user";
      if (opts.auth !== false) {
        const tok = req.cookies.get(ACCESS_COOKIE)?.value;
        const a = tok ? await verifyAccess(tok) : null;
        if (!a) throw new AppError("UNAUTHENTICATED", "Bạn cần đăng nhập");
        userId = a.userId;
        role = a.role;
        if (opts.admin && role !== "admin") throw new AppError("FORBIDDEN", "Không đủ quyền");
      }
      if (opts.limit && !rateLimit(`${req.nextUrl.pathname}:${userId ?? ip(req)}`, opts.limit[0], opts.limit[1])) throw new AppError("RATE_LIMITED", "Bạn thao tác quá nhanh, hãy thử lại sau");
      let body: unknown;
      if (opts.body) {
        let raw: unknown;
        try { raw = await req.json(); } catch { throw new AppError("VALIDATION", "Body không phải JSON hợp lệ"); }
        body = opts.body.parse(raw);
      }
      const out = await handler({ req, db, userId: userId as ObjectId, role, requestId }, body as never);
      const res = out instanceof NextResponse ? out : NextResponse.json(out ?? { ok: true });
      res.headers.set("x-request-id", requestId);
      res.headers.set("cache-control", "no-store");
      return res;
    } catch (e) {
      return errorResponse(e, requestId);
    }
  };
}

export function setAuthCookies(res: NextResponse, t: Tokens): NextResponse {
  // chỉ đặt Secure khi chạy production qua HTTPS; app Windows tự chạy phục vụ http://localhost nên không được đặt
  const secure = env().NODE_ENV === "production" && env().APP_ORIGIN.startsWith("https:");
  res.cookies.set(ACCESS_COOKIE, t.access, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: ACCESS_TTL_S });
  res.cookies.set(REFRESH_COOKIE, t.refresh, { httpOnly: true, secure, sameSite: "lax", path: "/api/auth", maxAge: REFRESH_TTL_S });
  return res;
}
export function clearAuthCookies(res: NextResponse): NextResponse {
  res.cookies.set(ACCESS_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, "", { path: "/api/auth", maxAge: 0 });
  return res;
}
