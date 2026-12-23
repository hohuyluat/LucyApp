import { describe, expect, it } from "vitest";
import { levelFromXp, levelTitle, threshold, xpProgress } from "../src";
import { DEFAULT_CONFIG } from "@lucy/schemas";

const curve = DEFAULT_CONFIG.levels;

describe("level curve", () => {
  it("thresholds match PRD §6.2", () => {
    expect([2, 5, 10, 15, 20, 25, 30].map((l) => threshold(l, curve))).toEqual([100, 1000, 4500, 10500, 19000, 30000, 43500]);
  });
  it.each([
    [0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [999, 4], [1000, 5], [4499, 9], [4500, 10],
    [43499, 29], [43500, 30], [43501, 30], [10_000_000, 30], [-5, 1],
  ])("xp %i -> level %i", (xp, level) => {
    expect(levelFromXp(xp, curve)).toBe(level);
  });
  it("jumps several levels at once", () => {
    expect(levelFromXp(1000, curve) - levelFromXp(50, curve)).toBe(4);
  });
  it("changing max_level never lowers a user", () => {
    const xp = 43500;
    const before = levelFromXp(xp, curve);
    const after = levelFromXp(xp, { ...curve, max_level: 40 });
    expect(after).toBeGreaterThanOrEqual(before);
  });
  it("is monotonic over a sweep", () => {
    let prev = 1;
    for (let xp = 0; xp < 50000; xp += 7) {
      const l = levelFromXp(xp, curve);
      expect(l).toBeGreaterThanOrEqual(prev);
      prev = l;
    }
  });
  it("xpProgress: mid-level and MAX", () => {
    expect(xpProgress(150, curve)).toMatchObject({ level: 2, isMax: false, xpInLevel: 50, xpForNext: 200, ratio: 0.25 });
    expect(xpProgress(50000, curve)).toMatchObject({ level: 30, isMax: true, ratio: 1, xpForNext: 0 });
  });
  it("titles by range", () => {
    expect(levelTitle(1, curve.titles)).toBe("Tân binh");
    expect(levelTitle(30, curve.titles)).toBe("Huyền thoại");
    expect(levelTitle(99, curve.titles)).toBe("");
  });
});
