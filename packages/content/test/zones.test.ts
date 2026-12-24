import { describe, expect, it } from "vitest";
import { assignZones, type WordRow } from "../src";

const row = (word: string, difficulty = 1): WordRow => ({ word, pos: "noun", meaning_vi: word, zone: "TOEIC", difficulty, visual_hint: "", family: { noun: null, verb: null, adj: null, adv: null }, reply_group: null, line: 1 });
const food = Array.from({ length: 16 }, (_, i) => `food${"abcdefghijklmnop"[i]}`), fly = Array.from({ length: 14 }, (_, i) => `fly${"abcdefghijklmn"[i]}`);
const corpus = [
  ...food.flatMap((w) => Array.from({ length: 12 }, () => `the waiter brings ${w}s today`)), ...fly.flatMap((w) => Array.from({ length: 12 }, () => `the airplane has ${w} today`)),
  ...Array.from({ length: 600 }, () => "it is only some other sentence about table"), "waiter once",
];
describe("xếp từ vào vùng", () => {
  const got = assignZones([...food, ...fly, "other", "never"].map((w, i) => row(w, (i % 3) + 1)), { RESTAURANT: ["waiter", "table"], AIRPORT: ["airplane", "table"] }, corpus, { perZone: 30 });
  it("theo từ hay đi cùng; mỗi vùng tròn 15 từ, không đủ thì bỏ", () => {
    expect(got.get("RESTAURANT")).toHaveLength(15); expect(got.get("AIRPORT")).toHaveLength(0);
    expect(got.get("RESTAURANT")!.every((r) => r.zone === "RESTAURANT" && food.includes(r.word))).toBe(true);
  });
  it("cả nhóm 15 từ chung một độ khó", () => { expect(new Set(got.get("RESTAURANT")!.map((r) => r.difficulty)).size).toBe(1); });
});
