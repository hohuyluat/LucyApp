import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { commandOf } from "@lucy/game-engine";
import { ObjectId } from "mongodb";
import { adjustCoins } from "../src/server/admin";
import type { OrdersStart } from "../src/lib/life";
import { db, loginUI, makeUser } from "./helpers";

async function enter(page: Page, o: { reduced?: boolean; coins?: number } = {}) {
  const u = await makeUser(), d = await db(), _id = new ObjectId(u.id);
  if (o.reduced) await d.c.users.updateOne({ _id }, { $set: { "settings.reduced_effects": true } });
  if (o.coins) await adjustCoins(d, new ObjectId(), _id, o.coins, "Kiểm thử E2E nhà Lucy");
  await loginUI(page, u.email);
  await page.goto("/house");
  await expect(o.reduced ? page.locator(".house-2d") : page.locator(".stage3d canvas")).toBeVisible();
  await expect(says(page)).not.toHaveText(""); // Lucy chào thì mới nghe lệnh được
  return { ...u, _id };
}
const errorsOf = (page: Page) => { const e: string[] = []; page.on("pageerror", (x) => e.push(x.message)); return e; };
const axe = async (page: Page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => undefined));
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 140)} ${n.any[0]?.message ?? ""}`).join(" | ")}`);
};
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
/** Câu Lucy vừa nói. */
const says = (page: Page) => page.getByRole("status", { name: "Lucy nói" });
const box = (page: Page) => page.getByRole("textbox", { name: "Câu lệnh tiếng Anh" });
/** Gõ một câu lệnh rồi chờ Lucy đáp. */
async function tell(page: Page, text: string, line: string | RegExp) {
  await box(page).fill(text); await box(page).press("Enter");
  await expect(says(page)).toContainText(line, { timeout: 20_000 });
}

test("gõ câu lệnh tiếng Anh: Lucy làm theo, câu sai nhẹ được sửa, việc chưa làm được thì chỉ câu cần nói trước; server ghi nhận; axe sạch", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = errorsOf(page), u = await enter(page);
  expect(await axe(page)).toEqual([]); await noSideScroll(page);
  const sent = page.waitForResponse((r) => r.url().endsWith("/api/life/command"));
  await tell(page, "Sit on the sofa", "I'm sitting on the sofa.");
  expect((await sent).status()).toBe(200);
  await expect(page.getByText("Đúng rồi!")).toBeVisible();
  // thiếu "the" và gõ sai chính tả: vẫn hiểu, và chỉ ra chỗ sai
  await tell(page, "turn on tv", "I'm turning on the TV.");
  await expect(page.getByText("Nhớ “the” đứng trước danh từ.")).toBeVisible();
  await expect(page.getByText(/Ti vi đang chiếu:/)).toBeVisible({ timeout: 20_000 }); // Lucy đi tới bật rồi ti vi mới lên hình
  await expect(page.getByRole("link", { name: "Big Buck Bunny" })).toBeVisible();
  await tell(page, "wacth TV", "I'm watching TV.");
  await expect(page.getByText("“wacth” viết đúng là “watch”.")).toBeVisible();
  // muốn ăn thì phải mở tủ lạnh trước
  await tell(page, "Eat the apple", "The fridge is closed.");
  await expect(page.getByText("Hãy nói câu này trước:")).toBeVisible();
  await page.getByRole("listitem").getByRole("button", { name: /^Open the fridge\./ }).first().click();
  await expect(says(page)).toContainText("I'm opening the fridge.", { timeout: 20_000 });
  await tell(page, "Take the apple and eat it", "I'm eating the apple.");
  // câu Lucy không hiểu: nói rõ vì sao, gợi ý câu gần đúng
  await tell(page, "mở cửa", "Please speak English.");
  await expect(page.getByText("Hãy ra lệnh bằng tiếng Anh nhé.")).toBeVisible();
  await box(page).fill("open"); await box(page).press("Enter");
  await expect(page.getByText("“open” cái gì? Câu còn thiếu đồ vật.")).toBeVisible();
  await expect(page.getByText("Có phải bạn muốn nói:")).toBeVisible();
  expect(await axe(page)).toEqual([]); await noSideScroll(page);
  const acts = await (await db()).c.life_runs.find({ user_id: u._id, kind: "ACT" }).project({ "result.act": 1 }).toArray(), did = acts.map((x) => (x as { result: { act: string } }).result.act);
  expect(did).toEqual(expect.arrayContaining(["SIT:sofa", "ON:television", "WATCH", "OPEN:refrigerator", "TAKE:apple", "EAT:apple"]));
  expect(did.filter((x) => x === "EAT:apple")).toHaveLength(1); // lần tủ còn đóng không được tính
  expect(errors).toEqual([]);
});

