/** US-0.5: log JSON có cấu trúc, che PII/secret; báo lỗi lên Sentry qua HTTP envelope khi có SENTRY_DSN (không cần SDK). */
const SENSITIVE = /(pass(word)?|token|secret|authorization|cookie|email|refresh|jwt|dsn)/i;

export function redact(v: unknown, depth = 0): unknown {
  if (depth > 5) return "[deep]";
  if (typeof v === "string") return v.length > 300 ? v.slice(0, 300) + "…" : v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => redact(x, depth + 1));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SENSITIVE.test(k) ? "[redacted]" : redact(x, depth + 1)]));
  return v;
}

type Level = "debug" | "info" | "warn" | "error";
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...(redact(fields) as object) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

export function parseDsn(dsn: string): { url: string; key: string } | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\//, "");
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch { return null; }
}

/** Gửi lỗi tới Sentry, không bao giờ ném lỗi ra ngoài. Không gửi body/cookie/email. */
export async function reportError(e: unknown, ctx: { request_id?: string; route?: string } = {}, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return false;
  const d = parseDsn(dsn);
  if (!d) return false;
  const err = e instanceof Error ? e : new Error(String(e));
  const event = { event_id: crypto.randomUUID().replace(/-/g, ""), timestamp: Date.now() / 1000, platform: "node", level: "error", release: process.env.APP_VERSION ?? "dev", environment: process.env.NODE_ENV, tags: { request_id: ctx.request_id, route: ctx.route }, exception: { values: [{ type: err.name, value: err.message.slice(0, 500), stacktrace: { frames: (err.stack ?? "").split("\n").slice(1, 15).map((l) => ({ filename: l.trim() })) } }] } };
  const body = [JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify(event)].join("\n");
  try {
    const r = await fetchImpl(d.url, { method: "POST", headers: { "content-type": "application/x-sentry-envelope", "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${d.key}, sentry_client=lucy/1.0` }, body });
    return r.ok;
  } catch { return false; }
}

/** US-0.5 #4: cảnh báo vận hành (đối soát ví lệch...) qua webhook (Slack/Discord/…) nếu cấu hình ALERT_WEBHOOK_URL. */
export async function sendAlert(text: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  log("error", "ALERT", { text });
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return false;
  try {
    const r = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, content: text }) });
    return r.ok;
  } catch { return false; }
}
