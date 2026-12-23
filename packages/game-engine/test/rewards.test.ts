import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { applyDailyCap, chestReward, levelUpRewards, pickChestTier, scoreStage, starsFor } from "../src";

const eco = DEFAULT_CONFIG.economy;

describe("scoreStage", () => {
  it("all wrong still gets the stage bonus", () => {
    expect(scoreStage([false, false, false, false, false], eco)).toEqual({ correct: 0, total: 5, xp: 20, coinsRaw: 15, perfect: false });
  });
  it("combo bonus grows from the 3rd consecutive correct, capped", () => {
    // 10 + 10 + (10+2) + (10+4) + (10+6) = 62 (+20 stage +10 hoàn hảo)
    expect(scoreStage([true, true, true, true, true], eco).xp).toBe(62 + 20 + 10);
    const long = scoreStage(Array(12).fill(true), eco);
    // cap bonus = 10
    expect(long.xp).toBe(10 * 12 + (2 + 4 + 6 + 8 + 10 + 10 + 10 + 10 + 10 + 10) + 20 + 10);
  });
  it("a wrong answer resets the combo", () => {
    expect(scoreStage([true, true, false, true, true], eco).xp).toBe(40 + 20); // sai 1 câu → không có thưởng hoàn hảo
  });
  it("perfect stage adds the bonus to both XP and coins; empty stage is never perfect", () => {
    const p = scoreStage([true, true, true, true, true, true], eco);
    expect(p).toMatchObject({ perfect: true, coinsRaw: eco.stage_coins + eco.perfect_stage_coins });
    expect(scoreStage([true, true, true, true, true, false], eco)).toMatchObject({ perfect: false, coinsRaw: eco.stage_coins });
    expect(scoreStage([], eco)).toMatchObject({ perfect: false, xp: eco.stage_xp });
  });
});

describe("chest / stars / cap", () => {
  it("chest bonus at >= 90%", () => {
    expect(chestReward(0.9, eco)).toEqual({ xp: 30, coinsRaw: 40 });
    expect(chestReward(0.89, eco)).toEqual({ xp: 30, coinsRaw: 30 });
  });
  it("chest multiplier scales XP and coins, rounded", () => {
    expect(chestReward(0.95, eco, 1.5)).toEqual({ xp: 45, coinsRaw: 60 });
    expect(chestReward(0.5, eco, 2.5)).toEqual({ xp: 75, coinsRaw: 75 });
  });
  it("pickChestTier follows the weights, uses the better table for good accuracy, and survives bad input", () => {
    const tiers = eco.chest_tiers;
    expect(pickChestTier(tiers, false, 0).id).toBe("BRONZE");
    expect(pickChestTier(tiers, false, 0.69).id).toBe("BRONZE");
    expect(pickChestTier(tiers, false, 0.71).id).toBe("GOLD");
    expect(pickChestTier(tiers, false, 0.999).id).toBe("LEGEND");
    expect(pickChestTier(tiers, true, 0.36).id).toBe("GOLD"); // 35 đầu là Đồng
    expect(pickChestTier(tiers, true, 0.85).id).toBe("LEGEND");
    expect(pickChestTier(tiers, true, 5).id).toBe("LEGEND");
    expect(pickChestTier(tiers, true, -1).id).toBe("BRONZE");
    expect(pickChestTier([{ id: "x", weight: 0, weight_perfect: 0 }], false, 0.5).id).toBe("x");
    // phân bố thực tế gần với trọng số
    let legend = 0;
    for (let i = 0; i < 10000; i++) if (pickChestTier(tiers, false, i / 10000).id === "LEGEND") legend++;
    expect(legend / 10000).toBeCloseTo(0.04, 1);
  });
  it("stars thresholds", () => {
    expect([1, 0.9, 0.7, 0.69, 0].map((a) => starsFor(a, eco))).toEqual([3, 3, 2, 1, 1]);
  });
  it("daily cap truncates but never negative", () => {
    expect(applyDailyCap(15, 0, 200)).toEqual({ granted: 15, capped: 0 });
    expect(applyDailyCap(15, 190, 200)).toEqual({ granted: 10, capped: 5 });
    expect(applyDailyCap(15, 200, 200)).toEqual({ granted: 0, capped: 15 });
    expect(applyDailyCap(15, 500, 200)).toEqual({ granted: 0, capped: 15 });
  });
});

describe("levelUpRewards", () => {
  it("rewards every level passed, with items at milestones", () => {
    const r = levelUpRewards(3, 6, DEFAULT_CONFIG.level_rewards);
    expect(r.map((x) => x.level)).toEqual([4, 5, 6]);
    expect(r.map((x) => x.coins)).toEqual([40, 50, 60]);
    expect(r[1]!.items).toEqual(["FRAME_BRONZE"]);
  });
  it("no rewards when level unchanged (e.g. already MAX)", () => {
    expect(levelUpRewards(30, 30, DEFAULT_CONFIG.level_rewards)).toEqual([]);
  });
  it("coins_override wins", () => {
    const r = levelUpRewards(1, 2, { ...DEFAULT_CONFIG.level_rewards, coins_override: { "2": 99 } });
    expect(r[0]!.coins).toBe(99);
  });
});
