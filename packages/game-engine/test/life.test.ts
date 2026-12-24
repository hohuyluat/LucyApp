import { describe, expect, it } from "vitest";
import { actById, applyEffect, buildQuiz, buildTalk, clockText, EMPTY_ROOM, FULL_NEEDS, gameClock, GAME_DAY_MS, gradeChoices, LIFE_ACTS, lowestNeed, moodOf, NEED_FLOOR, needsAfter, npcById, NPCS, npcSlot, pickScene, roomDone, roomTasks, scenesFor, similar, talkAnswers, weatherAt, WEATHER_MS, WEATHERS, type QuizItem, type TalkScene } from "../src";

const T0 = 1_000 * GAME_DAY_MS, at = (h: number) => T0 + (h / 24) * GAME_DAY_MS;

describe("đồng hồ và thời tiết", () => {
  it("một ngày game dài 24 phút, đủ các buổi", () => {
    expect(gameClock(at(12)).hour).toBeCloseTo(12);
    expect([2, 7, 12, 18, 22].map((h) => gameClock(at(h)).part)).toEqual(["NIGHT", "MORNING", "DAY", "EVENING", "NIGHT"]);
    expect(gameClock(at(25)).day).toBe(1_001);
    expect([clockText(7.52), clockText(0), clockText(23.99)]).toEqual(["07:30", "00:00", "23:50"]);
  });
  it("thời tiết xác định theo giờ, giữ nguyên trong một chặng và gặp đủ các kiểu", () => {
    const base = Math.ceil(T0 / WEATHER_MS) * WEATHER_MS, seen = Array.from({ length: 400 }, (_, i) => weatherAt(base + i * WEATHER_MS));
    expect(weatherAt(base + 1)).toBe(weatherAt(base + WEATHER_MS - 1));
    expect(new Set(seen)).toEqual(new Set(WEATHERS));
    expect(seen.filter((w) => w === "SUNNY").length).toBeGreaterThan(seen.filter((w) => w === "RAINY").length);
  });
});

describe("nhu cầu và việc hằng ngày", () => {
  it("giảm theo thời gian, có sàn, không giảm khi đồng hồ lùi", () => {
    expect(needsAfter(FULL_NEEDS, 3_600_000, 10).energy).toBe(70);
    expect(needsAfter(FULL_NEEDS, 1e12, 10)).toEqual({ energy: NEED_FLOOR, food: NEED_FLOOR, hygiene: NEED_FLOOR, fun: NEED_FLOOR });
    expect(needsAfter({ ...FULL_NEEDS, food: 5 }, 1e12, 10).food).toBe(5);
    expect(needsAfter(FULL_NEEDS, -5, 10)).toEqual(FULL_NEEDS);
  });
  it("hành động bù nhu cầu, kẹp 0–100; tâm trạng theo nhu cầu", () => {
    const n = applyEffect({ energy: 90, food: 3, hygiene: 50, fun: 50 }, { energy: 70, food: -10 });
    expect(n).toMatchObject({ energy: 100, food: 0 });
    expect(lowestNeed(n)).toBe("food");
    expect([moodOf(n), moodOf(FULL_NEEDS), moodOf({ energy: 50, food: 50, hygiene: 50, fun: 50 })]).toEqual(["TIRED", "HAPPY", "OK"]);
  });
  it("mỗi việc có mã riêng, có từ vựng và có tác dụng", () => {
    expect(new Set(LIFE_ACTS.map((a) => a.id)).size).toBe(LIFE_ACTS.length);
    for (const a of LIFE_ACTS) { expect(a.words.length).toBeGreaterThan(0); expect(Object.keys(a.effect).length).toBeGreaterThan(0); }
    expect(actById("SLEEP")?.words[0]).toBe("sleep"); expect(actById("X")).toBeUndefined();
  });
});

describe("cư dân", () => {
  it("lịch liền mạch: hết chặng này là tới chặng sau, đi từ chỗ cũ", () => {
    for (const n of NPCS) {
      let s = npcSlot(n, T0);
      const places = new Set<string>();
      for (let i = 0; i < 9; i++) { const next = npcSlot(n, s.until + 1); expect(next.since).toBeCloseTo(s.until, 0); expect(next.from).toBe(s.place); places.add(next.place); s = next; }
      expect(places).toContain("PLAZA"); expect(places).toContain(n.work);
    }
    expect(npcById("MIA")?.work).toBe("HOTEL"); expect(npcById("?")).toBeUndefined();
  });
  it("giờ nào ngoài phố cũng có ít nhất 2 người", () => {
    for (let h = 0; h < 24; h += 0.5) expect(NPCS.filter((n) => npcSlot(n, at(h)).place === "PLAZA").length).toBeGreaterThanOrEqual(2);
  });
});

