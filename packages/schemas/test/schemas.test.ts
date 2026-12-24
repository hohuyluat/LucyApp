import { describe, expect, it } from "vitest";
import { AppConfigSchema, DEFAULT_CONFIG, LessonSchema, RegisterBody, SubmitStageBody, PurchaseBody, buildDevFixtureLessons, DEV_FIXTURE_LICENSE } from "../src";

describe("app_config", () => {
  it("giá trị mặc định hợp lệ và khớp PRD", () => {
    expect(AppConfigSchema.parse(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG);
    const e = DEFAULT_CONFIG.economy;
    expect([e.daily_coin_cap, e.stage_coins, e.chest_coins, e.welcome_coins]).toEqual([200, 15, 30, 50]);
    expect(DEFAULT_CONFIG.levels.max_level).toBe(30);
    expect(DEFAULT_CONFIG.flags).toEqual({ shop_enabled: true, arena_enabled: false, leaderboard_enabled: false, payments_enabled: false, arcade_enabled: true, world3d_enabled: true, life_enabled: true });
  });
  it("từ chối cấu hình sai", () => {
    expect(AppConfigSchema.safeParse({ ...DEFAULT_CONFIG, levels: { ...DEFAULT_CONFIG.levels, max_level: 0 } }).success).toBe(false);
    expect(AppConfigSchema.safeParse({ ...DEFAULT_CONFIG, economy: { ...DEFAULT_CONFIG.economy, daily_coin_cap: -1 } }).success).toBe(false);
  });
});

describe("nội dung", () => {
  it("dev-fixture hợp lệ với schema bài học (15 từ/bài) và mang license DEV-FIXTURE", () => {
    for (const l of buildDevFixtureLessons()) {
      expect(LessonSchema.safeParse(l).success).toBe(true);
      expect(l.words).toHaveLength(15);
      expect(l.words.every((w) => w.examples.every((e) => e.source.license === DEV_FIXTURE_LICENSE))).toBe(true);
      expect(new Set(l.words.map((w) => w.word_id)).size).toBe(15);
    }
  });
  it("từ chối bài không đủ 15 từ hoặc thiếu license", () => {
    const l = buildDevFixtureLessons()[0]!;
    expect(LessonSchema.safeParse({ ...l, words: l.words.slice(0, 14) }).success).toBe(false);
    const noLicense = { ...l, words: l.words.map((w, i) => (i ? w : { ...w, examples: [{ ...w.examples[0]!, source: { type: "X", license: "", attribution: "a" } }] })) };
    expect(LessonSchema.safeParse(noLicense).success).toBe(false);
  });
});

describe("API body", () => {
  it("đăng ký cần đồng ý điều khoản, mật khẩu ≥ 8", () => {
    const ok = { email: "a@b.co", password: "12345678", display_name: "Lan", accept_terms: true as const };
    expect(RegisterBody.safeParse(ok).success).toBe(true);
    expect(RegisterBody.safeParse({ ...ok, accept_terms: false }).success).toBe(false);
    expect(RegisterBody.safeParse({ ...ok, password: "short" }).success).toBe(false);
  });
  it("đăng ký: tên 2–20 ký tự, mục tiêu TOEIC chỉ 500/750/850", () => {
    const ok = { email: "a@b.co", password: "12345678", display_name: "Lan", accept_terms: true as const };
    expect(RegisterBody.safeParse({ ...ok, display_name: "A" }).success).toBe(false);
    expect(RegisterBody.safeParse({ ...ok, display_name: "x".repeat(21) }).success).toBe(false);
    expect(RegisterBody.safeParse({ ...ok, display_name: "  Lan  " }).data?.display_name).toBe("Lan");
    for (const g of [500, 750, 850]) expect(RegisterBody.safeParse({ ...ok, toeic_target: g }).success).toBe(true);
    expect(RegisterBody.safeParse({ ...ok, toeic_target: 600 }).success).toBe(false);
  });
  it("submit-stage giới hạn chặng 0..2; mua cần idempotency_key", () => {
    expect(SubmitStageBody.safeParse({ session_id: "s", stage_idx: 3, attempt_id: "a", answers: [] }).success).toBe(false);
    expect(PurchaseBody.safeParse({ sku: "X", idempotency_key: "short" }).success).toBe(false);
    expect(PurchaseBody.parse({ sku: "X", idempotency_key: "long-enough-key" }).qty).toBe(1);
  });
});
