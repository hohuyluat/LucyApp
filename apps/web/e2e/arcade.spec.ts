import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { db, loginUI, makeUser } from "./helpers";
import { ObjectId } from "mongodb";

async function open(page: Page, o: { unlimited?: boolean } = {}) {
  const u = await makeUser();
  if (o.unlimited) await (await db()).c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: { "settings.unlimited_time": true } });
  await loginUI(page, u.email);
  // các ca ở đây kiểm bản 2D; bản 3D của game chạy ở world3d.spec.ts
  await page.evaluate(() => localStorage.setItem("lucy.view", "2d"));
  await page.goto("/arcade");
  await expect(page.getByRole("heading", { name: "Giải trí" })).toBeVisible();
  return u;
}
async function start(page: Page, button: string) {
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/arcade/start"));
  await page.getByRole("button", { name: button }).click();
  const run = await (await resp).json();
  // lần đầu có màn hướng dẫn: bấm Bắt đầu rồi chờ đếm ngược 3·2·1 xong
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByRole("group").filter({ has: page.getByRole("button") }).first()).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/· 1\/\d+/)).toBeVisible({ timeout: 8_000 });
  return run;
}

test.describe("game giải trí", () => {
  test("sảnh game không có lỗi trợ năng nghiêm trọng và không tràn ngang", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("button", { name: "Vào bắn trứng" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });

  test("bắn trứng: đúng 3 câu, sai tới hết mạng → server chấm và trả thưởng", async ({ page }) => {
    await open(page);
    const run = await start(page, "Vào bắn trứng");
    const group = page.getByRole("group", { name: "Chọn quả trứng để bắn" });
    for (let i = 0; i < 6; i++) {
      const q = run.rounds[i];
      await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible();
      const word = i < 3 ? q.answer : q.options.find((o: string) => o !== q.answer);
      await group.getByRole("button", { name: word, exact: true }).click();
    }
    await expect(page.getByRole("heading", { name: "Đúng 3/6 câu" })).toBeVisible();
    await expect(page.getByRole("group", { name: "+6 Xu" })).toBeVisible();
    await expect(page.getByText("Từ cần nhớ (chạm để nghe)")).toBeVisible();
  });

  test("bắn trứng: không làm gì thì trứng rơi tới đáy và mất mạng", async ({ page }) => {
    await open(page);
    await start(page, "Vào bắn trứng");
    await expect(page.getByRole("img", { name: "Còn 2 mạng" })).toBeVisible({ timeout: 30_000 });
  });

  test("vượt chướng ngại: tự bay vào cổng đang chọn khi hết đường, sang câu mới không bị tự trả lời", async ({ page }) => {
    await open(page);
    await start(page, "Chạy thôi");
    await expect(page.getByText(`· 2/10`)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await expect(page.getByRole("group", { name: "Chọn cổng" }).getByRole("button").first()).toBeEnabled();
    await expect(page.getByText(`· 2/10`)).toBeVisible();
  });

  test("vượt chướng ngại (không giới hạn thời gian): bấm đúng cổng liên tiếp rồi thoát về sảnh", async ({ page }) => {
    await open(page, { unlimited: true });
    const run = await start(page, "Chạy thôi");
    const group = page.getByRole("group", { name: "Chọn cổng" });
    for (let i = 0; i < 4; i++) {
      await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible();
      await group.getByRole("button", { name: run.rounds[i].answer, exact: true }).click();
    }
    // điểm kỳ vọng theo đúng luật: 100 × hệ số chuỗi (×2 câu ngữ pháp) + thưởng tốc độ (+0..50/câu)
    let combo = 0, base = 0;
    for (let i = 0; i < 4; i++) { combo++; base += 100 * (1 + Math.floor((combo - 1) / 2)) * (run.rounds[i].kind === "GRAMMAR" ? 2 : 1); }
    const scoreText = await page.getByText(/^\d+ điểm · 4\/\d+$/).innerText();
    const score = Number(scoreText.split(" ")[0]);
    expect(score).toBeGreaterThanOrEqual(base);
    expect(score).toBeLessThanOrEqual(base + 200);
    await page.getByRole("button", { name: /Thoát/ }).click();
    await expect(page.getByRole("button", { name: "Chạy thôi" })).toBeVisible();
  });

  for (const [button, label] of [["Lên xe giao hàng", "Chọn nhà để giao"], ["Leo ngay", "Chọn bệ để nhảy"]] as const) {
    test(`${button} bản 2D: trả lời bằng nút, thưởng do server chấm`, async ({ page }) => {
      await open(page);
      const run = await start(page, button);
      for (let i = 0; i < 4; i++) {
        const q = run.rounds[i];
        await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible();
        await page.getByRole("group", { name: label }).getByRole("button", { name: i < 1 ? q.answer : q.options.find((o: string) => o !== q.answer), exact: true }).click();
      }
      await expect(page.getByRole("heading", { name: "Đúng 1/4 câu" })).toBeVisible();
      await expect(page.getByRole("group", { name: "+2 Xu" })).toBeVisible();
    });
  }
});