const scene = (id: string, place: string, lines: string[], when: string[] = []): TalkScene => ({ id, place, npc: "*", when, turns: lines.map((en, i) => ({ who: i % 2 ? "you" as const : "npc" as const, en, vi: `vi:${en}` })) });
const SCENES = [
  scene("a", "HOTEL", ["Hello!", "Do you have any rooms available?", "Of course.", "Thank you very much."]),
  scene("b", "HOTEL", ["Good morning!", "Please clean my room.", "Sure!", "Is breakfast included?"]),
  scene("c", "TOWN", ["It's raining.", "Where is my umbrella?"], ["RAINY"]),
  scene("d", "TOWN", ["Hi.", "Thank you!"]),
];
describe("nói chuyện", () => {
  it("mỗi lượt có một đáp án đúng, nhiễu không gần giống, cùng seed ra cùng đề", () => {
    for (let seed = 0; seed < 50; seed++) {
      const t = buildTalk(SCENES[0]!, SCENES, seed);
      expect(t).toEqual(buildTalk(SCENES[0]!, SCENES, seed));
      expect(t.filter((x) => x.who === "npc").every((x) => x.options.length === 0)).toBe(true);
      for (const y of t.filter((x) => x.who === "you")) { expect(new Set(y.options).size).toBe(3); expect(y.options.filter((o) => similar(o, y.en))).toEqual([y.en]); }
    }
    const t = buildTalk(SCENES[0]!, SCENES, 1), key = talkAnswers(t);
    expect(gradeChoices(key, key.map((k) => ({ qid: k.qid, value: k.answer })))).toMatchObject({ correct: 2, total: 2 });
    expect(gradeChoices(key, [{ qid: key[0]!.qid, value: "x" }, { qid: key[0]!.qid, value: key[0]!.answer }])).toMatchObject({ correct: 0, total: 2 });
  });
  it("chọn cảnh theo nơi, thời tiết và cảnh lâu chưa gặp", () => {
    let rainy = T0; while (weatherAt(rainy) !== "RAINY") rainy += WEATHER_MS;
    let sunny = T0; while (weatherAt(sunny) !== "SUNNY") sunny += WEATHER_MS;
    expect(scenesFor(SCENES, "TOWN", rainy).map((s) => s.id)).toEqual(["c", "d"]);
    expect(scenesFor(SCENES, "TOWN", sunny).map((s) => s.id)).toEqual(["d"]);
    expect(pickScene(SCENES, [])?.id).toBe("a"); expect(pickScene(SCENES, ["a", "b"])?.id).toBe("c"); expect(pickScene(SCENES, ["d", "c", "b", "a"])?.id).toBe("a"); expect(pickScene([], [])).toBeNull();
  });
});

describe("đề và nhiệm vụ của phòng", () => {
  const items: QuizItem[] = (["CLOZE", "PHOTO", "READING", "MEANING"] as const).flatMap((kind) => Array.from({ length: 4 }, (_, i) => ({ id: `${kind}${i}`, kind, prompt: "p", answer: `${kind}-${i}`, wrong: ["x", "y", "z", "x"], ...(kind === "PHOTO" ? { image: "/a.webp", word: "a" } : {}) })));
  it("trộn đủ dạng, bốn lựa chọn khác nhau, bỏ câu thiếu nhiễu", () => {
    const q = buildQuiz([...items, { id: "bad", kind: "CLOZE", prompt: "p", answer: "q", wrong: ["x", "x"] }], 7, 5);
    expect(q).toHaveLength(5);
    expect(new Set(q.slice(0, 4).map((x) => x.kind)).size).toBe(4);
    for (const x of q) { expect(new Set(x.options).size).toBe(4); expect(x.options).toContain(x.answer); expect(x.qid).not.toBe("bad"); }
    expect(q).toEqual(buildQuiz([...items, { id: "bad", kind: "CLOZE", prompt: "p", answer: "q", wrong: ["x", "x"] }], 7, 5));
    expect(buildQuiz(items.slice(0, 2), 1, 5)).toHaveLength(2);
    expect(buildQuiz([items[0]!, { ...items[0]!, id: "dup" }], 1, 5)).toHaveLength(1);
  });
  it("đủ bốn việc mới xong phòng", () => {
    const goals = { read: 1, hear: 2, quiz: 3, talk: 1 };
    expect(roomDone(EMPTY_ROOM, goals)).toBe(false);
    const p = { read: ["a"], heard: ["x", "y", "z"], quiz: 5, talks: 2, stamped: false };
    expect(roomTasks(p, goals).map((t) => t.done)).toEqual([1, 2, 1, 3]);
    expect(roomDone(p, goals)).toBe(true); expect(roomDone({ ...p, quiz: 2 }, goals)).toBe(false);
  });
});
