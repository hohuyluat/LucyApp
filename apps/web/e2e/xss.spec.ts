import { expect, test } from "@playwright/test";
import { db, loginUI, makeUser } from "./helpers";

// SEC-3: tên hiển thị là dữ liệu người dùng duy nhất được in ra nhiều nơi. Payload ≤ 20 ký tự (giới hạn tên) vẫn đủ để chạy script nếu bị chèn HTML.
const PAYLOADS = ["<svg onload=X=1>", "<img src=x onerror=X=1>".slice(0, 20), "\"><script>X=1</script>".slice(0, 20)];

for (const payload of PAYLOADS) {
  test(`tên hiển thị "${payload}" được in như chữ, không thành HTML/script ở HUD, Hồ sơ, Cửa hàng`, async ({ page }) => {
    const u = await makeUser({ name: payload });
    const stored = (await (await db()).c.users.findOne({ email: u.email }))!.display_name;
    let injected = false;
    page.on("dialog", async (d) => { injected = true; await d.dismiss(); });
    await page.addInitScript(() => { (window as unknown as { X?: number }).X = undefined; });
    await loginUI(page, u.email);
    for (const path of ["/", "/profile", "/shop", "/inventory"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => (window as unknown as { X?: number }).X), `${path}: script từ tên hiển thị đã chạy`).toBeUndefined();
      expect(await page.locator("main svg[onload], main img[onerror], main script:not([src])").count(), `${path}: phần tử HTML bị chèn`).toBe(0);
    }
    expect(injected).toBe(false);
    // chữ hiển thị đúng là giá trị đã lưu (nếu server đã làm sạch thì so với giá trị đã lưu)
    await page.goto("/profile");
    await expect(page.getByText(stored, { exact: true }).first()).toBeVisible();
  });
}
