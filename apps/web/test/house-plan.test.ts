import { describe, expect, it } from "vitest";
import { clear, COMMANDS, doCommand, findPath, NEW_HOME, type Env, type Home } from "@lucy/game-engine";
import { AT, FLOOR, ground, LAP, MARKS, SEATS, seatOf, STEP_H } from "@/components/three/house-plan";

const env: Env = { needs: { energy: 80, food: 80, hygiene: 80, fun: 80 }, hour: 12, weather: "SUNNY" };
const HOMES: Home[] = [NEW_HOME, { ...NEW_HOME, refrigerator: true, door: true, tv: true, radio: true }, { ...NEW_HOME, table: [{ w: "bread", cooked: true }], meal: "breakfast" }, { ...NEW_HOME, hand: { w: "fish", cooked: false } }, { ...NEW_HOME, hand: { w: "apple", cooked: false }, refrigerator: true }];

describe("mặt bằng nhà Lucy", () => {
  it("việc nào cũng có chỗ đứng hoặc ghế để làm", () => {
    for (const h of HOMES) for (const c of COMMANDS) {
      const d = doCommand(h, c, env); if (!d.ok) continue;
      const seat = seatOf(d.home); if (d.home.posture !== "STAND") expect(seat, `${c.say} → ${d.home.seat}:${d.home.posture}`).toBeTruthy();
      if (d.go && !seat && d.go !== "around") expect(MARKS[d.go], `${c.say} → ${d.go}`).toBeTruthy();
    }
  });
  it("mọi chỗ đứng và chỗ trèo lên ghế đều ở nền trống, đi tới được từ cửa vào", () => {
    const spots: [string, readonly [number, number]][] = [...Object.entries(MARKS).map(([k, m]) => [k, m.at] as [string, readonly [number, number]]), ...Object.entries(SEATS).map(([k, s]) => [`${k} (from)`, s.from] as [string, readonly [number, number]]), ...LAP.map((p, i) => [`lap ${i}`, p] as [string, readonly [number, number]])];
    for (const [k, p] of spots) {
      expect(clear(FLOOR, p, p), `${k} nằm trong đồ đạc`).toBe(true);
      const way = findPath(FLOOR, [0, 4.3], p), end = way[way.length - 1]!;
      expect(Math.hypot(end[0] - p[0], end[1] - p[1]), k).toBeLessThan(0.05);
      for (let i = 1; i < way.length; i++) expect(clear(FLOOR, way[i - 1]!, way[i]!), `${k}: đoạn ${i}`).toBe(true);
    }
  });
  it("đứng bếp thì lên bục, chỗ khác thì ở mặt sàn", () => {
    expect(ground(...MARKS.kitchen!.at)).toBe(STEP_H); expect(ground(...MARKS.sink!.at)).toBe(STEP_H);
    for (const k of ["refrigerator", "television", "mirror", "door", "mom", "carpet"]) expect(ground(...MARKS[k]!.at), k).toBe(0);
    expect(ground(1.4, -5.6)).toBe(STEP_H / 2);
  });
  it("Mom không đứng chắn lối tới chỗ nào", () => { for (const [k, m] of Object.entries(MARKS)) if (k !== "mom") expect(Math.hypot(m.at[0] - AT.mom[0], m.at[1] - AT.mom[1]), k).toBeGreaterThan(1.2); });
});
