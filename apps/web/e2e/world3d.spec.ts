import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { answerQuestion, captionsOf, db, loginUI, makeUser, nextBtn, planFor } from "./helpers";

const town = (page: Page) => page.getByRole("group", { name: "Thị trấn Lucy 3D" });
const zones = (page: Page) => page.getByRole("list", { name: "Danh sách vùng học" });
async function login(page: Page, settings: Record<string, boolean> = {}) {
  const u = await makeUser();
  if (Object.keys(settings).length) await (await db()).c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: Object.fromEntries(Object.entries(settings).map(([k, v]) => [`settings.${k}`, v])) });
  await loginUI(page, u.email);
  return u;
}
const startReq = (page: Page) => page.waitForRequest((r) => r.url().endsWith("/api/lessons/start") && r.method() === "POST");
/** Chờ hiệu ứng mờ dần kết thúc rồi mới đo (đang mờ thì tương phản đo ra sai). */
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => undefined));
const axe = async (page: Page) => (await settled(page), await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 140)} ${n.any[0]?.message ?? ""}`).join(" | ")}`);

test.describe("thị trấn 3D", () => {
  test("chọn vùng → Lucy đi tới rồi vào không gian của vùng → Vào học đúng bài; về thị trấn vẫn đứng trước cửa", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await zones(page).getByRole("button", { name: /Kho vận/ }).click();
    await expect(page.getByText("Đang tới Kho vận…")).toBeVisible();
    await expect(page).toHaveURL(/\/zone\/LOGISTICS$/, { timeout: 15_000 });
    await expect(page.locator(".stage3d canvas")).toBeVisible();
    const req = startReq(page);
    await page.getByRole("button", { name: "Vào học" }).click();
    expect((await req).postDataJSON()).toEqual({ zone: "LOGISTICS" });
    await expect(page.getByText(/Thẻ từ 1\/5/)).toBeVisible();
    await page.getByRole("button", { name: /Thoát/ }).click();
    await expect(page.getByRole("heading", { name: "Kho vận" })).toBeVisible();
    await page.getByRole("link", { name: "Về thị trấn" }).click();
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
    // tiêu điểm nhảy sang chỗ khác giữa đường (từng làm Lucy đứng khựng): vẫn đi tiếp
    await page.waitForTimeout(400);
    await page.locator(".skip-link").focus();
    await expect(page.getByRole("button", { name: "Vào Văn phòng" })).toBeVisible({ timeout: 20_000 }); // tự vòng qua đài phun nước
    await page.keyboard.up("w");
    await town(page).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/zone\/OFFICE$/, { timeout: 15_000 });
  });

  test("chạm thẳng vào tòa nhà trong khung cảnh cũng vào không gian đó", async ({ page }) => {
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    await page.waitForTimeout(1_500);
    const label = page.locator(".town-label", { hasText: "Văn phòng" });
    const b = (await label.boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height + 25);
    await expect(page).toHaveURL(/\/zone\/OFFICE$/, { timeout: 15_000 });
  });

  test("thế giới phủ kín màn hình; bật đồ họa nhẹ ở Hồ sơ → 2D, nhớ sau tải lại; quay lại 3D được; axe sạch ở cả hai", async ({ page }) => {
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    const b = (await town(page).boundingBox())!, v = page.viewportSize()!;
    expect([Math.round(b.width), Math.round(b.height)]).toEqual([v.width, v.height]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Mục tiêu và tuần này" }).click();
    await expect(page.getByRole("heading", { name: "Mục tiêu hôm nay" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.goto("/profile");
    await page.getByLabel(/Đồ họa nhẹ/).check();
    await page.goto("/");
    await expect(zones(page)).toBeVisible();
    await expect(town(page)).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "Vào thế giới 3D" }).click();
    await expect(town(page).locator("canvas")).toBeVisible();
  });

  test("quay lưng lại (giữ S) đi bộ tới nhà Lucy rồi vào nhà; Space để nhảy không gây lỗi", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    await expect(town(page).locator("canvas")).toBeVisible();
    // không bấm vào khung cảnh trước: vừa vào game là phím đã ăn
    await page.keyboard.press("Space");
    await page.keyboard.down("s");
    await expect(page.getByRole("button", { name: "Vào Nhà Lucy" })).toBeVisible({ timeout: 20_000 });
    await page.keyboard.up("s");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/house$/, { timeout: 15_000 });
    await expect(page.locator(".stage3d canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("bài học chạy trong thế giới 3D, mọi dạng câu trả lời được bằng nút thật; axe sạch", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/lessons/start"));
    await page.getByRole("button", { name: /Chơi ngay/ }).click();
    const start = await (await resp).json();
    await expect(page.locator(".stage3d canvas")).toBeVisible();
    await expect(page.locator("main.b3")).toBeVisible(); // khối 3D đã thay nền CSS của nút
    expect(await axe(page)).toEqual([]);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
    await page.getByRole("button", { name: /Vào thử thách/ }).click();
    const plan = planFor(start, 0);
    for (const [i, q] of plan.entries()) {
      await expect(page.getByText(new RegExp(`Câu ${i + 1}/${plan.length}`))).toBeVisible();
      await expect.poll(() => axe(page), { message: q.type, timeout: 6_000 }).toEqual([]); // câu mới hiện dần, đo lại tới khi ổn định
      await answerQuestion(page, q, true, captionsOf(start));
      await nextBtn(page).click();
    }
    await expect(page.getByRole("heading", { name: /Xong chặng 1!/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("giảm hiệu ứng → bản 2D, không có nút 3D", async ({ page }) => {
    await login(page, { reduced_effects: true });
    await expect(zones(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Vào thế giới 3D" })).toHaveCount(0);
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

test("cửa hàng: thử đồ lên Lucy ngay trong cảnh 3D, không trừ Xu", async ({ page }) => {
  const u = await login(page);
  await page.goto("/shop");
  await expect(page.locator(".stage3d canvas")).toBeVisible();
  await page.getByRole("button", { name: "Thử lên Lucy: Mũ len" }).click();
  await page.getByRole("button", { name: "Bỏ thử: Mũ len" }).click();
  await expect(page.getByRole("button", { name: "Thử lên Lucy: Mũ len" })).toBeVisible();
  expect((await (await db()).c.users.findOne({ email: u.email }))!.wallet.coins).toBe(50);
});

test.describe("bắn trứng 3D", () => {
  test("bấm nút, phím số và chạm thẳng quả trứng đều bắn; server chấm và trả thưởng", async ({ page }) => {
    await login(page, { unlimited_time: true });
    await page.goto("/arcade");
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/arcade/start"));
    await page.getByRole("button", { name: "Vào bắn trứng" }).click();
    const run = await (await resp).json();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await expect(page.locator(".eg3d canvas")).toBeVisible({ timeout: 10_000 });
    const group = page.getByRole("group", { name: "Chọn quả trứng để bắn" });
    for (let i = 0; i < 6; i++) {
      const q = run.rounds[i], good = i < 3;
      await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible({ timeout: 15_000 });
      const at: number = good ? q.options.indexOf(q.answer) : q.options.findIndex((o: string) => o !== q.answer);
      if (i === 1) await page.keyboard.press(String(at + 1));
      else await group.getByRole("button", { name: q.options[at], exact: true }).click();
    }
    await expect(page.getByRole("heading", { name: "Đúng 3/6 câu" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("group", { name: "+6 Xu" })).toBeVisible();
  });

  test("chạm vào quả trứng trong cảnh là bắn quả đó", async ({ page }) => {
    await login(page, { unlimited_time: true });
    await page.goto("/arcade");
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/arcade/start"));
    await page.getByRole("button", { name: "Vào bắn trứng" }).click();
    const q = (await (await resp).json()).rounds[0];
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    const field = page.locator(".eg3d");
    await expect(field.locator("canvas")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(2_500);
    const b = (await field.boundingBox())!, at = q.options.indexOf(q.answer);
    // cụm trứng đứng gần như yên khi không giới hạn thời gian: dò quanh vị trí quả trứng tới khi trúng
    const wide = b.width > b.height, spots = wide ? [[0.27, 0.45], [0.42, 0.33], [0.58, 0.38], [0.74, 0.31]] : [[0.34, 0.33], [0.66, 0.35], [0.34, 0.56], [0.66, 0.58]];
    await page.mouse.click(b.x + b.width * spots[at]![0]!, b.y + b.height * spots[at]![1]!);
    await expect(page.getByText(`✓ ${q.answer}`)).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("hai game 3D mới", () => {
  async function play(page: Page, button: string) {
    await login(page, { unlimited_time: true });
    await page.goto("/arcade");
    const resp = page.waitForResponse((r) => r.url().endsWith("/api/arcade/start"));
    await page.getByRole("button", { name: button }).click();
    const run = await (await resp).json();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await expect(page.locator(".eg3d canvas")).toBeVisible({ timeout: 10_000 });
    return run;
  }
  for (const [button, label] of [["Lên xe giao hàng", "Chọn nhà để giao"], ["Leo ngay", "Chọn bệ để nhảy"]] as const) {
    test(`${button}: nút và phím số đều trả lời, server chấm và trả thưởng, axe sạch`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const run = await play(page, button), group = page.getByRole("group", { name: label });
      expect(await axe(page)).toEqual([]);
      for (let i = 0; i < 6; i++) {
        const q = run.rounds[i], good = i < 3;
        await expect(page.getByText(`· ${i + 1}/${run.rounds.length}`)).toBeVisible({ timeout: 15_000 });
        const at: number = good ? q.options.indexOf(q.answer) : q.options.findIndex((o: string) => o !== q.answer);
        if (i === 1) await page.keyboard.press(String(at + 1));
        else await group.getByRole("button", { name: q.options[at], exact: true }).click();
        await expect(page.getByText(good ? `✓ ${q.answer}` : `Đáp án: ${q.answer}`)).toBeVisible({ timeout: 10_000 });
      }
      await expect(page.getByRole("heading", { name: "Đúng 3/6 câu" })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("group", { name: "+6 Xu" })).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
  test("leo cây: ← → chọn bệ rồi Space nhảy đúng bệ đang chọn", async ({ page }) => {
    const run = await play(page, "Leo ngay"), q = run.rounds[0];
    await expect(page.getByText(`· 1/${run.rounds.length}`)).toBeVisible();
    for (let k = 0; k < 2; k++) await page.keyboard.press("ArrowLeft");
    for (let k = 0; k < q.options.indexOf(q.answer); k++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(page.getByText(`✓ ${q.answer}`)).toBeVisible({ timeout: 10_000 });
  });
  test("giao hàng: giữ phím lái xe chạy vòng quanh thì tới được một nhà", async ({ page }) => {
    await play(page, "Lên xe giao hàng");
    await expect(page.getByText(/· 1\/\d+/)).toBeVisible();
    await page.waitForTimeout(500);
    await page.keyboard.down("ArrowRight");
    await expect(page.getByRole("group", { name: "Chọn nhà để giao" }).getByRole("button").first()).toBeDisabled({ timeout: 10_000 });
    await page.keyboard.up("ArrowRight");
  });
});

test.describe("không gian chủ đề", () => {
  test("các mục mở được bằng chuột và bàn phím, có ghi công, axe sạch", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await login(page);
    await page.goto("/zone/OFFICE");
    await expect(page.locator(".stage3d canvas")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("tab", { name: "Khám phá" })).toHaveAttribute("aria-selected", "true");
    expect(await axe(page)).toEqual([]);
    await page.getByRole("tab", { name: "Tranh ảnh" }).click();
    await expect(page.getByRole("tabpanel").getByRole("img").first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("tab", { name: "Bài báo" }).click();
    const art = page.getByRole("article").first();
    await expect(art.getByRole("link", { name: /Wikipedia/ })).toBeVisible();
    await art.getByRole("button").nth(1).click(); // từ được tô trong bài
    await expect(page.getByRole("status").getByRole("button", { name: /Nghe từ/ })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    // thử lại được: trình duyệt headless đôi khi tự đưa tiêu điểm về phần tử đầu trang (không phải do app gọi focus)
    await expect(async () => {
      await page.getByRole("tab", { name: "Bài báo" }).click();
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("tab", { name: "Từ vựng" })).toBeFocused({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(page.getByText("có trong bài học").first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("tab", { name: "Ngữ pháp" }).click();
    await expect(page.getByRole("article").first()).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
  test("vùng chưa có bài vẫn vào đọc được từ thị trấn, không có nút Vào học; vùng lạ báo lỗi", async ({ page }) => {
    await login(page);
    await zones(page).getByRole("button", { name: /Sân bay/ }).click();
    await expect(page).toHaveURL(/\/zone\/AIRPORT$/, { timeout: 15_000 });
    await expect(page.getByText("Vùng này chưa có bài học chấm điểm.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Vào học" })).toHaveCount(0);
    await page.goto("/zone/KHONG_CO");
    await expect(page.getByText("Vùng học không tồn tại")).toBeVisible();
  });
  test("bản 2D: từ danh sách vùng vào không gian, vẫn đủ 7 mục và vào học được", async ({ page }) => {
    await login(page, { reduced_effects: true });
    await page.getByRole("button", { name: /Khách sạn/ }).click();
    await expect(page.getByRole("heading", { name: "Khách sạn" })).toBeVisible();
    await expect(page.locator(".stage3d")).toHaveCount(0);
    await page.getByRole("link", { name: "Về thị trấn" }).click();
    await zones(page).getByRole("button", { name: /Văn phòng/ }).click();
    await expect(page.getByRole("tab")).toHaveCount(7);
    await page.getByRole("button", { name: "Vào học" }).click();
    await expect(page.getByText(/Thẻ từ 1\/5/)).toBeVisible();
  });
});
