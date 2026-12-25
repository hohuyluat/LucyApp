import { describe, expect, it } from "vitest";
import { answerAsk, askKey, ASKS, GAME_DAY_MS, NPCS, parseAsk, suggestAsks, typingAsk } from "../src";

const hour = (h: number, day = 400) => day * GAME_DAY_MS + (h / 24) * GAME_DAY_MS;
const ask = (s: string) => { const r = parseAsk(s, "Mia"); return r.kind === "OK" ? { say: r.hit.say, mend: r.mend } : r.kind; };

describe("hỏi chuyện cư dân", () => {
  it("câu hỏi không trùng; ghép bằng thẻ từ đầu tới cuối đều ra đúng câu", () => {
    expect(new Set(ASKS.map((a) => a.say)).size).toBe(ASKS.length);
    for (const a of ASKS) {
      let text = "";
      for (const w of a.say.replace(/[.?!]$/, "").split(" ")) { const h = typingAsk(text); expect(h.words, `${a.say} @ ${text}`).toContain(w); text = `${text}${w} `; }
      expect(typingAsk(text).done).toBe(a); expect(parseAsk(text)).toEqual({ kind: "OK", hit: a, mend: false });
    }
    expect(typingAsk("wh").words).toEqual(expect.arrayContaining(["What", "Where", "When", "Why"]));
  });
  it("ai cũng trả lời được mọi câu, ở mọi giờ, có cả tiếng Anh lẫn nghĩa", () => {
    for (const n of [...NPCS.map((x) => x.id), "???"]) for (const a of ASKS) for (let h = 0; h < 24; h += 3) {
      const l = answerAsk(n, a, hour(h));
      expect(l.en, `${n} ${a.say}`).toMatch(/^[A-Z].*[.!?]$/); expect(l.en + l.vi).not.toMatch(/undefined|NaN|\{|  /); expect(l.vi).toMatch(/[.!?]$/); expect(l.en).not.toMatch(/[à-ỹđ]/i);
    }
  });
  it("mỗi người một câu trả lời; mẹ xưng mẹ", () => {
    const job = ASKS.find((a) => a.id === "JOB")!, pet = ASKS.find((a) => a.x === "a pet")!;
    expect(new Set(NPCS.map((n) => answerAsk(n.id, job, 0).en)).size).toBe(NPCS.length);
    expect(answerAsk("MIA", pet, 0).en).toBe("Yes, I have a pet."); expect(answerAsk("ZOE", pet, 0).en).toBe("No, I don't have a pet.");
    for (const a of ASKS) expect(answerAsk("MOM", a, 0).vi).not.toMatch(/\bbạn\b/i);
    expect(answerAsk("MIA", ASKS.find((a) => a.x === "season")!, 0).vi).toBe("Mình thích nhất mùa xuân.");
    expect(answerAsk("MIA", ASKS.find((a) => a.id === "START")!, 0).en).toBe("I start work at nine o'clock in the morning.");
  });
  it("hiểu cách viết khác, sửa lỗi nhỏ, không đoán bừa", () => {
    expect(ask("hi Mia, what's your job")).toEqual({ say: "What do you do?", mend: false });
    expect(ask("What is your favourite colour?")).toEqual({ say: "What is your favorite color?", mend: false });
    expect(ask("do you like cofee")).toEqual({ say: "Do you like coffee?", mend: true });
    expect(ask("You like coffee?")).toEqual({ say: "Do you like coffee?", mend: true });
    expect(ask("do you have pet")).toEqual({ say: "Do you have a pet?", mend: true });
    expect(ask("  ?")).toBe("EMPTY"); expect(ask("hello Mia")).toBe("EMPTY");
    const r = parseAsk("do you like pizza"); expect(r.kind).toBe("HUH"); expect(r.kind === "HUH" && r.near[0]!.id).toBe("LIKE");
    expect(parseAsk("zzzz qqqq")).toEqual({ kind: "HUH", near: [] });
  });
  it("gợi ý: câu đã hỏi không lặp lại, hỏi hết thì hết gợi ý", () => {
    const a = suggestAsks(new Set()); expect(a).toHaveLength(4); expect(suggestAsks(new Set(a.map(askKey))).map(askKey)).not.toContain(askKey(a[0]!));
    expect(suggestAsks(new Set(ASKS.map(askKey)))).toEqual([]);
  });
});
