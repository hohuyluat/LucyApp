import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { difficultyBand, lessonWeight, pickLesson, unlockedZoneIds, type LessonCandidate, type PickContext } from "../src";

const zones = DEFAULT_CONFIG.zones;
const mk = (n: number, o: Partial<LessonCandidate> = {}): LessonCandidate[] =>
  Array.from({ length: n }, (_, i) => ({ lesson_id: `L${i}`, zone: "OFFICE", difficulty: 1, is_published: true, last_played_date: null, ...o }));
const ctx = (o: Partial<PickContext> = {}): PickContext => ({ level: 1, today: "2026-12-04", zones, maxLevel: 30, recentIds: [], seed: 1, ...o });

describe("zones & difficulty", () => {
  it("unlocks zones by level, all at max", () => {
    expect(unlockedZoneIds(zones, 1, 30)).toEqual(["OFFICE", "LOGISTICS", "TOEIC"]);
    expect(unlockedZoneIds(zones, 3, 30)).toContain("AIRPORT");
    expect(unlockedZoneIds(zones, 30, 30)).toHaveLength(zones.length);
  });
  it("difficulty band follows level and TOEIC target", () => {
    expect(difficultyBand(1)).toEqual([1, 2]);
    expect(difficultyBand(30)).toEqual([4, 5]);
    expect(difficultyBand(7, 900)).toEqual([2, 4]);
    expect(difficultyBand(7, 450)).toEqual([1, 2]);
  });
});

describe("pickLesson", () => {
  it("is deterministic per seed", () => {
    const l = mk(20);
    expect(pickLesson(l, ctx({ seed: 42 }))).toBe(pickLesson(l, ctx({ seed: 42 })));
  });
  it("returns null only when nothing is published", () => {
    expect(pickLesson([], ctx())).toBeNull();
    expect(pickLesson(mk(3, { is_published: false }), ctx())).toBeNull();
  });
  it("never picks unpublished lessons", () => {
    const l = [...mk(5, { is_published: false }), { ...mk(1)[0]!, lesson_id: "PUB" }];
    for (let s = 0; s < 200; s++) expect(pickLesson(l, ctx({ seed: s }))).toBe("PUB");
  });
  it("never picks locked zones, but falls back instead of running out", () => {
    const l: LessonCandidate[] = [
      { lesson_id: "A", zone: "OFFICE", difficulty: 1, is_published: true, last_played_date: null },
      { lesson_id: "B", zone: "INTERVIEW", difficulty: 1, is_published: true, last_played_date: null },
    ];
    for (let s = 0; s < 100; s++) expect(pickLesson(l, ctx({ seed: s }))).toBe("A");
    // chỉ có bài ở zone khóa -> vẫn trả bài (không bao giờ hết bài)
    expect(pickLesson([l[1]!], ctx())).toBe("B");
  });
  it("respects zone filter", () => {
    const l: LessonCandidate[] = [
      { lesson_id: "A", zone: "OFFICE", difficulty: 1, is_published: true, last_played_date: null },
      { lesson_id: "B", zone: "LOGISTICS", difficulty: 1, is_published: true, last_played_date: null },
    ];
    for (let s = 0; s < 50; s++) expect(pickLesson(l, ctx({ seed: s, zoneFilter: "LOGISTICS" }))).toBe("B");
  });
  it("excludes the 5 most recent, shrinking for small pools", () => {
    const l = mk(10);
    const recent = ["L0", "L1", "L2", "L3", "L4"];
    for (let s = 0; s < 200; s++) expect(recent).not.toContain(pickLesson(l, ctx({ seed: s, recentIds: recent })));
    const small = mk(3);
    for (let s = 0; s < 50; s++) expect(pickLesson(small, ctx({ seed: s, recentIds: ["L0", "L1", "L2"] }))).not.toBeNull();
    expect(pickLesson(mk(1), ctx({ recentIds: ["L0"] }))).toBe("L0");
  });
  it("unplayed lessons weigh 3x and staleness raises weight", () => {
    const fresh = lessonWeight(mk(1)[0]!, "2026-12-04");
    const played = lessonWeight(mk(1, { last_played_date: "2026-12-04" })[0]!, "2026-12-04");
    const stale = lessonWeight(mk(1, { last_played_date: "2026-10-01" })[0]!, "2026-12-04");
    expect(fresh).toBeCloseTo(3 * 4, 5);
    expect(played).toBe(1);
    expect(stale).toBeCloseTo(4, 5);
  });
  it("statistical: with 1000 draws no lesson exceeds 2x expectation", () => {
    const l = mk(10);
    const counts = new Map<string, number>();
    for (let s = 0; s < 1000; s++) {
      const id = pickLesson(l, ctx({ seed: s * 7919 + 13 }))!;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    expect(Math.max(...counts.values())).toBeLessThan(200);
    expect(counts.size).toBe(10);
  });
});
