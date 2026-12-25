import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { addDays, enrollNewWord, localDate, type Question } from "@lucy/game-engine";
import { answerQuestion, db, loginUI, makeUser } from "./helpers";

const TODAY = localDate(new Date(), "Asia/Ho_Chi_Minh");
/** Người chơi có `n` từ tới lượt ôn; `late` = đã bỏ lỡ từ hôm qua. */
async function userWithDue(n: number, o: { late?: boolean; flat?: boolean } = {}) {
  const u = await makeUser(), d = await db(), user_id = new ObjectId(u.id), date = o.late ? addDays(TODAY, -1) : TODAY;
  if (o.flat) await d.c.users.updateOne({ _id: user_id }, { $set: { "settings.reduced_effects": true } });
  const words = [...new Map((await d.c.word_bank.find({}).sort({ word_id: 1 }).toArray()).map((w) => [w.word.toLowerCase(), w])).values()].slice(0, n);
  await d.c.user_word_progress.insertMany(words.map((w, i) => ({ ...enrollNewWord(addDays(TODAY, -4)), level: i % 4, next_review_date: date, next_review_at: date, user_id, word_id: w.word_id })));
  return u;
}
const axe = async (page: Page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => undefined));
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 160)}`);
};

test.describe("ôn tập", () => {
  test("trang chủ báo số từ đến hạn → ôn hết → kết quả, làm lại từ sai, chuỗi ngày và Hồ sơ cập nhật; axe sạch", async ({ page }) => {
    const u = await userWithDue(8, { flat: true });
    await loginUI(page, u.email);
    await expect(page.getByText("Ôn 8 từ đến hạn")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/review/start"));
    await page.getByRole("link", { name: "Ôn ngay" }).click();
    const { questions } = (await (await resp).json()) as { questions: Question[] };
    expect(questions).toHaveLength(8);
    const captions = Object.fromEntries((await (await db()).c.word_bank.find({}).toArray()).map((w) => [w.word_id, w.meaning_vi]));
    const wrongAt = questions.findIndex((q) => q.options.length > 0);
    for (const [i, q] of questions.entries()) {
      await expect(page.getByText(new RegExp(`Câu ${i + 1}/8`))).toBeVisible();
      if (i === 0) expect(await axe(page)).toEqual([]);
      await answerQuestion(page, q, i !== wrongAt, captions);
      await page.getByRole("button", { name: /^(Tiếp|Xem kết quả)$/ }).click();
    }
    await expect(page.getByRole("heading", { name: "Nhớ đúng 7/8 từ" })).toBeVisible();
    await expect(page.getByText("Bạn đã ôn hết từ đến hạn hôm nay!")).toBeVisible();
    await expect(page.getByText("Chuỗi 1 ngày")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "Làm lại 1 từ sai" }).click();
    await answerQuestion(page, questions[wrongAt]!, true, captions);
    await page.getByRole("button", { name: "Xem kết quả" }).click();
    await page.getByRole("button", { name: "Về trang chính" }).click();
    await expect(page.getByText("Không còn từ nào đến hạn")).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Từ vựng của bạn" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("mất mạng lúc nộp: giữ câu trả lời, bấm Nộp lại thì được chấm", async ({ page }) => {
    const u = await userWithDue(5, { flat: true });
    await loginUI(page, u.email);
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/review/start"));
    await page.goto("/review");
    const { questions } = (await (await resp).json()) as { questions: Question[] };
    await page.route("**/api/review/finish", (r) => r.abort());
    const captions = Object.fromEntries((await (await db()).c.word_bank.find({}).toArray()).map((w) => [w.word_id, w.meaning_vi]));
    for (const q of questions) { await answerQuestion(page, q, true, captions); await page.getByRole("button", { name: /^(Tiếp|Xem kết quả)$/ }).click(); }
    await expect(page.getByText(/Chưa nộp được/)).toBeVisible();
    await page.unroute("**/api/review/finish");
    await page.getByRole("button", { name: "Nộp lại" }).click();
    await expect(page.getByRole("heading", { name: "Nhớ đúng 5/5 từ" })).toBeVisible();
  });

  test("thị trấn 3D: bỏ lỡ nhiều từ thì nút Ôn đứng trước; không có từ đến hạn thì trang Ôn tập nói rõ", async ({ page }) => {
    const late = await userWithDue(45, { late: true });
    await loginUI(page, late.email);
    await expect(page.getByRole("link", { name: "Ôn 45 từ" })).toBeVisible({ timeout: 30_000 });
    const review = (await page.getByRole("link", { name: "Ôn 45 từ" }).boundingBox())!, play = (await page.getByRole("button", { name: /Chơi ngay/ }).boundingBox())!;
    expect(review.x).toBeLessThan(play.x);
    // mở thẻ người chơi: lời nhắc và lịch tuần không bị nút khác che, không tràn ra ngoài thẻ
    await page.getByRole("button", { name: "Mục tiêu và tuần này" }).click();
    await page.getByText(/Bạn đang dồn nhiều từ/).click({ trial: true });
    const card = (await page.locator("#town-today").boundingBox())!;
    for (const d of await page.getByRole("list", { name: "Tuần này" }).getByRole("listitem").all()) { await d.click({ trial: true }); const b = (await d.boundingBox())!; expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width + 1); }
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/card-${test.info().project.name}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await (await db()).c.user_word_progress.deleteMany({ user_id: new ObjectId(late.id) });
    await page.goto("/review");
    await expect(page.getByRole("heading", { name: "Hôm nay không còn từ nào cần ôn" })).toBeVisible();
  });
});
