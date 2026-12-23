import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { db, loginUI, makeUser } from "./helpers";

const town = (page: Page) => page.getByRole("group", { name: "Thị trấn Lucy 3D" });
const zones = (page: Page) => page.getByRole("list", { name: "Danh sách vùng học" });
async function login(page: Page, settings: Record<string, boolean> = {}) {
  const u = await makeUser();
  if (Object.keys(settings).length) await (await db()).c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: Object.fromEntries(Object.entries(settings).map(([k, v]) => [`settings.${k}`, v])) });
  await loginUI(page, u.email);
}
const startReq = (page: Page) => page.waitForRequest((r) => r.url().endsWith("/api/lessons/start") && r.method() === "POST");
const axe = async (page: Page) => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);

test.describe("thị trấn 3D", () => {
  test("chọn vùng → Lucy đi tới rồi vào đúng bài của vùng; thoát ra vẫn ở thị trấn; vùng chưa có bài chỉ báo", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await zones(page).getByRole("button", { name: /Sân bay/ }).click();
    await expect(page.getByText("Sân bay đang xây, sắp có bài học.")).toBeVisible();
    const req = startReq(page);
    await zones(page).getByRole("button", { name: /Kho vận/ }).click();
    await expect(page.getByText("Đang tới Kho vận…")).toBeVisible();
    expect((await req).postDataJSON()).toEqual({ zone: "LOGISTICS" });
    await expect(page.getByText(/Thẻ từ 1\/5/)).toBeVisible();
    await page.getByRole("button", { name: /Thoát/ }).click();
    await expect(town(page).locator("canvas")).toBeVisible();
    // vẫn đứng trước cửa vừa vào
    await expect(page.getByRole("button", { name: "Vào Kho vận" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("bàn phím: giữ W để đi tới Văn phòng, Enter để vào", async ({ page }) => {
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await town(page).focus();
    await page.keyboard.down("w");
    await expect(page.getByRole("button", { name: "Vào Văn phòng" })).toBeVisible({ timeout: 20_000 }); // tự vòng qua đài phun nước
    await page.keyboard.up("w");
    const req = startReq(page);
    await page.keyboard.press("Enter");
    expect((await req).postDataJSON()).toEqual({ zone: "OFFICE" });
  });

  test("chạm thẳng vào tòa nhà trong khung cảnh cũng vào bài", async ({ page }) => {
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await page.waitForTimeout(1_500);
    const label = page.locator(".town-label", { hasText: "Văn phòng" });
    const b = (await label.boundingBox())!;
    const req = startReq(page);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height + 25);
    expect((await req).postDataJSON()).toEqual({ zone: "OFFICE" });
  });

  test("đổi 2D/3D được nhớ sau khi tải lại; không tràn ngang; axe sạch ở cả hai", async ({ page }) => {
    await login(page);
    await expect(town(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "2D", exact: true }).click();
    await expect(town(page)).toBeHidden();
    await expect(zones(page)).toBeVisible();
    await page.reload();
    await expect(zones(page)).toBeVisible();
    await expect(town(page)).toBeHidden();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "3D", exact: true }).click();
    await expect(town(page).locator("canvas")).toBeVisible();
  });

  test("giảm hiệu ứng → bản 2D, không có nút 3D", async ({ page }) => {
    await login(page, { reduced_effects: true });
    await expect(zones(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "3D", exact: true })).toHaveCount(0);
    await expect(town(page)).toHaveCount(0);
  });

  test("máy không có WebGL → bản 2D; WebGL mất giữa chừng → tự chuyển 2D", async ({ page, context }) => {
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await page.waitForTimeout(500);
    await town(page).locator("canvas").evaluate((c: HTMLCanvasElement) => (c.getContext("webgl2") as WebGL2RenderingContext).getExtension("WEBGL_lose_context")!.loseContext());
    await expect(town(page)).toHaveCount(0);
    await expect(zones(page)).toBeVisible();
    const p2 = await context.newPage();
    await p2.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, id: string, ...a: unknown[]) { return /webgl/.test(id) ? null : (g as (...x: unknown[]) => unknown).call(this, id, ...a); } as typeof g; });
    await p2.goto("/");
    await expect(zones(p2)).toBeVisible();
    await expect(town(p2)).toHaveCount(0);
  });
});

test.describe("vượt chướng ngại 3D", () => {
  async function play(page: Page) {
    await page.goto("/arcade");
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/arcade/start"));
    await page.getByRole("button", { name: "Chạy thôi" }).click();
    const run = await (await resp).json();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await expect(page.getByText(/· 1\/\d+/)).toBeVisible({ timeout: 8_000 });
    await expect(page.locator(".rn3d canvas")).toBeVisible();
    return { run, lanes: page.getByRole("group", { name: "Chọn cổng" }) };
  }

  test("← → đổi làn, ↑ tăng tốc: chạy vào cổng đang đứng, server chấm đúng tới hết mạng", async ({ page }) => {
    await login(page);
    const { run, lanes } = await play(page);
    for (let i = 0; i < 4; i++) {
      await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible();
      const q = run.rounds[i];
      const want: number = i === 0 ? q.options.indexOf(q.answer) : q.options.findIndex((o: string) => o !== q.answer);
      for (let k = 0; k < 2; k++) await page.keyboard.press("ArrowLeft");
      for (let k = 0; k < want; k++) await page.keyboard.press("ArrowRight");
      await expect(lanes.getByRole("button").nth(want)).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("ArrowUp");
      await expect(lanes.getByRole("button").first()).toBeDisabled({ timeout: 15_000 });
    }
    await expect(page.getByRole("heading", { name: "Đúng 1/4 câu" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("group", { name: "+2 Xu" })).toBeVisible();
  });

  test("không giới hạn thời gian: bấm cổng để trả lời, axe sạch khi đang chơi", async ({ page }) => {
    await login(page, { unlimited_time: true });
    const { run, lanes } = await play(page);
    expect(await axe(page)).toEqual([]);
    for (let i = 0; i < 3; i++) {
      await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible();
      await lanes.getByRole("button", { name: run.rounds[i].answer, exact: true }).click();
    }
    await expect(page.getByText(`· 4/${run.rounds.length}`)).toBeVisible();
    await expect(page.getByRole("img", { name: "Còn 3 mạng" })).toBeVisible();
  });
});
