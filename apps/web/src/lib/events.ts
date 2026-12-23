/** US-9.1 phía client: gom lô (≤ 20 sự kiện / 5 giây), sendBeacon khi rời trang; tôn trọng opt-out. */
type Ev = { name: string; props?: Record<string, string | number | boolean | null>; ts: number; session_id?: string };
const queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let optOut = false;
let session = "";

export function configureEvents(o: { optOut: boolean }) { optOut = o.optOut; }
export function trackClient(name: string, props: Ev["props"] = {}) {
  if (optOut || typeof window === "undefined") return;
  session ||= (crypto.randomUUID?.() ?? String(Date.now())).slice(0, 36);
  queue.push({ name, props, ts: Date.now(), session_id: session });
  if (queue.length >= 20) void flush();
  else timer ??= setTimeout(() => void flush(), 5000);
}

export async function flush(useBeacon = false): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const events = queue.splice(0, 20);
  const body = JSON.stringify({ events });
  try {
    if (useBeacon && navigator.sendBeacon) { navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" })); return; }
    await fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true });
  } catch { /* mất sự kiện hành vi không ảnh hưởng người chơi */ }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void flush(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void flush(true); });
}
