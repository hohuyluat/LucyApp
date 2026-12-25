import { describe, expect, it } from "vitest";
import * as C from "../src";

describe("sổ tay hội thoại Wikivoyage", () => {
  it("đọc được câu và bản dịch, bỏ phần khác", () => {
    const p = C.parsePhrasebook("== Basics ==\n; Hello. : Xin chào. (''sin chow'')\n; Thank you. : Cảm ơn. (''kahm uhhn'')\nrandom line");
    expect(p.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(p)).toMatch(/Xin chào|Cảm ơn/);
  });
});

describe("thị trấn", () => {
  const sent = (id: string, en: string, vi: string) => ({ id, en, vi, source: { type: "TATOEBA", id, license: "CC BY 2.0 FR", attribution: "Tatoeba" } }) as never;
  const e = (pos: string, g: string) => [{ pos, glosses: [g], ipa: "x" }];
  const inp = {
    plan: { places: { HOME: ["chair", "ghost"], TOWN: ["bus"], CAFE: ["cup"] }, foods: ["bread"], actions: ["open"], hints: { cup: { vi: "tách" }, ghost: {} }, scenes: [
      { id: "s1", place: "CAFE", npc: "Mia", turns: [["npc", "Hello."], ["you", "This chair is new."]] }, { id: "s2", place: "CAFE", npc: "Mia", turns: [["npc", "No such line here."]] }] },
    topics: { OFFICE: ["desk"] },
    entries: new Map([["chair", e("noun", "Ghế.")], ["bus", e("noun", "Xe buýt.")], ["cup", e("noun", "Tách.")], ["bread", e("noun", "Bánh mì.")], ["open", e("verb", "Mở.")], ["desk", e("noun", "Bàn làm việc.")]]),
    sentences: [sent("1", "This chair is new.", "Cái ghế này mới."), sent("2", "The bus is late today.", "Hôm nay xe buýt trễ."), sent("3", "The cup is on the desk.", "Cái tách ở trên bàn làm việc."), sent("4", "Please open the window.", "Làm ơn mở cửa sổ."), sent("5", "I eat bread every day.", "Tôi ăn bánh mì mỗi ngày.")],
    phrasebook: [{ en: "Hello.", vi: "Xin chào.", src: "WV" }], emoji: { bus: "🚌" },
  } as unknown as C.WorldInput;
  const w = C.buildWorld(inp);
  it("từ có nghĩa và ví dụ từ nguồn mở; từ thiếu nguồn được báo, không bịa", () => {
    expect(Object.fromEntries(w.words.map((x) => [x.word, x.meaning_vi]))).toEqual({ chair: "ghế", bus: "xe buýt", cup: "tách", bread: "bánh mì", open: "mở", desk: "bàn làm việc" });
    expect(w.words.find((x) => x.word === "bus")).toMatchObject({ zone: "TOWN", image: { kind: "EMOJI", emoji: "🚌" } });
    expect(w.words.every((x) => x.examples.length > 0)).toBe(true);
    expect(w.missing.map((m) => m.what)).toEqual(expect.arrayContaining(["ghost", "s2: No such line here."]));
    expect(w.places.HOME).toEqual(["chair"]);
  });
  it("hội thoại chỉ giữ khi mọi câu có trong nguồn", () => {
    expect(w.scenes.map((s) => s.id)).toEqual(["s1"]);
    expect(w.scenes[0]!.turns.map((t) => t.vi)).toEqual(["Xin chào.", "Cái ghế này mới."]);
  });
});
