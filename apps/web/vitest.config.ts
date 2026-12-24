import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  esbuild: { jsx: "automatic" }, // test có import component .tsx
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    env: { MONGODB_URI: process.env.TEST_MONGODB_URI ?? "mongodb://localhost:27027/?replicaSet=rs0&directConnection=true", JWT_SECRET: "test-secret-test-secret-test-secret-123", APP_ORIGIN: "http://localhost:3000" },
    testTimeout: 60000,
    hookTimeout: 60000,
    // mỗi file dùng DB riêng; chạy tuần tự để Mongo local không bị quá tải
    fileParallelism: false,
  },
});
