import { randomBytes } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { buildStagePlan, type Question } from "@lucy/game-engine";
import { openDatabase, type Database } from "../src/server/db";
import { register } from "../src/server/auth";
import { setRole } from "../src/server/admin";

// Playwright không nạp .env.local của Next: tự đọc để dùng cùng DB với server đang chạy
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const envFile = join(import.meta.dirname, "../.env.local");
if (existsSync(envFile)) for (const l of readFileSync(envFile, "utf8").split("\n")) { const m = /^([A-Z_]+)=(.*)$/.exec(l.trim()); if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!; }
process.env.JWT_SECRET ||= "e2e-only-secret-e2e-only-secret-e2e-only";
export const PASSWORD = "Sup3r-secret-pw";

let dbP: Promise<Database> | null = null;
export const db = () => (dbP ??= openDatabase(process.env.MONGODB_URI ?? "mongodb://localhost:27027/?replicaSet=rs0&directConnection=true", process.env.MONGODB_DB ?? "lucyapp"));

/** Tạo người dùng trực tiếp ở tầng server (không qua HTTP nên không dính giới hạn đăng ký theo IP). */
export async function makeUser(o: { admin?: boolean; onboarded?: boolean; name?: string } = {}) {
  const email = `pw_${randomBytes(4).toString("hex")}@test.dev`;
  const d = await db();
  const { user } = await register(d, { email, password: PASSWORD, display_name: o.name ?? "Bạn Test" });
  if (o.admin) await setRole(d, email, "admin");
  if (o.onboarded !== false) {
    const { completeOnboarding } = await import("../src/server/users");
    await completeOnboarding(d, user._id);
  }
  return { email, id: String(user._id) };
}

export async function loginUI(page: Page, email: string, o: { expectSuccess?: boolean } = {}) {
  await page.goto("/");
  await page.getByRole("button", { name: /Đã có tài khoản/ }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Mật khẩu/).fill(PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  // chờ phiên sẵn sàng (có thanh điều hướng): nếu điều hướng ngay sẽ hủy request đăng nhập đang bay. Không chờ thị trấn 3D ở đây: máy vẽ bằng CPU phải biên dịch shader 5–12 giây, ca nào cần thì tự chờ
  if (o.expectSuccess !== false) await expect(page.getByRole("navigation", { name: "Điều hướng chính" }).first()).toBeVisible();
}

/** Lấy lại kế hoạch câu hỏi giống hệt UI (cùng seed) để trả lời đúng một cách tất định. */
export function planFor(start: any, stage: number): Question[] {
  return buildStagePlan({ lesson: { lesson_id: start.lesson.lesson_id, words: start.lesson.words }, reviewWords: start.review_words, bank: new Map(start.bank.map((b: any) => [b.word_id, b])), seed: start.seed, stageIdx: stage, reviewCapSession: 5 });
}

export async function answerQuestion(page: Page, q: Question, correct = true, captions: Record<string, string> = {}) {
  const group = page.getByRole("group", { name: "Các lựa chọn" });
  if (q.type === "BLOCKS") {
    const words = correct ? q.answer.split(" ") : [...(q.prompt.tokens ?? [])];
    for (const w of words) await page.getByRole("button", { name: w, exact: true }).first().click();
    await page.getByRole("button", { name: "Kiểm tra" }).click();
  } else if (q.type === "SPELL") {
    const letters = correct ? q.answer.split("") : [...(q.prompt.letters ?? [])];
    for (const ch of letters) await page.getByRole("button", { name: ch, exact: true }).first().click();
    await page.getByRole("button", { name: "Kiểm tra" }).click();
  } else if (q.type === "MATCH") {
    const pairs = q.answer.split("|").map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)] as const);
    const left = page.getByRole("group", { name: "Từ tiếng Anh" }), right = page.getByRole("group", { name: "Nghĩa tiếng Việt" });
    if (correct) for (const [en, vi] of pairs) { await left.getByRole("button", { name: en, exact: true }).click(); await right.getByRole("button", { name: vi, exact: true }).click(); }
    else { // nối sai liên tiếp 3 lần → câu bị tính sai
      const [en, vi0] = pairs[0]!; const wrongVi = pairs.find(([, v]) => v !== vi0)![1];
      for (let k = 0; k < 3; k++) { await left.getByRole("button", { name: en, exact: true }).click(); await right.getByRole("button", { name: wrongVi, exact: true }).click(); }
    }
  } else if (q.type === "AUDIO_PICK") {
    const pick = correct ? q.answer : q.options.find((o) => o !== q.answer)!;
    await group.getByRole("button", { name: captions[pick]!, exact: true }).first().click();
  } else {
    const pick = correct ? q.answer : q.options.find((o) => o !== q.answer)!;
    await group.getByRole("button", { name: pick, exact: true }).click();
  }
  await expect(page.getByRole("status").filter({ hasText: /Chính xác|Chưa đúng|Hết giờ/ })).toBeVisible();
}

export const captionsOf = (start: any): Record<string, string> => Object.fromEntries([...start.bank, ...start.review_words].map((w: any) => [w.word_id, w.meaning_vi]));

export const nextBtn = (page: Page): Locator => page.getByRole("button", { name: /^(Tiếp|Hoàn thành chặng)$/ });
