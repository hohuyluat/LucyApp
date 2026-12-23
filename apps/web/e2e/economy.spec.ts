import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { adjustCoins } from "../src/server/admin";
import { db, loginUI, makeUser } from "./helpers";

test.describe("hành trình kinh tế trên trình duyệt (US-10.6 #2)", () => {
  test("thiếu Xu / thiếu level bị từ chối ngay ở nút; đủ Xu → xác nhận → mua → vào kho → trang bị → hiện trên Cú", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await page.goto("/shop");
    await expect(page.getByRole("heading", { name: /Cửa hàng/ })).toBeVisible();

    // 50 Xu tân thủ, Lv1: có món "Thiếu N Xu" và món khóa theo level — cả hai đều là nút vô hiệu hóa, không bấm mua được
    await expect(page.getByRole("button", { name: /^Thiếu \d+ Xu$/ }).first()).toBeDisabled();
    await expect(page.getByRole("button", { name: /Cần Lv \d+/ }).first()).toBeDisabled();
    expect(await page.getByRole("button", { name: /^Mua .* giá \d+ Xu$/ }).count(), "50 Xu không đủ mua món nào đang bán ở Lv1").toBe(0);

    // cấp Xu qua dịch vụ ví (đúng đường, có sổ cái) rồi tải lại
    await adjustCoins(await db(), new ObjectId(), new ObjectId(u.id), 500, "Kiểm thử E2E cửa hàng");
    await page.reload();
    // bỏ Khiên Streak (vật phẩm tiêu hao, không "trang bị" được) để chọn một món mặc được lên Cú
    const buy = page.getByRole("button", { name: /^Mua (?!Khiên).* giá \d+ Xu$/ }).first();
    await expect(buy).toBeVisible();
    const label = (await buy.getAttribute("aria-label"))!;
    const [, name, price] = /^Mua (.*) giá (\d+) Xu$/.exec(label)!;
    await buy.click();

    const dlg = page.getByRole("dialog", { name: "Xác nhận mua" });
    await expect(dlg).toContainText(`Giá ${price} Xu`);
    await expect(dlg).toContainText(`Số dư sau khi mua: ${550 - Number(price)} Xu`);
    await dlg.getByRole("button", { name: "Mua ngay" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Đã mua/ })).toContainText(name!.replace(/^\S+\s/, ""));
    await expect(page.getByLabel(`${550 - Number(price)} Xu`).first()).toBeVisible();

    // vào kho → trang bị → nút chuyển sang "Gỡ" (aria-pressed) → /api/me phản ánh món đang mặc
    await page.goto("/inventory");
    const equip = page.getByRole("button", { name: "Trang bị" }).first();
    await expect(equip).toBeVisible();
    await equip.click();
    await expect(page.getByRole("button", { name: "Gỡ", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
    const me = await (await page.request.get("/api/me")).json();
    expect(me.equipped.length).toBeGreaterThanOrEqual(1);
    expect(me.wallet.coins).toBe(550 - Number(price));
    // Cú ở khung xem trước thật sự đang mặc món vừa trang bị
    await expect(page.locator(`[aria-label="Xem trước nhân vật"]`).first()).toContainText(me.equipped[0].emoji);
  });

  test("mua lặp bằng hai thao tác gần nhau không trừ Xu hai lần (idempotency + trạng thái 'Đã sở hữu')", async ({ page }) => {
    const u = await makeUser();
    await adjustCoins(await db(), new ObjectId(), new ObjectId(u.id), 500, "Kiểm thử E2E mua lặp");
    await loginUI(page, u.email);
    await page.goto("/shop");
    // bỏ Khiên Streak (vật phẩm tiêu hao, không "trang bị" được) để chọn một món mặc được lên Cú
    const buy = page.getByRole("button", { name: /^Mua (?!Khiên).* giá \d+ Xu$/ }).first();
    const price = Number(/giá (\d+) Xu/.exec((await buy.getAttribute("aria-label"))!)![1]);
    await buy.click();
    await page.getByRole("dialog", { name: "Xác nhận mua" }).getByRole("button", { name: "Mua ngay" }).dblclick();
    await expect(page.getByRole("status").filter({ hasText: /Đã mua/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Đã sở hữu" }).first()).toBeDisabled();
    const me = await (await page.request.get("/api/me")).json();
    expect(me.wallet.coins).toBe(550 - price); // chỉ trừ đúng một lần
  });
});
