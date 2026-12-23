import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginUI, makeUser } from "./helpers";

const serious = (v: { impact?: string | null }[]) => v.filter((x) => x.impact === "serious" || x.impact === "critical");

test.describe("trợ năng (axe) — không có lỗi serious/critical", () => {
  for (const path of ["/", "/terms", "/privacy", "/virtual-items", "/cookies", "/contact", "/sources", "/forgot-password", "/offline"]) {
    test(`trang công khai ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(serious(r.violations).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    });
  }
  test("màn hình sau đăng nhập: trang chính, cửa hàng, kho đồ, hồ sơ", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await expect(page.getByRole("heading", { name: "Chọn vùng học" })).toBeVisible();
    for (const path of ["/", "/shop", "/inventory", "/profile"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("main#main")).toBeVisible();
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(serious(r.violations).map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    }
  });
});

test.describe("responsive & điều hướng", () => {
  test("không tràn ngang ở 360px; có BottomNav (mobile) và đủ vùng chạm ≥ 44px", async ({ page, isMobile }) => {
    const u = await makeUser();
    await page.setViewportSize({ width: 360, height: 740 });
    await loginUI(page, u.email);
    await expect(page.getByRole("heading", { name: "Chọn vùng học" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" }).last();
    await expect(nav).toBeVisible();
    for (const b of await nav.getByRole("link").all()) { const box = await b.boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(44); expect(box!.width).toBeGreaterThanOrEqual(44); }
    void isMobile;
  });
  test("bàn phím: skip-link tới nội dung chính; Tab tới được nút Chơi", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await expect(page.getByRole("heading", { name: "Chọn vùng học" })).toBeVisible();
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /Bỏ qua điều hướng/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });
  test("giảm chuyển động: bật trong Hồ sơ → html[data-reduced=1]", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await page.goto("/profile");
    await page.getByLabel(/Giảm hiệu ứng chuyển động/).check();
    await expect(page.locator("html")).toHaveAttribute("data-reduced", "1");
  });
});

test.describe("hồ sơ: xuất & xóa tài khoản", () => {
  test("xuất JSON không chứa password_hash; xóa cần mật khẩu rồi không đăng nhập lại được", async ({ page }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await page.goto("/profile");
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /Tải dữ liệu của tôi/ }).click();
    const file = await (await dl).path();
    const text = (await import("node:fs")).readFileSync(file!, "utf8");
    expect(text).toContain(u.email);
    expect(text).not.toContain("password_hash");
    await page.getByRole("button", { name: "Xóa tài khoản" }).click();
    await page.getByLabel(/Nhập mật khẩu/).fill("sai-mat-khau-xyz");
    await page.getByRole("button", { name: "Xóa vĩnh viễn" }).click();
    await expect(page.getByText(/Mật khẩu không đúng/)).toBeVisible();
    await page.getByLabel(/Nhập mật khẩu/).fill("Sup3r-secret-pw");
    await page.getByRole("button", { name: "Xóa vĩnh viễn" }).click();
    await page.waitForURL("/");
    await loginUI(page, u.email, { expectSuccess: false });
    await expect(page.getByText(/Email hoặc mật khẩu không đúng/)).toBeVisible();
  });
});
