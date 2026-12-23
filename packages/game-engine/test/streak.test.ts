import { describe, expect, it } from "vitest";
import { effectiveStreak, onLessonCompleted, type StreakState } from "../src";

const st = (o: Partial<StreakState> = {}): StreakState => ({ current: 0, longest: 0, last_completed_date: null, freeze_shields: 0, ...o });
const M = [7, 30, 100];

describe("effectiveStreak", () => {
  it("no history -> 0", () => expect(effectiveStreak(st(), "2026-12-04")).toBe(0));
  it("today and yesterday keep the streak", () => {
    expect(effectiveStreak(st({ current: 5, last_completed_date: "2026-12-04" }), "2026-12-04")).toBe(5);
    expect(effectiveStreak(st({ current: 5, last_completed_date: "2026-12-03" }), "2026-12-04")).toBe(5);
  });
  it.each([
    [2, 0, 0], [2, 1, 5], [3, 1, 0], [3, 2, 5], [4, 2, 0],
  ])("gap %i days with %i shields -> %i", (gap, shields, expected) => {
    const last = "2026-12-01";
    const today = `2026-12-0${1 + gap}`;
    expect(effectiveStreak(st({ current: 5, last_completed_date: last, freeze_shields: shields }), today)).toBe(expected);
  });
});

describe("onLessonCompleted", () => {
  it("first lesson starts streak at 1", () => {
    const r = onLessonCompleted(st(), "2026-12-04", M);
    expect(r.state).toMatchObject({ current: 1, longest: 1, last_completed_date: "2026-12-04" });
  });
  it("consecutive day increments", () => {
    const r = onLessonCompleted(st({ current: 3, longest: 3, last_completed_date: "2026-12-03" }), "2026-12-04", M);
    expect(r.state.current).toBe(4);
    expect(r.shieldsUsed).toBe(0);
  });
  it("same day does not double count nor re-trigger milestones", () => {
    const r = onLessonCompleted(st({ current: 7, longest: 7, last_completed_date: "2026-12-04" }), "2026-12-04", M);
    expect(r.state.current).toBe(7);
    expect(r.milestonesReached).toEqual([]);
  });
  it.each([
    [1, 1, 1, 6], [2, 2, 2, 6], [3, 3, 3, 6], [1, 0, 0, 1], [2, 1, 0, 1], [3, 2, 0, 1],
  ])("missed %i day(s), %i shields -> used %i, streak %i", (missed, shields, used, expected) => {
    const last = "2026-12-01";
    const today = `2026-12-0${2 + missed}`;
    const r = onLessonCompleted(st({ current: 5, longest: 5, last_completed_date: last, freeze_shields: shields }), today, M);
    expect(r.shieldsUsed).toBe(used);
    expect(r.state.current).toBe(expected);
    expect(r.state.freeze_shields).toBe(shields - used);
    expect(r.brokeStreak).toBe(used === 0);
  });
  it("milestones reported when crossed", () => {
    const r = onLessonCompleted(st({ current: 6, longest: 6, last_completed_date: "2026-12-03" }), "2026-12-04", M);
    expect(r.milestonesReached).toEqual([7]);
  });
  it("longest is preserved after a break", () => {
    const r = onLessonCompleted(st({ current: 9, longest: 12, last_completed_date: "2026-12-01" }), "2026-12-10", M);
    expect(r.state).toMatchObject({ current: 1, longest: 12 });
  });
  it("timezone midnight boundary: dates are plain local strings", () => {
    const r = onLessonCompleted(st({ current: 1, longest: 1, last_completed_date: "2026-12-04" }), "2026-12-05", M);
    expect(r.state.current).toBe(2);
  });
});
