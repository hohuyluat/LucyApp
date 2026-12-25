import path from "node:path";
import { fileURLToPath } from "node:url";

const dev = process.env.NODE_ENV !== "production";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// US-0.6: CSP/HSTS/… (CSP cho phép ảnh/audio từ R2 + YouTube sẽ được thêm khi bật các tính năng đó)
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "media-src 'self' blob: https:",
  // clip YouTube (chỉ nocookie) nhúng trong iframe; không cho script/nguồn khác của YouTube
  "frame-src https://www.youtube-nocookie.com",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // gói Windows tự chạy: build riêng ra .next-win (không đụng .next của dev server) ở dạng standalone
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(process.env.LUCY_STANDALONE ? { output: "standalone", outputFileTracingRoot: repoRoot } : {}),
  transpilePackages: ["@lucy/game-engine", "@lucy/schemas", "@lucy/content"],
  serverExternalPackages: ["mongodb", "@node-rs/argon2"],
  poweredByHeader: false,
  async headers() {
    return [
      // SW luôn được kiểm tra lại, không cache lâu (cập nhật kịp thời)
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      // ảnh minh họa không đổi theo bản build: cho trình duyệt giữ 7 ngày
      { source: "/art/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
      ],
    }];
  },
};
export default nextConfig;
