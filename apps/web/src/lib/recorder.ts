/** Ghi âm trong trình duyệt để người học tự nghe lại. Không gửi đi đâu, không lưu; rời trang là mất. */
export type MicState = "ok" | "insecure" | "unsupported" | "denied";
export interface Clip { url: string; spoken: number }

/** 4096 mẫu ≈ 85–93 ms: phủ gần kín mỗi nhịp đo 100 ms, không bỏ sót tiếng nói giữa hai lần đo. */
const FRAME = 4096;
/** Biên độ hiệu dụng tối thiểu để coi là đang nói. */
const LOUD = 0.012;
export class Recorder {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private rec: MediaRecorder | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private spoken = 0;
  private urls: string[] = [];

  /** Trình duyệt chỉ cho dùng micro ở https hoặc localhost. */
  async open(): Promise<MicState> {
    if (typeof window === "undefined" || !window.isSecureContext) return "insecure";
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return "unsupported";
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return "denied"; }
    // tạo ngay trong lần bấm nút: bộ đo tạo lúc đồng hồ tự chuyển bước có thể bị trình duyệt giữ ở trạng thái ngủ
    this.ctx = new AudioContext();
    return "ok";
  }
  start(): void {
    if (!this.stream) return;
    const chunks: Blob[] = [], rec = new MediaRecorder(this.stream);
    this.spoken = 0;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    (rec as MediaRecorder & { chunks?: Blob[] }).chunks = chunks;
    rec.start();
    this.rec = rec;
    // đo xem có tiếng nói hay im lặng: biên độ hiệu dụng mỗi 100 ms so với ngưỡng
    const ctx = (this.ctx ??= new AudioContext()), node = ctx.createAnalyser(), src = ctx.createMediaStreamSource(this.stream), buf = new Float32Array(FRAME);
    void ctx.resume();
    node.fftSize = FRAME; src.connect(node);
    // cộng thời gian thật giữa hai lần đo (tab chạy nền thì hẹn giờ bị giãn ra)
    let last = performance.now();
    this.timer = setInterval(() => { const now = performance.now(), dt = (now - last) / 1000; last = now; node.getFloatTimeDomainData(buf); if (Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length) > LOUD) this.spoken += dt; }, 100);
    rec.addEventListener("stop", () => src.disconnect(), { once: true });
  }
  stop(): Promise<Clip | null> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const rec = this.rec as (MediaRecorder & { chunks?: Blob[] }) | null;
    this.rec = null;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    return new Promise((done) => {
      rec.addEventListener("stop", () => { const url = URL.createObjectURL(new Blob(rec.chunks, { type: rec.mimeType })); this.urls.push(url); done({ url, spoken: Math.round(this.spoken * 10) / 10 }); }, { once: true });
      rec.stop();
    });
  }
  close(): void {
    void this.stop();
    this.stream?.getTracks().forEach((x) => x.stop());
    void this.ctx?.close().catch(() => undefined);
    this.urls.forEach((u) => URL.revokeObjectURL(u));
    this.stream = null; this.ctx = null; this.urls = [];
  }
}
