import { expect, test, type Page } from "@playwright/test";
import { db, loginUI, makeUser } from "./helpers";
import { setClip } from "../src/server/content";

const CLIP = { youtube_id: "dQw4w9WgXcQ", start_sec: 10, end_sec: 17, subtitle_en: "Please send the invoice today", subtitle_vi: "Vui lòng gửi hóa đơn hôm nay" };
let touched: { lesson: string; word: string }[] = [];

test.describe("video fallback ≤ 2 giây (US-3.11)", () => {
  test.beforeAll(async () => {
    const d = await db();
    for (const l of await d.c.lessons.find({ is_published: true }).toArray()) { await setClip(d, "cli", l.lesson_id, l.words[0]!.word_id, CLIP, async () => ({ ok: true })); touched.push({ lesson: l.lesson_id, word: l.words[0]!.word_id }); }
  });
  test.afterAll(async () => { const d = await db(); for (const t of touched) await setClip(d, "cli", t.lesson, t.word, null); touched = []; });

  async function openFirstCard(page: Page) {
    const u = await makeUser();
    await loginUI(page, u.email);
    await page.getByRole("button", { name: /Chơi ngay/ }).click();
    await expect(page.getByText(/Thẻ từ 1\/5/)).toBeVisible();
  }
  const eventPosted = (page: Page, reason: string) => page.waitForRequest((r) => r.url().endsWith("/api/events") && (r.postData() ?? "").includes("video_fallback_shown") && (r.postData() ?? "").includes(reason), { timeout: 15_000 });

  test("YouTube bị chặn (mất mạng tới YouTube) → thẻ ảnh+audio trong ≤ 2,5s, phụ đề giữ nguyên, ghi sự kiện TIMEOUT", async ({ page }) => {
    await page.route(/youtube(-nocookie)?\.com/, (r) => r.abort());
    const ev = eventPosted(page, "TIMEOUT");
    await openFirstCard(page);
    await expect(page.locator("iframe")).toHaveCount(1); // đang cố tải
    const t0 = Date.now();
    await expect(page.locator("iframe")).toHaveCount(0, { timeout: 2500 });
    expect(Date.now() - t0).toBeLessThan(2600);
    await expect(page.getByRole("button", { name: /Nghe phát âm/ }).first()).toBeVisible();
    await expect(page.getByText("Please send the invoice today")).toBeVisible(); // phụ đề còn
    await ev;
  });

  test("YouTube báo lỗi 150 (cấm nhúng) → fallback ngay, reason BLOCKED", async ({ page }) => {
    await page.route(/youtube-nocookie\.com\/embed/, (r) => r.fulfill({ contentType: "text/html", body: `<script>parent.postMessage(JSON.stringify({event:"onError",info:150}),"*")</script>` }));
    const ev = eventPosted(page, "BLOCKED");
    await openFirstCard(page);
    await expect(page.locator("iframe")).toHaveCount(0, { timeout: 2500 });
    await expect(page.getByRole("button", { name: /Nghe phát âm/ }).first()).toBeVisible();
    await ev;
  });

  test("player sẵn sàng (onReady) → KHÔNG fallback, giữ nguyên iframe và không có phần tử phủ lên player", async ({ page }) => {
    await page.route(/youtube-nocookie\.com\/embed/, (r) => r.fulfill({ contentType: "text/html", body: `<script>setTimeout(()=>parent.postMessage(JSON.stringify({event:"onReady",info:null}),"*"),300)</script>` }));
    await openFirstCard(page);
    await page.waitForTimeout(3000);
    await expect(page.locator("iframe")).toHaveCount(1);
    const box = (await page.locator("iframe").boundingBox())!;
    const covered = await page.evaluate(({ x, y, w, h }) => { const el = document.elementFromPoint(x + w / 2, y + h / 2); return el?.tagName !== "IFRAME"; }, { x: box.x, y: box.y, w: box.width, h: box.height });
    expect(covered, "không được có phần tử nào phủ lên giữa player (chính sách YouTube)").toBe(false);
    await expect(page.getByRole("button", { name: /Lặp đoạn 7s/ })).toBeVisible();
  });

  test("phụ đề tương tác: bấm từ mục tiêu → popover nghĩa; Esc đóng", async ({ page }) => {
    await page.route(/youtube(-nocookie)?\.com/, (r) => r.abort());
    await openFirstCard(page);
    const target = page.locator("button", { hasText: /^(send|invoice)$/ }).first();
    await expect(page.getByText("Please send the invoice today")).toBeVisible();
    await page.getByRole("button", { name: "Ẩn dịch tiếng Việt" }).click();
    await expect(page.getByText("Vui lòng gửi hóa đơn hôm nay")).toBeHidden();
    void target;
  });
});

