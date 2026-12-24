import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { checkOrigin } from "../src/server/http";
import { resetEnvCache } from "../src/server/env";

const post = (origin?: string, host = "192.168.1.20:3000") =>
  new NextRequest("http://localhost:3000/api/auth/register", { method: "POST", headers: { host, ...(origin ? { origin } : {}) } });

afterEach(() => { vi.unstubAllEnvs(); resetEnvCache(); });

describe("checkOrigin", () => {
  it("dev: cho phép Origin trùng Host (mở qua IP LAN)", () => {
    expect(() => checkOrigin(post("http://192.168.1.20:3000"))).not.toThrow();
  });
  it("dev: vẫn chặn Origin lạ, khác cổng hoặc thiếu Origin", () => {
    for (const o of ["http://evil.example", "http://192.168.1.20:4000", undefined]) expect(() => checkOrigin(post(o))).toThrow();
  });
  it("production: không tin header Host, chỉ nhận APP_ORIGIN", () => {
    vi.stubEnv("NODE_ENV", "production");
    resetEnvCache();
    expect(() => checkOrigin(post("http://192.168.1.20:3000"))).toThrow();
    expect(() => checkOrigin(post("http://localhost:3000"))).not.toThrow();
  });
});
