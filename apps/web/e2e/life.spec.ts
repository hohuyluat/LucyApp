import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { db, loginUI, makeUser } from "./helpers";

const town = (page: Page) => page.getByRole("group", { name: "Thị trấn Lucy 3D" });
async function login(page: Page, o: { reduced?: boolean } = {}) {
  const u = await makeUser(), d = await db();
  if (o.reduced) await d.c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: { "settings.reduced_effects": true } });
  await loginUI(page, u.email);
  return u;
}
const errorsOf = (page: Page) => { const e: string[] = []; page.on("pageerror", (x) => e.push(x.message)); return e; };
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => undefined));
const axe = async (page: Page) => (await settled(page), await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 140)} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
const startOf = (page: Page) => page.waitForResponse((r) => r.url().endsWith("/api/life/start") && r.request().method() === "POST");

/** Trả lời hết cuộc nói chuyện; `right` = chọn đúng mọi câu. */
async function converse(page: Page, start: any, right = true) {
  const lines = page.getByRole("group", { name: "Chọn câu tiếng Anh" });
  for (const x of start.turns.filter((l: any) => l.who === "you")) {
    await expect(page.getByText(x.vi, { exact: true }).last()).toBeVisible({ timeout: 15_000 });
    await lines.getByRole("button", { name: right ? x.en : x.options.find((o: string) => o !== x.en), exact: true }).click();
    if (!right) await page.getByRole("button", { name: "Tiếp theo" }).click();
  }
  await expect(page.getByText(/^Đúng \d+\/\d+/)).toBeVisible({ timeout: 15_000 });
}
async function quiz(page: Page, start: any) {
  for (const [i, q] of start.questions.entries()) {
    await expect(page.getByText(new RegExp(`Câu ${i + 1}/${start.questions.length}`))).toBeVisible();
    await page.getByRole("group", { name: "Các lựa chọn" }).getByRole("button", { name: q.answer, exact: true }).click();
    await page.getByRole("button", { name: /^(Tiếp theo|Xem kết quả)$/ }).click();
  }
  await expect(page.getByText(`Đúng ${start.questions.length}/${start.questions.length}`)).toBeVisible();
}

test.describe("thế giới sống", () => {
  test("thị trấn: mở bảng Đời sống, chạm đồ vật thấy từ và nghĩa, làm việc hằng ngày; axe sạch", async ({ page }) => {
    const errors = errorsOf(page);
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await expect(page.getByRole("img", { name: /^Trong game: \d\d:\d\d/ }).first()).toBeVisible();
    await page.getByRole("button", { name: "Đời sống" }).click();
    const life = page.getByRole("region", { name: "Đời sống" });
    await expect(life.getByRole("progressbar", { name: "Năng lượng" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await life.getByRole("button", { name: "fountain", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "fountain" })).toBeVisible();
    await life.getByRole("button", { name: /nhảy múa/i }).click();
    await expect(page.getByRole("status").filter({ hasText: "Lucy đang: nhảy múa" })).toBeVisible();
    await expect(life.getByText("1/3")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await life.getByRole("button", { name: "Đóng" }).click();
    await expect(life).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("gặp cư dân ngoài phố: Lucy đi tới, nói chuyện, trả lời đúng thì được XP và Xu", async ({ page }) => {
    const errors = errorsOf(page);
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: "Đời sống" }).click();
    const people = page.getByRole("group", { name: "Đang ở ngoài phố" });
    // có lúc không ai ở ngoài phố: khi đó bảng vẫn mở bình thường
    await expect(people).toBeAttached();
    test.skip((await people.getByRole("button").count()) === 0, "giờ này mọi người đều ở trong nhà");
    const resp = startOf(page);
    await people.getByRole("button").first().click();
    const start = await (await resp).json();
    await converse(page, start);
    await expect(page.getByText(/\+\d+ XP/)).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("chọn sai trong hội thoại: thấy câu đúng rồi mới đi tiếp", async ({ page }) => {
    await login(page);
    await page.goto("/house");
    await page.getByRole("tab", { name: "Nói chuyện" }).click();
    const resp = startOf(page);
    await page.getByRole("button", { name: "Chào Mom" }).click();
    const start = await (await resp).json(), x = start.turns.find((l: any) => l.who === "you");
    await page.getByRole("group", { name: "Chọn câu tiếng Anh" }).getByRole("button", { name: x.options.find((o: string) => o !== x.en), exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: x.en })).toBeVisible();
    await page.getByRole("button", { name: "Tiếp theo" }).click();
  });

  test("nhiệm vụ của phòng: đọc, chạm từ, nói chuyện, làm đề → nhận con dấu và Xu", async ({ page }) => {
    const errors = errorsOf(page);
    await login(page);
    await page.goto("/zone/RESTAURANT");
    await expect(page.locator(".stage3d canvas")).toBeVisible();
    const things = page.getByRole("group", { name: "Đồ vật quanh đây" }).getByRole("button");
    await expect(things.first()).toBeVisible();
    for (let i = 0; i < Math.min(10, await things.count()); i++) await things.nth(i).click();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("tab", { name: "Bài báo" }).click();
    await page.getByRole("button", { name: /^Đã đọc xong/ }).first().click();
    await expect(page.getByRole("button", { name: /^Đã ghi nhận/ })).toBeVisible();
    await page.getByRole("tab", { name: "Nói chuyện" }).click();
    let resp = startOf(page);
    await page.getByRole("button", { name: "Chào Leo" }).click();
    await converse(page, await (await resp).json());
    await page.getByRole("tab", { name: "Đề nhanh" }).click();
    resp = startOf(page);
    await page.getByRole("button", { name: "Làm đề nhanh" }).click();
    const start = await (await resp).json();
    await expect(page.getByRole("group", { name: "Các lựa chọn" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await quiz(page, start);
    await page.getByRole("button", { name: /^Nhận con dấu/ }).click();
    await expect(page.getByText("Đã có con dấu")).toBeVisible();
    await expect(page.getByText("1/9 con dấu")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("bản 2D vẫn đủ: đời sống, đồ vật, nhà Lucy", async ({ page }) => {
    await login(page, { reduced: true });
    const life = page.getByRole("region", { name: "Đời sống" });
    await life.getByRole("button", { name: "tree", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "tree" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await life.getByRole("link", { name: "Về nhà Lucy" }).click();
    await expect(page.getByRole("heading", { name: "Nhà Lucy" })).toBeVisible();
    await expect(page.locator(".stage3d")).toHaveCount(0);
  });
});
