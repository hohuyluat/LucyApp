import { describe, expect, it } from "vitest";
import { applyForm, findTarget, forms, gerund, pastParticiple, pastTense, plural, thirdPerson, tokenize, countSyllables, GRAMMAR_RULES, grammarNote } from "../src";

describe("inflection rules", () => {
  it.each([
    ["ship", "ships", "shipped", "shipping"], ["approve", "approves", "approved", "approving"], ["carry", "carries", "carried", "carrying"],
    ["submit", "submits", "submitted", "submitting"], ["attend", "attends", "attended", "attending"], ["go", "goes", "went", "going"],
    ["pass", "passes", "passed", "passing"], ["die", "dies", "died", "dying"], ["see", "sees", "saw", "seeing"], ["play", "plays", "played", "playing"],
  ])("verb %s", (v, s, ed, ing) => {
    expect([thirdPerson(v), pastTense(v), gerund(v)]).toEqual([s, ed, ing]);
  });
  it("participles and plurals", () => {
    expect(pastParticiple("write")).toBe("written");
    expect(pastParticiple("approve")).toBe("approved");
    expect([plural("invoice"), plural("box"), plural("category"), plural("person"), plural("day"), plural("tomato")]).toEqual(["invoices", "boxes", "categories", "people", "days", "tomatoes"]);
    expect(countSyllables("shipment")).toBe(2);
  });
  it("forms map by pos", () => {
    expect([...forms("ship", "verb").keys()].sort()).toEqual(["ship", "shipped", "shipping", "ships"]);
    expect([...forms("report", "noun").keys()].sort()).toEqual(["report", "reports"]);
    expect([...forms("urgent", "adj").keys()]).toEqual(["urgent"]);
  });
  it("tokenize keeps contractions/hyphens", () => {
    expect(tokenize("It's a well-known fact.").map((t) => t.text)).toEqual(["It's", "a", "well-known", "fact"]);
  });
});

describe("findTarget", () => {
  it("finds surface or inflection, case-insensitive", () => {
    expect(findTarget("We ship orders daily", "ship", "verb")).toMatchObject({ surface: "ship", kind: "base" });
    expect(findTarget("They shipped it yesterday", "ship", "verb")).toMatchObject({ surface: "shipped", kind: "ed" });
    expect(findTarget("Reports are due now", "report", "noun")).toMatchObject({ surface: "Reports", kind: "s" });
  });
  it("rejects ambiguity (two matches) and absence", () => {
    expect(findTarget("The report and the report differ", "report", "noun")).toBeNull();
    expect(findTarget("Nothing here at all", "report", "noun")).toBeNull();
  });
  it("phrases: inflect head word and match the rest", () => {
    expect(findTarget("He carried out the plan today", "carry out", "phrase")).toMatchObject({ surface: "carried out" });
    expect(findTarget("He carried the plan today", "carry out", "phrase")).toBeNull();
  });
  it("applyForm for noun/verb/phrase/other", () => {
    expect(applyForm("order", "noun", "s")).toBe("orders");
    expect(applyForm("order", "verb", "ing")).toBe("ordering");
    expect(applyForm("send", "verb", "en")).toBe("sent");
    expect(applyForm("pick up", "phrase", "ed")).toBe("picked up");
    expect(applyForm("urgent", "adj", "s")).toBe("urgent");
  });
});

describe("grammar notes (US-2.11 #2)", () => {
  it("has ≥ 12 rules", () => expect(GRAMMAR_RULES.length).toBeGreaterThanOrEqual(12));
  it.each([
    ["Please check the _____ carefully today", "noun", "article"],
    ["Please send my _____ to him", "noun", "possessive"],
    ["We need to _____ the form", "verb", "to-infinitive"],
    ["You should _____ it now", "verb", "modal"],
    ["Please _____ the door", "verb", "please"],
    ["She will not _____ the offer", "verb", "not"],
    ["They have _____ the report", "verb", "have"],
    ["The room is _____ now", "adj", "be"],
    ["It is very _____ today", "adj", "degree"],
    ["He is good at _____ numbers", "noun", "preposition"],
    ["He is tall and _____", "adj", "conjunction"],
    ["This _____ report is late today", "adj", "before-noun"],
    ["They _____ the parts quickly", "verb", "before-article-object"],
    ["_____ will start soon", "noun", "sentence-start"],
    ["She finished the work very _____", "adv", "degree"],
    ["The manager walked in _____.", "adv", "preposition"],
    ["He called, then waited _____.", "adv", "sentence-end"],
  ])("%s → %s", (s, pos, rule) => {
    expect(grammarNote(s, pos as never).rule).toBe(rule);
  });
  it("falls back to a generic note by pos", () => {
    const r = grammarNote("He then _____ some tea happily today", "verb");
    expect(r.rule).toBe("generic");
    expect(r.note).toMatch(/động từ/);
    for (const p of ["noun", "adj", "adv", "prep", "conj", "phrase"] as const) expect(grammarNote("He then _____ some tea happily today", p).note.length).toBeGreaterThan(5);
  });
});
