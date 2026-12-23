import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { answerQuestion, captionsOf, loginUI, makeUser, nextBtn, planFor } from "./helpers";

/** Modal lên level (không đóng được bằng nền/Esc) che màn hình: xác nhận nội dung rồi đóng. Trả true nếu có. */
async function dismissLevelUp(page: Page): Promise<boolean> {
  const dlg = page.getByRole("dialog", { name: "Lên level!" });
  if (!(await dlg.isVisible().catch(() => false))) return false;
  await expect(dlg).toContainText(/Lv \d+ → Lv \d+/);
  await expect(dlg).toContainText(/Xu/);
  await dlg.getByRole("button", { name: "Tuyệt vời!" }).click();
  await expect(dlg).toBeHidden();
  return true;
}

test.describe("chơi một bài trọn vẹn trên trình duyệt (mobile)", () => {
  test("đăng nhập → bản đồ vùng → 3 chặng → rương → Xu/XP cập nhật; thoát giữa chừng vẫn tiếp tục được", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await expect(page.getByRole("heading", { name: "Chọn vùng học" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Danh sách vùng học" })).toBeVisible();

    const startResp = page.waitForResponse((r) => r.url().endsWith("/api/lessons/start") && r.request().method() === "POST");
    await page.getByRole("button", { name: /Chơi ngay/ }).click();
    const start = await (await startResp).json();
    expect(start.lesson.words).toHaveLength(15);

    // --- chặng 1: xem 5 thẻ, thoát giữa chừng, vào lại phải tiếp tục đúng chỗ
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
    await expect(page.getByText(/Thẻ từ 5\/5/)).toBeVisible();
    await page.getByRole("button", { name: /Thoát/ }).click();
    await expect(page.getByRole("button", { name: /Tiếp tục bài đang chơi/ })).toBeVisible();
    const resumeResp = page.waitForResponse((r) => r.url().endsWith("/api/lessons/start"));
    await page.getByRole("button", { name: /Tiếp tục bài đang chơi/ }).click();
    const resumed = await (await resumeResp).json();
    expect(resumed.resumed).toBe(true);
    expect(resumed.session_id).toBe(start.session_id);

    let sawLevelUp = false;
    for (let stage = 0; stage < 3; stage++) {
      if (stage === 0) { await page.getByRole("button", { name: /Tiếp$/ }).count(); }
      // tới màn câu hỏi
      while (!(await page.getByRole("button", { name: /Vào thử thách/ }).isVisible().catch(() => false))) {
        const n = page.getByRole("button", { name: "Tiếp", exact: true });
        if (await n.isEnabled().catch(() => false)) await n.click(); else break;
      }
      await page.getByRole("button", { name: /Vào thử thách/ }).click();
      const plan = planFor(start, stage);
      for (let i = 0; i < plan.length; i++) {
        await expect(page.getByText(new RegExp(`Câu ${i + 1}/${plan.length}`))).toBeVisible();
        await answerQuestion(page, plan[i]!, true, captionsOf(start));
        await nextBtn(page).click();
      }
      await expect(page.getByRole("heading", { name: new RegExp(`Xong chặng ${stage + 1}!`) })).toBeVisible();
      await expect(page.getByRole("group", { name: /^\+\d+ XP$/ })).toBeVisible();
      if (await dismissLevelUp(page)) sawLevelUp = true;
      if (stage < 2) await page.getByRole("button", { name: "Chặng tiếp theo" }).click();
    }
    await expect(page.getByText(/Độ chính xác cả bài: 100%/)).toBeVisible();
    await page.getByRole("button", { name: "Mở rương kho báu" }).click();
    await page.getByRole("button", { name: "Mở rương", exact: true }).click();
    await expect(page.getByText(/Tổng XP bài này/)).toBeVisible();
    if (await dismissLevelUp(page)) sawLevelUp = true;
    expect(sawLevelUp, "một bài đúng 100% (~276 XP) phải khiến người chơi lên level").toBe(true);
    const fb = page.getByRole("dialog", { name: "Bạn thấy bài học thế nào?" });
    if (await fb.isVisible().catch(() => false)) await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Về trang chính" }).click();
    await expect(page.getByLabel(/Chuỗi 1 ngày/)).toBeVisible();
    // Xu > quà tân thủ 50 (đã nhận thưởng chặng + rương)
    const coins = await page.getByLabel(/^\d+ Xu$/).first().getAttribute("aria-label");
    expect(Number(coins!.replace(/\D/g, ""))).toBeGreaterThan(50);
  });

  test("trả lời sai: hiện giải thích, nút Tiếp, có thể làm lại câu sai không tính thưởng", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    const startResp = page.waitForResponse((r) => r.url().endsWith("/api/lessons/start"));
    await page.getByRole("button", { name: /Chơi ngay/ }).click();
    const start = await (await startResp).json();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
    await page.getByRole("button", { name: /Vào thử thách/ }).click();
    const plan = planFor(start, 0);
    for (let i = 0; i < plan.length; i++) {
      await answerQuestion(page, plan[i]!, i !== 0, captionsOf(start)); // sai câu đầu
      if (i === 0) await expect(page.getByText(/Chưa đúng|Hết giờ/)).toBeVisible();
      await nextBtn(page).click();
    }
    await expect(page.getByRole("heading", { name: /Xong chặng 1!/ })).toBeVisible();
    await page.getByRole("button", { name: /Làm lại 1 câu sai/ }).click();
    await expect(page.getByText(/luyện tập/)).toBeVisible();
  });
});
