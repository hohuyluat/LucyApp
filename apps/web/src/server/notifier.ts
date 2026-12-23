import { env } from "./env";

export interface Mail { to: string; subject: string; text: string }
/** US-5.7: lớp gửi email (kênh PUSH chừa chỗ, chưa triển khai). */
export interface Notifier { channel: "EMAIL"; send(m: Mail): Promise<void> }

export class MemoryNotifier implements Notifier {
  channel = "EMAIL" as const;
  sent: Mail[] = [];
  async send(m: Mail) { this.sent.push(m); }
}
export class ConsoleNotifier implements Notifier {
  channel = "EMAIL" as const;
  async send(m: Mail) { console.log(JSON.stringify({ level: "info", msg: "email_not_sent_no_provider", to_domain: m.to.split("@")[1], subject: m.subject })); }
}
/** Resend (gói miễn phí); chỉ gửi tới địa chỉ cho phép khi ở staging (ALLOWED_EMAIL_DOMAINS). Retry có giới hạn. */
export class ResendNotifier implements Notifier {
  channel = "EMAIL" as const;
  constructor(private key: string, private from: string, private allow: string[] = [], private fetchImpl: typeof fetch = fetch, private sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))) {}
  async send(m: Mail) {
    if (this.allow.length && !this.allow.some((d) => m.to.toLowerCase().endsWith("@" + d.toLowerCase()))) return;
    let last: unknown;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await this.fetchImpl("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json" }, body: JSON.stringify({ from: this.from, to: [m.to], subject: m.subject, text: m.text }) });
        if (r.ok) return;
        last = new Error(`HTTP ${r.status}`);
        if (r.status < 500 && r.status !== 429) break;
      } catch (e) { last = e; }
      await this.sleep(300 * 2 ** i);
    }
    console.error(JSON.stringify({ level: "error", msg: "email_failed", err: String(last) }));
  }
}

let current: Notifier | null = null;
export function setNotifier(n: Notifier | null) { current = n; }
export function getNotifier(): Notifier {
  if (current) return current;
  const key = process.env.RESEND_API_KEY;
  current = key ? new ResendNotifier(key, process.env.EMAIL_FROM ?? "Lucy <no-reply@example.com>", (process.env.ALLOWED_EMAIL_DOMAINS ?? "").split(",").filter(Boolean)) : new ConsoleNotifier();
  void env;
  return current;
}
