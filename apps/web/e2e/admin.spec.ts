import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loginUI, makeUser } from "./helpers";

test.describe("quản trị: nhập dữ liệu & tài khoản (US-8.9, 8.10)", () => {
  test("đọc file mẫu Excel/CSV ngay trong trình duyệt và kiểm tra trước (không ghi)", async ({ page }) => {
    const admin = await makeUser({ admin: true, name: "Quản trị" });
    await loginUI(page, admin.email);
    await page.goto("/admin/import");
    for (const ext of ["xlsx", "csv"]) {
      await page.getByLabel("Chọn file .xlsx hoặc .csv").setInputFiles(`public/templates/lucy-tu-vung-mau.${ext}`);
      await expect(page.getByText("Đọc được 2 dòng.")).toBeVisible();
      await page.getByLabel("Giấy phép").fill("tự biên soạn");
      await page.getByLabel("Ghi công").fill("Người soạn");
      const rights = page.getByRole("checkbox", { name: "Tôi có quyền sử dụng nội dung này" });
      await rights.check();
      await page.getByRole("button", { name: "Kiểm tra trước" }).click();
      await expect(page.getByRole("heading", { name: "Kết quả kiểm tra (chưa lưu)" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Nhập vào kho" })).toBeDisabled();
    }
    expect((await new AxeBuilder({ page }).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  });

  test("tạo tài khoản, nhận mật khẩu tạm, khóa rồi người đó không đăng nhập được", async ({ page, browser }) => {
    const admin = await makeUser({ admin: true, name: "Quản trị" });
    await loginUI(page, admin.email);
    await page.goto("/admin/users");
    const email = `e2e_admin_${Date.now()}@test.dev`;
    await page.getByText("Tạo tài khoản mới").click();
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.getByRole("textbox", { name: "Tên hiển thị" }).fill("Học viên mới");
    await page.getByRole("button", { name: "Tạo", exact: true }).click();
    const password = await page.locator("code").innerText();
    await page.getByRole("button", { name: email }).click();
    await page.getByLabel(/Lý do/).fill("Kiểm thử khóa tài khoản");
    await page.getByRole("button", { name: "Khóa tài khoản" }).click();
    await expect(page.getByRole("button", { name: "Mở khóa" })).toBeVisible();
    const other = await browser.newContext();
    const r = await other.request.post("/api/auth/login", { data: { email, password }, headers: { origin: new URL(page.url()).origin } });
    expect(r.status()).toBe(403);
    await other.close();
  });
});
