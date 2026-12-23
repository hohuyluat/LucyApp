import { describe, expect, it } from "vitest";
import { addDays, applyReview, daysBetween, enrollNewWord, isDue, isMastered, localDate, SRS_LADDER, wordCorrectInStage } from "../src";

describe("srs", () => {
  const d0 = "2026-12-04";
  it("new word enrolled at level 0, review next calendar day", () => {
    const p = enrollNewWord(d0);
    expect(p).toMatchObject({ level: 0, interval_days: 1, next_review_date: "2026-12-05", ease_factor: 2.5 });
  });
  it("correct streak climbs the ladder and caps at the last rung", () => {
    let p = enrollNewWord(d0);
    const seen: number[] = [];
    let day = d0;
    for (let i = 0; i < 7; i++) {
      p = applyReview(p, true, day);
      seen.push(p.interval_days);
      day = p.next_review_date;
    }
    expect(seen).toEqual([3, 7, 14, 30, 30, 30, 30]);
    expect(p.level).toBe(4);
    expect(p.ease_factor).toBe(2.5);
  });
  it("wrong answer resets to level 0 and counts", () => {
    let p = enrollNewWord(d0);
    p = applyReview(applyReview(p, true, d0), true, d0);
    p = applyReview(p, false, "2026-12-10");
    expect(p).toMatchObject({ level: 0, interval_days: 1, wrong_count: 1, next_review_date: "2026-12-11" });
  });
  it("mastered when level >= 3", () => {
    expect(isMastered({ level: 2 })).toBe(false);
    expect(isMastered({ level: 3 })).toBe(true);
  });
  it("ladder is 1/3/7/14/30", () => expect([...SRS_LADDER]).toEqual([1, 3, 7, 14, 30]));
  it("same-stage multiple answers: wrong if any wrong", () => {
    expect(wordCorrectInStage([true, true])).toBe(true);
    expect(wordCorrectInStage([true, false])).toBe(false);
    expect(wordCorrectInStage([])).toBe(false);
  });
  it("isDue", () => {
    expect(isDue({ next_review_date: "2026-12-05" }, "2026-12-05")).toBe(true);
    expect(isDue({ next_review_date: "2026-12-06" }, "2026-12-05")).toBe(false);
  });
});

describe("dates", () => {
  it("localDate respects timezone across midnight", () => {
    const t = new Date("2026-12-04T20:00:00Z"); // 03:00 ngày 05 ở UTC+7, 12:00 ngày 04 ở UTC-8
    expect(localDate(t, "Asia/Ho_Chi_Minh")).toBe("2026-12-05");
    expect(localDate(t, "America/Los_Angeles")).toBe("2026-12-04");
  });
  it("daysBetween / addDays across month and year", () => {
    expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-05", "2026-12-04")).toBe(-1);
  });
});
