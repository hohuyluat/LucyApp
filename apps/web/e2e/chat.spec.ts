import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginUI, makeUser } from "./helpers";

test("tự hỏi: ghép từng từ thành câu, mẹ trả lời; gõ sai nhẹ được sửa; câu lạ thì gợi ý; axe sạch", async ({ page }) => {
  const u = await makeUser(); await loginUI(page, u.email); await page.goto("/house");
  await page.getByRole("button", { name: "Nói chuyện", exact: true }).or(page.getByRole("tab", { name: "Nói chuyện", exact: true })).first().click();
  await page.getByRole("button", { name: "Tự hỏi" }).click();
  const chat = page.getByRole("region", { name: "Hỏi chuyện Mom" }), tiles = chat.getByRole("group", { name: "Từ có thể dùng tiếp" }).or(chat.locator(".cmd-tiles")).first(), log = chat.getByRole("list", { name: /Lời thoại|hội thoại|Cuộc/i });
  for (const w of ["Do", "you", "like", "coffee"]) await tiles.getByRole("button", { name: w, exact: true }).click();
  await chat.getByRole("button", { name: "Hỏi", exact: true }).click();
  await expect(chat.getByText("Not really. I don't like coffee very much.")).toBeVisible();
  await expect(chat.getByRole("button", { name: "Hỏi", exact: true })).toBeVisible();
  const box = chat.getByLabel("Hỏi Mom bằng tiếng Anh");
  await box.fill("what your favorite drink"); await box.press("Enter");
  await expect(chat.getByText("My favorite drink is tea.")).toBeVisible(); await expect(chat.getByText("Bạn viết: what your favorite drink")).toBeVisible();
  await box.fill("do you like pizza"); await box.press("Enter");
  await expect(chat.getByRole("status")).toContainText("Có phải bạn muốn hỏi");
  await expect(chat.getByText("Đã hỏi 2/")).toBeVisible(); void log;
  const r = await new AxeBuilder({ page }).include(".life-talk").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
});
