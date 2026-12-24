import { describe, expect, it } from "vitest";
import { drive, STOP_R, stopsFor, townPlan, type Car } from "@/components/arcade/delivery";

describe("giao hàng: lái xe và điểm giao", () => {
  it("mỗi câu có đủ điểm giao riêng, không trùng nhà nào của câu liền trước", () => {
    for (const tall of [true, false]) for (let i = 0; i < 12; i++) {
      const a = stopsFor(townPlan(tall), i, 4).map((s) => s.k), b = stopsFor(townPlan(tall), i + 1, 4).map((s) => s.k);
      expect(new Set(a).size).toBe(4);
      expect(a.filter((k) => b.includes(k))).toEqual([]);
    }
  });
  it("từ mọi điểm giao tự chạy tới được mọi điểm của câu sau, không vào công viên, nhanh hơn thời gian chờ dự phòng", () => {
    for (const tall of [true, false]) {
      const plan = townPlan(tall);
      for (let i = 0; i < 4; i++) for (const from of stopsFor(plan, i, 4)) for (const to of stopsFor(plan, i + 1, 4)) for (const h of [0, 1.6, 3.1, -1.6]) {
        const c: Car = { ...from.stop, h, v: 0, turn: 0 };
        let t = 0;
        while (Math.hypot(c.x - to.stop.x, c.z - to.stop.z) > STOP_R * 0.8 && t < 8) { drive(c, to.stop, 1 / 60, plan, "goto"); t += 1 / 60; expect(Math.hypot(c.x / plan.rx, c.z / plan.rz)).toBeGreaterThan(0.759); }
        expect(t, `${tall ? "dọc" : "ngang"} ${from.k}→${to.k} hướng ${h}`).toBeLessThan(5.5);
      }
    }
  });
  it("giữ phím đi thẳng không ra khỏi đảo; thả phím thì xe dừng", () => {
    const plan = townPlan(false), c: Car = { x: 0, z: plan.rz, h: 0, v: 0, turn: 0 };
    for (let i = 0; i < 300; i++) { drive(c, { x: c.x + 6, z: c.z }, 1 / 60, plan, "push"); expect(Math.hypot(c.x / plan.rx, c.z / plan.rz)).toBeLessThan(1.201); }
    for (let i = 0; i < 120; i++) drive(c, null, 1 / 60, plan, "goto");
    expect(c.v).toBe(0);
  });
});
