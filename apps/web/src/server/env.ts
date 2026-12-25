import { z } from "zod";

// US-0.1/0.11: schema env — KHÔNG chứa khóa AI. Thiếu biến bắt buộc → báo lỗi rõ khi khởi động.
const EnvSchema = z.object({
  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().min(1).default("lucyapp"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET phải dài ≥ 32 ký tự"),
  APP_ORIGIN: z.string().url().default("http://localhost:3000"),
  /** địa chỉ khác cũng được mở app (cách nhau bằng dấu phẩy), vd IP LAN khi tự chạy ở nhà. Trên domain thật để trống. */
  APP_ORIGIN_EXTRA: z.string().default("").transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean)).pipe(z.array(z.string().url().transform((u) => new URL(u).origin))),
  NODE_ENV: z.string().default("development"),
});
export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;
export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Cấu hình môi trường không hợp lệ — ${msg}. Xem .env.example`);
  }
  cached = parsed.data;
  return cached;
}
export function resetEnvCache() {
  cached = null;
}
