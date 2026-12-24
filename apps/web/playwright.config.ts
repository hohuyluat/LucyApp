import { defineConfig, devices } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
/** Thế giới 3D vẽ bằng CPU rất nặng khi chạy nhiều mảnh song song: máy Linux có GPU thì đặt E2E_GPU=1. */
const GPU = process.env.E2E_GPU ? { channel: "chromium", launchOptions: { args: ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] } } : {};
/** US-10.7: E2E trình duyệt thật. Chạy sau `pnpm build`; tự khởi động `next start` nếu chưa có server. */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: BASE, trace: "retain-on-failure", screenshot: "only-on-failure", locale: "vi-VN", ...GPU },
  webServer: { command: "pnpm start", url: `${BASE}/api/health`, reuseExistingServer: true, timeout: 60_000, env: { PORT: new URL(BASE).port || "3100" } },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 5"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /play\.spec/ },
  ],
});