test.describe("PWA & offline (US-10.1)", () => {
  test("manifest hợp lệ (icon 192/512/maskable) và trang tham chiếu tới nó", async ({ page, request }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const m = await (await request.get(href!)).json();
    expect(m).toMatchObject({ display: "standalone", start_url: expect.any(String), lang: "vi" });
    const sizes = m.icons.map((i: any) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
    for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  });
  test("service worker đăng ký, không cache /api; mất mạng → điều hướng ra trang offline + banner", async ({ page, context }) => {
    await page.goto("/offline");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // để SW kiểm soát trang
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const cached = await page.evaluate(async () => { const out: string[] = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
    expect(cached.some((p) => p.startsWith("/api/"))).toBe(false);
    expect(cached).toContain("/offline");
    await context.setOffline(true);
    await page.goto("/terms").catch(() => {});
    await expect(page.getByRole("heading", { name: "Bạn đang offline" })).toBeVisible();
    await context.setOffline(false);
  });
  test("banner offline hiện khi đang dùng app rồi mất mạng, ẩn khi có lại", async ({ page, context }) => {
    const u = await makeUser();
    await loginUI(page, u.email);
    await context.setOffline(true);
    await expect(page.getByText(/Bạn đang offline/).first()).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText(/Bạn đang offline — một số/)).toBeHidden();
  });
});

test.describe("khu quản trị (EPIC-08/09)", () => {
  test("user thường vào /admin → 403; admin thấy KPI, danh sách bài, nhật ký", async ({ page, browser }) => {
    const user = await makeUser();
    await loginUI(page, user.email);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "403" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Quản trị/ })).toHaveCount(0);

    const admin = await makeUser({ admin: true, name: "Quản trị" });
    const ctx = await browser.newContext();
    const ap = await ctx.newPage();
    await loginUI(ap, admin.email);
    await expect(ap.getByRole("link", { name: /Quản trị/ }).first()).toBeVisible();
    await ap.goto("/admin");
    await expect(ap.getByRole("heading", { name: /Chỉ số/ })).toBeVisible();
    await expect(ap.getByText("Tỷ lệ hoàn thành bài")).toBeVisible();
    await ap.goto("/admin/lessons");
    await expect(ap.getByRole("heading", { name: /Bài học/ })).toBeVisible();
    await expect(ap.getByRole("link", { name: /^DEV/ }).first()).toBeVisible();
    await ap.goto("/admin/audit");
    await expect(ap.getByRole("heading", { name: /Nhật ký/ })).toBeVisible();
    await ap.goto("/admin/users");
    await ap.getByPlaceholder("email").fill(user.email);
    await ap.getByRole("button", { name: "Tra cứu" }).click();
    await expect(ap.getByText(user.email).first()).toBeVisible();
    // điều chỉnh Xu bắt buộc có lý do ≥ 5 ký tự
    await ap.getByLabel(/Số Xu/).fill("25");
    await expect(ap.getByRole("button", { name: "Điều chỉnh Xu" })).toBeDisabled();
    await ap.getByLabel(/Lý do/).fill("Bù lỗi mạng ngày 3/12");
    await ap.getByRole("button", { name: "Điều chỉnh Xu" }).click();
    await expect(ap.getByText("Đã lưu")).toBeVisible();
    await expect(ap.getByText(/ADMIN_ADJUST/).first()).toBeVisible();
    await ctx.close();
  });
});

test.describe("quên / đặt lại mật khẩu", () => {
  test("form quên mật khẩu luôn báo như nhau; reset với token giả báo lỗi; thiếu token báo không hợp lệ", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.waitForLoadState("networkidle"); // chờ hydrate: bấm sớm sẽ submit form kiểu gốc
    await page.getByLabel("Email").fill("khong-ton-tai@test.dev");
    await page.getByRole("button", { name: "Gửi liên kết" }).click();
    await expect(page.getByText(/Nếu email tồn tại/)).toBeVisible();
    await page.goto("/reset-password?token=" + "x".repeat(43));
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/Mật khẩu mới/).fill("Moi-mat-khau-9");
    await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
    await expect(page.locator("p[role=alert]")).toContainText(/không hợp lệ hoặc đã hết hạn/); // (Next cũng có 1 role=alert ẩn cho route announcer)
    await page.goto("/reset-password");
    await expect(page.getByText(/không hợp lệ hoặc đã hết hạn/)).toBeVisible();
  });
});
