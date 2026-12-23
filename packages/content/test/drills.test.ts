import { describe, expect, it } from "vitest";
import { buildCloze, buildReply, buildReplyDrill, REPLY_ANSWERS, REPLY_TEMPLATES, blocksEligible, drillReport, familyForms, hashString, type WordRow } from "../src";
import { buildDevFixtureLessons } from "@lucy/schemas";

const row = (o: Partial<WordRow> = {}): WordRow => ({ word: "ship", pos: "verb", meaning_vi: "x", zone: "LOGISTICS", difficulty: 1, visual_hint: "", family: { noun: null, verb: null, adj: null, adv: null }, reply_group: null, line: 2, ...o });
const ex = (en: string) => ({ id: "ex1", en, vi: "vi", tag: null, audio_url: null, source: { type: "T", license: "L", attribution: "A" } });
const pool = ["load", "order", "send", "cancel", "approve"].map((w) => ({ word: w, pos: "verb" as const }));

describe("buildCloze", () => {
  it("masks inflected target and gives same-form vocab distractors", () => {
    const c = buildCloze(row(), ex("They shipped the parcels yesterday"), pool)!;
    expect(c.sentence).toBe("They _____ the parcels yesterday");
    expect(c.answer).toBe("shipped");
    expect(c.options.kind).toBe("VOCAB");
    expect(c.options.distractors).toEqual(["loaded", "ordered", "sent"]);
    expect(c.grammar_note).toBeTruthy();
  });
  it("capitalised sentence start keeps capital in distractors", () => {
    const c = buildCloze(row(), ex("Shipped goods arrive soon today"), pool)!;
    expect(c.options.distractors[0]![0]).toBe("L");
  });
  it("rejects when answer not unique or pool too small or pos mismatch", () => {
    expect(buildCloze(row(), ex("We ship and ship again"), pool)).toBeNull();
    expect(buildCloze(row(), ex("We ship it today"), pool.slice(0, 2))).toBeNull();
    expect(buildCloze(row(), ex("We ship it today"), pool.map((p) => ({ ...p, pos: "noun" as const })))).toBeNull();
  });
  it("FORM mode needs ≥ 3 distinct family forms", () => {
    const fam = row({ word: "ship", family: { noun: "shipment", verb: "ship", adj: null, adv: null } });
    expect(buildCloze(fam, ex("We ship it today"), pool, "FORM")!.options.kind).toBe("VOCAB");
    const full = row({ word: "ship", family: { noun: "shipment", verb: "ship", adj: "shipped", adv: "shippingly" } });
    const c = buildCloze(full, ex("We ship it today"), pool, "FORM")!;
    expect(c.options.kind).toBe("FORM");
    expect(c.options.distractors).toEqual(["shipment", "shipped", "shippingly"]);
    expect(familyForms(full)).toHaveLength(4);
  });
});

describe("reply (Part 2)", () => {
  it("has ≥ 40 hand-written templates, every kind has answers", () => {
    expect(REPLY_TEMPLATES.length).toBeGreaterThanOrEqual(40);
    for (const t of REPLY_TEMPLATES) expect(REPLY_ANSWERS[t.kind].length).toBeGreaterThanOrEqual(3);
    expect(new Set(REPLY_TEMPLATES.map((t) => t.id)).size).toBe(REPLY_TEMPLATES.length);
  });
  it("distractors come from other kinds, never equal to the answer", () => {
    for (const g of ["object", "event", "person", "place"]) for (const w of ["invoice", "report", "client", "office", "meeting", "plan"]) {
      const r = buildReply(w, "noun", g, hashString(w))!;
      expect(r.question).toContain(w);
      expect(r.distractors.length).toBeGreaterThanOrEqual(2);
      expect(r.distractors).not.toContain(r.correct);
    }
  });
  it("only for words with a fitting group/pos", () => {
    expect(buildReply("urgent", "adj", null, 1)).toBeNull();
    expect(buildReply("submit", "verb", "object", 1)).toBeNull();
    expect(buildReply("report", "noun", "action", 1)).toBeNull();
    expect(buildReply("report", "noun", "quality", 1)).toBeNull();
    expect(buildReply("report", "noun", "unknown", 1)).toBeNull();
    expect(buildReply("submit", "verb", "action", 3)!.question).toMatch(/submit/);
    expect(buildReply("urgent", "adj", "quality", 3)!.question).toMatch(/urgent/);
    expect(buildReplyDrill(row({ word: "submit", reply_group: "action" }))!.distractors.length).toBeGreaterThanOrEqual(2);
    expect(buildReplyDrill(row({ reply_group: null }))).toBeNull();
  });
});

describe("blocks & report", () => {
  it("blocks eligibility is 4–12 tokens", () => {
    expect(blocksEligible(ex("Too short"))).toBe(false);
    expect(blocksEligible(ex("This one has exactly five words"))).toBe(true);
    expect(blocksEligible(ex("one two three four five six seven eight nine ten eleven twelve thirteen"))).toBe(false);
  });
  it("drillReport counts each drill type", () => {
    const words = buildDevFixtureLessons()[0]!.words;
    const r = drillReport(words);
    expect(r.words).toBe(15);
    expect(r.blocks).toBeGreaterThan(0);
    expect(r.noDrill + r.cloze).toBeGreaterThanOrEqual(0);
  });
});
