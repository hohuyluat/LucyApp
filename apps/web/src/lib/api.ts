import { t } from "@/i18n";
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

// Quá hạn thì báo lỗi để người dùng bấm lại, thay vì để nút quay mãi (trông như treo). Mọi request ghi đều gửi lại an toàn.
const TIMEOUT_MS = 20_000;

async function raw(path: string, init: RequestInit): Promise<Response> {
  return fetch(path, { signal: AbortSignal.timeout?.(TIMEOUT_MS), ...init, credentials: "same-origin", headers: { "content-type": "application/json", ...(init.headers ?? {}) } });
}

/** Gọi API; gặp 401 thì thử refresh một lần rồi gọi lại. */
export async function api<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const init: RequestInit = { method, body: body === undefined ? undefined : JSON.stringify(body) };
  let res = await raw(path, init);
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    const r = await raw("/api/auth/refresh", { method: "POST" });
    if (r.ok) res = await raw(path, init);
  }
  // 200 mà thân bị đứt giữa chừng thì là lỗi mạng, không được coi như thành công với dữ liệu rỗng
  const data = await res.json().catch((e: unknown) => { if (res.ok) throw e; return {}; });
  if (!res.ok) throw new ApiError(data?.error?.code ?? "ERROR", data?.error?.message ?? t("common.error"), res.status);
  return data as T;
}

export const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export interface Me {
  id: string; email: string; display_name: string; onboarded: boolean;
  wallet: { coins: number };
  level: { level: number; title: string; total_xp: number; isMax: boolean; xpInLevel: number; xpForNext: number; ratio: number; max_level: number };
  streak: { current: number; longest: number; shields: number };
  daily: { coins_earned: number; cap: number; xp_earned: number; goal_xp: number; goal_coins: number };
  equipped: { sku: string; emoji: string; name_vi: string; slot: string }[];
  flags: { shop_enabled: boolean; leaderboard_enabled: boolean; arcade_enabled: boolean; life_enabled: boolean; world3d_enabled: boolean; exam_enabled: boolean };
  role: "user" | "admin";
  toeic_target: number | null;
  stats: { lessons_completed: number };
  settings: { music: boolean; sfx: boolean; timezone: string; analytics_opt_out?: boolean; reduced_effects?: boolean; unlimited_time?: boolean; avatar?: string; theme?: string };
  consent: { required: boolean; terms_version: string };
  auth: { has_password: boolean };
}
/** Tình hình từ vựng (GET /api/review, và `study` trong /api/home). */
export interface Study { due: number; total: number; mastered: number; learning: number; hard: number; new_today: number; new_goal: number; behind: boolean }
export interface Gift { level: number; coins: number; items: { sku: string; granted: number; refund_coins: number }[] }
export interface Award {
  xp_gained: number; coins_gained: number; coins_capped: number; level_before: number; level_after: number; gifts: Gift[];
  /** mục tiêu XP ngày (có từ bản mới; kết quả lưu từ trước thì không có) */
  xp_today?: number; goal_xp?: number; goal_reached?: boolean; goal_coins?: number;
}
