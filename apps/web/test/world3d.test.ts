import { describe, expect, it } from "vitest";
import { autoSpeed, byUnlock, clampToPlaza, FOUNTAIN, plots, stepToward, WALK_LIMIT, type Vec2 } from "@/components/three/layout";
import { decideView } from "@/lib/view3d";

const len = (p: Vec2) => Math.hypot(p.x, p.z);

describe("chọn 2D/3D", () => {
  const base = { flag: true, reduced: false, webgl: true, weak: false, pref: null } as const;
  it("mặc định 3D ở máy đủ mạnh, 2D ở máy yếu; lựa chọn của người dùng thắng", () => {
    expect(decideView(base)).toEqual({ available: true, on: true });
    expect(decideView({ ...base, weak: true })).toEqual({ available: true, on: false });
    expect(decideView({ ...base, weak: true, pref: "3d" }).on).toBe(true);
    expect(decideView({ ...base, pref: "2d" })).toEqual({ available: true, on: false });
  });
  it("tắt cờ, giảm chuyển động hoặc không có WebGL → luôn 2D dù đã chọn 3D", () => {
    for (const o of [{ flag: false }, { reduced: true }, { webgl: false }]) expect(decideView({ ...base, pref: "3d", ...o })).toEqual({ available: false, on: false });
  });
});

describe("bố cục thị trấn", () => {
  it("mọi số vùng 0–14: nhà không chồng nhau, cửa nằm trong vùng đi được, chừa trống phía camera", () => {
    for (let n = 0; n <= 14; n++) {
      const ps = plots(n);
      expect(ps).toHaveLength(n);
      ps.forEach((a, i) => {
        expect(len(a.door)).toBeLessThan(WALK_LIMIT);
        expect(a.z, `lô ${i}/${n}`).toBeLessThan(12);
        for (const b of ps.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
      });
    }
  });
  it("xếp theo level mở khóa, giữ thứ tự gốc khi bằng nhau", () => {
    expect(byUnlock([{ id: "a", min_level: 3 }, { id: "b", min_level: 1 }, { id: "c", min_level: 1 }]).map((z) => z.id)).toEqual(["b", "c", "a"]);
  });
  it("từ mọi điểm đều tới được mọi cửa, không đi xuyên đài phun nước, không quá ~2,5 giây", () => {
    const starts: Vec2[] = [];
    for (let a = 0; a < 24; a++) for (const r of [FOUNTAIN, 6, WALK_LIMIT]) starts.push({ x: Math.sin((a * Math.PI) / 12) * r, z: Math.cos((a * Math.PI) / 12) * r });
    for (const s of starts) for (const { door } of plots(9)) {
      let p = s, t = 0;
      const v = autoSpeed(Math.hypot(door.x - s.x, door.z - s.z));
      while ((p.x !== door.x || p.z !== door.z) && t < 5) { p = stepToward(p, door, v / 60); t += 1 / 60; expect(len(p)).toBeGreaterThan(FOUNTAIN - 0.05); }
      expect(t).toBeLessThan(2.5);
    }
  });
  it("clampToPlaza đưa điểm ngoài/giữa đài phun nước về chỗ hợp lệ", () => {
    for (const p of [{ x: 0, z: 0 }, { x: 0.5, z: 0 }, { x: 50, z: -50 }]) { const r = len(clampToPlaza(p)); expect(r).toBeGreaterThan(FOUNTAIN - 1e-9); expect(r).toBeLessThan(WALK_LIMIT + 1e-9); }
    expect(clampToPlaza({ x: 5, z: 5 })).toEqual({ x: 5, z: 5 });
  });
});
