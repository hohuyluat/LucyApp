import { describe, expect, it } from "vitest";
import { AppConfigSchema, DEFAULT_CONFIG, LessonSchema, RegisterBody, SubmitStageBody, PurchaseBody, buildDevFixtureLessons, DEV_FIXTURE_LICENSE, ExamFinishBody, ExamItemSchema, ExamStartBody } from "../src";

describe("app_config", () => {
  it("giá trị mặc định hợp lệ và khớp PRD", () => {
    expect(AppConfigSchema.parse(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG);
    const e = DEFAULT_CONFIG.economy;
    expect([e.daily_coin_cap, e.stage_coins, e.chest_coins, e.welcome_coins]).toEqual([200, 15, 30, 50]);
    expect(DEFAULT_CONFIG.levels.max_level).toBe(30);
    expect(DEFAULT_CONFIG.flags).toEqual({ shop_enabled: true, arena_enabled: false, leaderboard_enabled: false, payments_enabled: false, arcade_enabled: true, world3d_enabled: true, life_enabled: true, exam_enabled: true });
    expect([DEFAULT_CONFIG.exam.minutes, DEFAULT_CONFIG.exam.rewarded_runs_per_day]).toEqual([[10, 15, 20], 6]);
  });
  it("cấu hình cũ chưa có phần luyện đề vẫn đọc được, nhận giá trị mặc định", () => {
    const { exam: _e, ...old } = DEFAULT_CONFIG;
    expect(AppConfigSchema.parse(old).exam).toEqual(DEFAULT_CONFIG.exam);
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

describe("luyện đề", () => {
  const source = { type: "X", id: "1", license: "CC BY 4.0", attribution: "a" };
  const item = { id: "P5-1", part: 5, questions: [{ q: "A _____ b.", options: ["x", "y", "z"], answer: 1, note: "vì" }], source };
  const withQ = (q: object) => ({ ...item, questions: [{ ...item.questions[0], ...q }] });
  it("câu hỏi phải có đáp án trong phạm vi, lựa chọn khác nhau, có giải thích và giấy phép", () => {
    expect(ExamItemSchema.safeParse(item).success).toBe(true);
    expect(ExamItemSchema.safeParse(withQ({ answer: 3 })).success).toBe(false);
    expect(ExamItemSchema.safeParse(withQ({ options: ["x", "X ", "z"] })).success).toBe(false);
    expect(ExamItemSchema.safeParse(withQ({ note: "" })).success).toBe(false);
    expect(ExamItemSchema.safeParse({ ...item, source: { ...source, license: "" } }).success).toBe(false);
  });
  it("yêu cầu làm bài/nộp bài sai dạng bị từ chối", () => {
    expect(ExamStartBody.safeParse({ section: "P5", minutes: 10 }).success).toBe(true);
    expect(ExamStartBody.safeParse({ section: "P8", minutes: 10 }).success).toBe(false);
    expect(ExamFinishBody.safeParse({ run_id: "r", answers: [{ qid: "P5-1:0", pick: null }] }).success).toBe(true);
    expect(ExamFinishBody.safeParse({ run_id: "r", answers: [{ qid: "P5-1:0", pick: 4 }] }).success).toBe(false);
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
