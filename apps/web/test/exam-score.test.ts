import { describe, expect, it } from "vitest";
import { checkWriting, CRITERIA, enoughTalk, scale200, scoreOf, speakSteps, wordsOf } from "@/lib/exam-score";
import { linesOf, pickVoices } from "@/lib/exam-audio";
import { EXAM_TASKS } from "@/server/exam-bank";
import type { TaskView } from "@/lib/exam-types";

const facts = [{ label: "City", value: "San Mateo" }, { label: "Date", value: "next Friday" }, { label: "Party size", value: "2" }];
describe("chấm Nói/Viết theo thang điểm", () => {
  it("câu theo ảnh: đủ hai từ (chấp nhận biến thể), đúng một câu hoàn chỉnh", () => {
    const task = { kind: "PHOTO_SENTENCE" as const, words: ["glass", "sitting"] };
    expect(checkWriting(task, "A man is sitting at a table with two glasses.")).toEqual({ words: true, one_sentence: true });
    expect(checkWriting(task, "He sits near a glass of water")).toEqual({ words: true, one_sentence: false });
    expect(checkWriting(task, "A man is there. He has a glass.")).toEqual({ words: false, one_sentence: false });
    expect(checkWriting(task, "  ")).toEqual({ words: false, one_sentence: false });
  });
  it("email: chào và kết thư, nhắc đủ thông tin, đủ độ dài", () => {
    const body = "I would like to book a table at your restaurant in San Mateo. There will be 2 of us, and we would like to come next Friday at noon if that is possible. Could you also tell me whether there is parking near the restaurant and whether you have any vegetarian dishes on the menu?";
    expect(checkWriting({ kind: "EMAIL", facts }, `Dear Sir or Madam,\n\n${body}\n\nBest regards,\nLan`)).toEqual({ greet: true, facts: true, len_email: true });
    expect(checkWriting({ kind: "EMAIL", facts }, "I want a table in Oakland.")).toEqual({ greet: false, facts: false, len_email: false });
  });
  it("bài luận: độ dài, số đoạn, từ nối", () => {
    const p = "I believe that zoos should be closed because wild animals need space and freedom to live well every day of their lives in nature. ".repeat(3);
    expect(checkWriting({ kind: "ESSAY" }, `First, ${p}\n\nHowever, ${p}\n\nIn conclusion, ${p}`)).toEqual({ len_essay: true, paragraphs: true, links: true });
    expect(checkWriting({ kind: "ESSAY" }, "Zoos are bad.")).toEqual({ len_essay: false, paragraphs: false, links: false });
  });
  it("quy ra thang 0–200, bội của 10", () => {
    const full = (Object.keys(CRITERIA) as (keyof typeof CRITERIA)[]).map((kind) => ({ kind, passed: Object.fromEntries(CRITERIA[kind].map((c) => [c.id, true])) }));
    expect(scale200(full)).toBe(200);
    expect(scale200(full.map((x) => ({ ...x, passed: {} })))).toBe(0);
    expect(scale200([])).toBe(0);
    expect(scoreOf({ kind: "EMAIL", passed: { greet: true, grammar: true, lạ: true } })).toBe(2);
    expect(scale200([{ kind: "ANSWER", passed: { talk: true } }])).toBe(70);
  });
  it("các bước nói theo thời gian đề thật; bài theo bảng tách từng câu hỏi", () => {
    const tasks = [...new Map(EXAM_TASKS.map((t) => [t.kind, t])).values()] as TaskView[], steps = speakSteps(tasks), info = steps.filter((x) => x.task.kind === "INFO");
    expect(info).toHaveLength(tasks.find((t) => t.kind === "INFO")!.asks!.length);
    expect(info[0]!.prep).toBe(45); expect(info.at(-1)!.talk).toBe(30);
    expect(steps.some((x) => x.task.kind === "ESSAY")).toBe(false);
    expect(enoughTalk("ANSWER", 4, 15)).toBe(true); expect(enoughTalk("OPINION", 10, 60)).toBe(false);
    expect(wordsOf("It's a well-known 5 pm deal.")).toHaveLength(6);
  });
});
describe("đọc đề nghe", () => {
  const v = (name: string, lang = "en-US") => ({ name, lang }) as SpeechSynthesisVoice;
  it("chọn hai giọng khác nhau khi máy có; một giọng thì dùng chung", () => {
    const two = pickVoices([v("Microsoft David"), v("Microsoft Zira"), v("Google UK English Male", "en-GB")]);
    expect([two.W!.name, two.M!.name]).toEqual(["Microsoft Zira", "Microsoft David"]);
    const google = pickVoices([v("Google US English"), v("Google UK English Female", "en-GB"), v("Google UK English Male", "en-GB")]);
    expect([google.W!.name, google.M!.name]).toEqual(["Google US English", "Google UK English Male"]);
    const one = pickVoices([v("eSpeak")]); expect(one.W).toBe(one.M);
    expect(pickVoices([])).toEqual({ W: null, M: null });
  });
  it("Part 1–2 đọc cả lựa chọn, Part 3–4 chỉ đọc lời thoại", () => {
    const q = [{ qid: "x", q: null, options: ["one", "two", "three"] }], script = [{ s: "W" as const, t: "Where?" }];
    expect(linesOf({ id: "P2-1", part: 2, script, questions: q })).toEqual([{ s: "W", t: "Where?" }, { s: "M", t: "A. one" }, { s: "M", t: "B. two" }, { s: "M", t: "C. three" }]);
    expect(linesOf({ id: "P1-1", part: 1, questions: q })).toHaveLength(3);
    expect(linesOf({ id: "P3-1", part: 3, script, questions: q })).toEqual(script);
  });
});
