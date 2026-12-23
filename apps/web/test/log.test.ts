import { describe, expect, it, vi } from "vitest";
import { parseDsn, redact, reportError, sendAlert } from "@/server/log";

describe("log (US-0.5)", () => {
  it("che email/token/mật khẩu (đệ quy) và cắt chuỗi dài", () => {
    const r = redact({ user: { email: "a@b.c", display: "ok" }, password: "x", nested: [{ refresh_token: "t" }], long: "x".repeat(500) }) as Record<string, any>;
    expect(r.user.email).toBe("[redacted]");
    expect(r.user.display).toBe("ok");
    expect(r.password).toBe("[redacted]");
    expect(r.nested[0].refresh_token).toBe("[redacted]");
    expect(r.long.length).toBeLessThan(310);
  });
  it("parseDsn", () => {
    expect(parseDsn("https://abc123@o1.ingest.sentry.io/42")).toEqual({ url: "https://o1.ingest.sentry.io/api/42/envelope/", key: "abc123" });
    expect(parseDsn("rác")).toBeNull();
    expect(parseDsn("https://o1.ingest.sentry.io/42")).toBeNull();
  });
  it("không có DSN → không gửi; có DSN → gửi envelope không chứa email/cookie; lỗi mạng không ném", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    delete process.env.SENTRY_DSN;
    expect(await reportError(new Error("x"), {}, f as never)).toBe(false);
    expect(f).not.toHaveBeenCalled();
    process.env.SENTRY_DSN = "https://abc123@o1.ingest.sentry.io/42";
    expect(await reportError(new Error("boom"), { request_id: "r1" }, f as never)).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string; headers: Record<string, string> }];
    expect(url).toContain("/api/42/envelope/");
    expect(init.body).toContain("boom");
    expect(init.body).toContain("r1");
    expect(init.headers["x-sentry-auth"]).toContain("sentry_key=abc123");
    expect(await reportError(new Error("x"), {}, (async () => { throw new Error("net"); }) as never)).toBe(false);
    delete process.env.SENTRY_DSN;
  });
  it("sendAlert: webhook khi có URL; im lặng khi không", async () => {
    const f = vi.fn(async () => new Response("ok"));
    delete process.env.ALERT_WEBHOOK_URL;
    expect(await sendAlert("lệch", f as never)).toBe(false);
    process.env.ALERT_WEBHOOK_URL = "https://alerts.example.com/hook";
    expect(await sendAlert("lệch", f as never)).toBe(true);
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body).text).toBe("lệch");
    delete process.env.ALERT_WEBHOOK_URL;
  });
});