test("ghép câu bằng thẻ từ, không cần bàn phím; tự nhớ thì giấu câu tiếng Anh và nhớ lựa chọn sau tải lại", async ({ page }) => {
  await enter(page);
  const tiles = page.getByRole("group", { name: "Bấm từ để ghép câu" });
  for (const w of ["Open", "the", "window"]) await tiles.getByRole("button", { name: w, exact: true }).click();
  await expect(box(page)).toHaveValue(/^Open the window\s*$/);
  await page.getByRole("button", { name: "Xóa từ cuối" }).click();
  await expect(box(page)).toHaveValue(/^Open the\s*$/);
  await tiles.getByRole("button", { name: "door", exact: true }).click();
  await page.getByRole("button", { name: "Ra lệnh", exact: true }).click();
  await expect(says(page)).toContainText("I'm opening the door.", { timeout: 20_000 });
  await expect(box(page)).toHaveValue("");
  const ideas = page.getByRole("region", { name: "Gợi ý" });
  await expect(ideas.getByRole("button", { name: /^[A-Z][a-z' ]+/ }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: "Tự nhớ câu tiếng Anh" }).check();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Tự nhớ câu tiếng Anh" })).toBeChecked();
  const hidden = ideas.getByRole("button", { name: /^Xem câu tiếng Anh: / });
  const n = await hidden.count();
  expect(n).toBeGreaterThanOrEqual(3);
  await hidden.first().click();
  await expect(hidden).toHaveCount(n - 1);
  expect(await axe(page)).toEqual([]);
});

test("thử thách 5 câu: đọc tiếng Việt, tự ra lệnh; server chấm lại, thưởng một lần, câu sai vào lịch ôn", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = errorsOf(page), u = await enter(page);
  await page.getByRole("button", { name: /^Thử thách 5 câu/ }).click();
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/life/start"));
  await page.getByRole("button", { name: "Bắt đầu thử thách" }).click();
  const start = (await (await resp).json()) as OrdersStart;
  expect(start.orders).toHaveLength(5);
  expect(await axe(page)).toEqual([]);
  for (const [i, q] of start.orders.entries()) {
    await expect(page.getByText(`Câu ${i + 1}/5`)).toBeVisible();
    const right = commandOf(q.id, q.x)!.say;
    if (i === 1) {
      await page.getByRole("button", { name: "Mình chưa nhớ" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Câu đúng là:" })).toContainText(right);
    } else {
      await box(page).fill(right.toLowerCase().replace(/[.?]/g, "")); await page.getByRole("button", { name: "Trả lời" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Chính xác!" })).toBeVisible();
    }
    await page.getByRole("button", { name: i === 4 ? "Xem kết quả" : "Tiếp theo" }).click();
  }
  await expect(page.getByText("Đúng 4/5")).toBeVisible();
  await expect(page.getByText(/^\+\d+ XP · \+\d+ Xu$/)).toBeVisible();
  expect(await axe(page)).toEqual([]); await noSideScroll(page);
  const d = await db(), run = await d.c.life_runs.findOne({ user_id: u._id, kind: "ORDERS" });
  expect([run?.status, run?.rewarded, await d.c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_LIFE" })]).toEqual(["DONE", true, 1]);
  await page.getByRole("button", { name: "Quay lại" }).click();
  await expect(page.getByRole("region", { name: "Gợi ý" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("chạm đồ vật thấy các câu dùng với nó; bảng mọi câu lệnh; bảo mở cửa rồi đi ra ngoài thì ra thị trấn", async ({ page }) => {
  const errors = errorsOf(page);
  await enter(page);
  await page.getByRole("tab", { name: "Đồ vật" }).click();
  await page.getByRole("button", { name: "guitar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "guitar" })).toBeVisible();
  const use = page.getByRole("region", { name: "Ra lệnh với “guitar”" });
  expect(await axe(page)).toEqual([]);
  await use.getByRole("button", { name: /^Play the guitar\./ }).click();
  await expect(page.getByRole("tab", { name: "Sinh hoạt" })).toHaveAttribute("aria-selected", "true");
  await expect(says(page)).toContainText("I'm playing the guitar.", { timeout: 20_000 });
  await page.getByText(/^Mọi câu Lucy hiểu \(\d+ câu\)/).click();
  const all = page.getByRole("region", { name: "Bật, tắt, mở, đóng" });
  await expect(all).toBeVisible();
  expect(await axe(page)).toEqual([]); await noSideScroll(page);
  await all.getByRole("button", { name: "Open the door.", exact: true }).click();
  await expect(says(page)).toContainText("I'm opening the door.", { timeout: 20_000 });
  await box(page).fill("Go outside"); await box(page).press("Enter");
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await expect(page.getByRole("group", { name: "Thị trấn Lucy 3D" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mua thảm rồi bày ra; axe sạch", async ({ page }) => {
  await enter(page, { coins: 5000 });
  await page.getByRole("tab", { name: "Trang trí" }).click();
  const buy = page.getByRole("button", { name: /^Mua .*[Tt]hảm/ }).and(page.locator(":enabled")).first();
  expect(await buy.getAttribute("aria-label")).toMatch(/Xu/);
  await buy.click();
  await expect(page.getByRole("status").filter({ hasText: /mua/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Cất đi: .*[Tt]hảm/ })).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test("bản đồ họa nhẹ: ra lệnh vẫn thấy ti vi chiếu và đồ đạc đổi trạng thái; màn hình 360 px không tràn", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const errors = errorsOf(page);
  await enter(page, { reduced: true });
  await expect(page.locator(".stage3d")).toHaveCount(0);
  await tell(page, "Turn on the TV", "I'm turning on the TV.");
  const facts = page.getByRole("list", { name: "Trong nhà lúc này" });
  await expect(facts).toContainText("Ti vi đang bật");
  await expect.poll(() => page.locator(".house-2d video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await tell(page, "Open the fridge", "I'm opening the fridge.");
  await tell(page, "Take the banana", "I'm taking the banana.");
  await expect(facts).toContainText("Trong tay: quả chuối");
  await tell(page, "Brush your teeth", /./);
  expect(await axe(page)).toEqual([]); await noSideScroll(page);
  await tell(page, "Open the door", "I'm opening the door.");
  await box(page).fill("Go outside"); await box(page).press("Enter");
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  expect(errors).toEqual([]);
});

test("điện thoại: bảng trong nhà chừa gần nửa màn hình phía trên cho nhân vật, bốn mục vừa một hàng", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "chỉ cho điện thoại");
  const u = await makeUser(); await loginUI(page, u.email); await page.goto("/house");
  const first = page.getByRole("tab", { name: "Sinh hoạt" }), h = page.viewportSize()!;
  await expect(first).toBeVisible(); expect((await first.boundingBox())!.y).toBeGreaterThan(h.height * 0.46);
  await expect(page.getByRole("link", { name: "Về thị trấn" }).or(page.locator(".house-page > header a")).first()).toBeInViewport();
  for (const n of ["Sinh hoạt", "Đồ vật", "Nói chuyện", "Trang trí"]) { const t = page.getByRole("tab", { name: n }), b = (await t.boundingBox())!; expect(b.x + b.width).toBeLessThanOrEqual(h.width); expect(await t.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true); }
});
