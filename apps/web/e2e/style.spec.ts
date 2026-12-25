import { expect, test } from "@playwright/test";
import { loginUI, makeUser } from "./helpers";

test("Hồ sơ: đổi sang nhân vật nam và tông bạc hà → nhớ sau khi tải lại, tên nhân vật đổi theo", async ({ page }) => {
  const u = await makeUser(); await loginUI(page, u.email);
  await page.goto("/profile");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sky");
  await page.getByRole("radio", { name: "Luca (nam)" }).click();
  await expect(page.getByRole("radio", { name: "Luca (nam)" })).toBeChecked();
  await page.getByRole("radio", { name: "Xanh bạc hà" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "mint");
  await page.goto("/house");
  await expect(page.getByRole("heading", { name: "Nhà Luca" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "mint");
});
test("người mới: chọn nhân vật và tông màu ngay bước đầu", async ({ page }) => {
  const u = await makeUser({ onboarded: false }); await loginUI(page, u.email, { expectSuccess: false });
  await page.getByRole("radio", { name: "Luca (nam)" }).click();
  await page.getByRole("radio", { name: "Vàng nắng" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunny");
  await page.getByRole("radio", { name: /750/ }).click();
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunny");
});
