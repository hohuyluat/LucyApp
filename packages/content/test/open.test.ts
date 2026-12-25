import { describe, expect, it } from "vitest";
import { buildOpenRows, CHECKED_WORD_SOURCE, checkedMeaning, meaningSegments, OPEN_REJECTS, parseCsv, parseWiktLine, pickMeaning, type WiktEntry } from "../src";

describe("nguồn mở", () => {
  it("đọc dòng kaikki: chỉ lấy mục tiếng Anh cần dùng", () => {
    const want = new Set(["client"]);
    const line = JSON.stringify({ word: "client", lang_code: "en", pos: "noun", senses: [{ glosses: ["Khách hàng."] }], sounds: [{ ipa: "ˈklaɪənt" }] });
    expect(parseWiktLine(line, want)).toEqual({ word: "client", entry: { pos: "noun", glosses: ["Khách hàng."], ipa: "ˈklaɪənt" } });
    expect(parseWiktLine(line.replace('"en"', '"fr"'), want)).toBeNull();
    expect(parseWiktLine(line, new Set(["x"]))).toBeNull();
    expect(parseWiktLine('hỏng "en"', want)).toBeNull();
    expect(parseWiktLine(JSON.stringify({ word: "client", lang_code: "en", pos: "noun", senses: [] }), want)).toBeNull();
  });
  it("tách cụm nghĩa, bỏ chú thích và mục không phải nghĩa", () => {
    expect(meaningSegments("Kỳ nghỉ hè, kỳ nghỉ lễ (ở Mỹ); chuyến du lịch.", "vacation")).toEqual(["kỳ nghỉ hè", "kỳ nghỉ lễ", "chuyến du lịch"]);
    expect(meaningSegments("+ in, at) đi nghỉ.", "vacation")).toContain("đi nghỉ");
    expect(meaningSegments("Số nhiều của client", "clients")).toEqual([]);
  });
  it("chọn nghĩa có bằng chứng trong câu dịch; không có thì lấy nghĩa đầu không bị gắn nhãn hiếm", () => {
    const g = ["Sự bỏ trống.", "Kỳ nghỉ."];
    expect(pickMeaning(g, "vacation", ["Tôi đang trong kỳ nghỉ."])).toEqual({ meaning: "kỳ nghỉ", score: 1 });
    expect(pickMeaning(g, "vacation", [])?.meaning).toBe("sự bỏ trống");
    expect(pickMeaning(["(từ cổ) Nghĩa cũ.", "Nghĩa mới."], "x", [])?.meaning).toBe("nghĩa mới");
    expect(pickMeaning(["Xem abc"], "x", [])).toBeNull();
  });
  it("dựng dòng từ: bỏ từ đã có, thiếu nghĩa, thiếu ví dụ; TSL khó hơn NGSL", async () => {
    const entry = (g: string): WiktEntry[] => [{ pos: "noun", glosses: [g], ipa: "x" }];
    const r = buildOpenRows({
      tsl: ["client", "invoice", "memo", "agenda"],
      ngsl: [...Array.from({ length: 150 }, (_, i) => `skip${"a".repeat((i % 3) + 1)}`), "office"],
      entries: new Map([["client", entry("Khách hàng.")], ["invoice", entry("Hóa đơn.")], ["agenda", entry("Chương trình.")], ["office", entry("Văn phòng.")]]),
      sentencesTsv: ["1\teng\tThe client is waiting here.", "2\teng\tMy office is very small.", "3\teng\tThe agenda is on the desk.", "11\tvie\tKhách hàng đang đợi.", "12\tvie\tVăn phòng tôi nhỏ.", "13\tvie\tChương trình ở trên bàn."].join("\n"),
      linksTsv: "1\t11\n2\t12\n3\t13",
      existing: new Set(["agenda"]),
    });
    expect(r.rows.map((x) => [x.word, x.meaning_vi, x.difficulty, x.zone])).toEqual([["client", "khách hàng", 3, "TOEIC"], ["office", "văn phòng", 1, "TOEIC"]]);
    expect(r.skipped).toEqual({ existing: 1, no_meaning: 1, no_example: 1 });
    expect((await r.dictionary.lookup("client", "noun"))?.phonetic).toBe("/x/");
    expect(await r.dictionary.lookup("zzz", "noun")).toBeNull();
    expect(buildOpenRows({ tsl: ["client"], ngsl: [], entries: new Map(), sentencesTsv: "", linksTsv: "", limit: 1 }).rows).toEqual([]);
  });
  it("nghĩa phải có hai nguồn của người viết; không đủ thì bỏ từ", () => {
    const tr = (vi: string, pos = "noun") => new Map([["order", [{ pos, vi }]]]);
    // Wiktionary Anh + Wiktionary Việt
    expect(checkedMeaning("order", "noun", ["Đơn hàng."], tr("đơn hàng"), [])?.meaning).toBe("đơn hàng");
    // Wiktionary Anh + câu dịch
    expect(checkedMeaning("order", "noun", [], tr("đơn hàng"), ["Đơn hàng đã tới."])).toMatchObject({ meaning: "đơn hàng", evidence: 1 });
    // chỉ một nguồn → không nhận
    expect(checkedMeaning("order", "noun", [], tr("đơn hàng"), [])).toBeNull();
    expect(checkedMeaning("order", "noun", ["Đơn hàng."], new Map(), ["Đơn hàng đã tới."])).toBeNull();
    // Wiktionary Việt + đủ nhiều câu dịch
    expect(checkedMeaning("order", "noun", ["Đơn hàng."], new Map(), Array(3).fill("Đơn hàng đã tới."))?.meaning).toBe("đơn hàng");
    // khác từ loại thì không tính
    expect(checkedMeaning("order", "noun", [], tr("đơn hàng", "verb"), ["Đơn hàng đã tới."])).toBeNull();
  });
  it("nghĩa đã đọc lại và loại thì không bao giờ được nhận", () => {
    const t = new Map([["skate", [{ pos: "noun", vi: "cá đuối" }]]]);
    expect(checkedMeaning("skate", "noun", ["Cá đuối."], t, [], 3)?.meaning).toBe("cá đuối");
    expect(checkedMeaning("skate", "noun", ["Cá đuối."], t, [], 3, OPEN_REJECTS.get("skate"))).toBeNull();
    for (const [w, ms] of OPEN_REJECTS) { expect(w).toBe(w.toLowerCase()); expect(ms.size, w).toBeGreaterThan(0); }
  });
  it("có bản dịch đối chiếu: câu ví dụ phải dùng đúng nghĩa đang dạy, ghi nguồn đối chiếu, bỏ phiên âm không phải IPA", async () => {
    const run = (vi: string) => buildOpenRows({
      tsl: ["invoice"], ngsl: [], entries: new Map([["invoice", [{ pos: "noun", glosses: ["Hóa đơn."], ipa: "ĭn'vois" }]]]), translations: new Map([["invoice", [{ pos: "noun", vi: "hóa đơn" }]]]),
      sentencesTsv: `1\teng\tThe invoice is on the desk.\n11\tvie\t${vi}`, linksTsv: "1\t11", ipa: new Map([["invoice", "ˈɪnvɔɪs"]]),
    });
    const ok = run("Hóa đơn ở trên bàn.");
    expect(ok.rows.map((r) => r.meaning_vi)).toEqual(["hóa đơn"]);
    const d = await ok.dictionary.lookup("invoice", "noun");
    expect(d?.phonetic).toBe("/ˈɪnvɔɪs/");
    expect(JSON.stringify(d)).toContain(CHECKED_WORD_SOURCE.attribution.slice(0, 30));
    expect(run("Nó ở trên bàn.").rows).toEqual([]);
  });
  it("CSV dấu chấm phẩy (Excel tiếng Việt)", () => {
    expect(parseCsv('a;b\n"1;x";2', ";")).toEqual([["a", "b"], ["1;x", "2"]]);
  });
});
