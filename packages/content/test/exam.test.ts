import { ExamItemSchema, ExamTaskSchema } from "@lucy/schemas";
import { describe, expect, it } from "vitest";
import * as C from "../src";

/** Kho câu nhỏ: mỗi câu lặp đủ nhiều để được coi là "hay gặp". */
const many = (lines: string[], n = 30) => lines.flatMap((l) => Array.from({ length: n }, () => l));
const lex = (o: Record<string, string>): C.Lexicon => new Map(Object.entries(o).map(([w, p]) => [w, new Set(p.split(" "))]));
const uniq = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;

describe("kho câu và câu sạch", () => {
  const c = new C.Corpus(many(["The office is closed today.", "She is in the office.", "Where is the office?"]));
  it("đếm từ, cặp từ, bộ ba từ", () => {
    expect(c.n("office")).toBe(90);
    expect(c.pair("the", "office")).toBe(90);
    expect(c.triple("the", "office", "is")).toBe(true);
    expect(c.triple("today", "office", "she")).toBe(false);
  });
  it("câu sạch: đủ hoa/dấu, từ và cặp từ từng có người viết; tên riêng bỏ qua", () => {
    expect(C.isClean("The office is closed today.", c)).toBe(true);
    expect(C.isClean("the office is closed today.", c)).toBe(false);
    expect(C.isClean("The office is closed today", c)).toBe(false);
    expect(C.isClean("The office today is closed.", c)).toBe(false); // cặp từ lạ
    expect(C.isClean("The office is zzz.", c)).toBe(false); // từ lạ
    expect(C.isClean("She is in Hanoi.", c)).toBe(true);
    expect(C.isClean("She is the office.", c, 2, 0)).toBe(false); // bộ ba lạ
  });
  it("đặt đáp án: xác định theo khóa, lý do đi đúng lựa chọn", () => {
    const p = C.placeOptions("k", "right", [{ t: "a", why: "A" }, { t: "b", why: "B" }]);
    expect(p).toEqual(C.placeOptions("k", "right", [{ t: "a", why: "A" }, { t: "b", why: "B" }]));
    expect(p.options[p.answer]).toBe("right");
    expect(p.why[p.answer]).toBe("");
    expect(p.why[p.options.indexOf("b")]).toBe("B");
  });
  it("câu làm bằng chứng là câu trùng nhiều từ với đáp án", () => {
    const t = "The museum opened in 1990. It is closed on Mondays. Tickets cost ten dollars.";
    expect(C.sentencesOf(t)).toHaveLength(3);
    expect(C.evidenceOf(t, "When is the museum closed?", "On Mondays")).toBe(1);
    expect(C.evidenceOf(t, "x", "zebra")).toBe(-1);
  });
});

const VERBS = ["finish", "write", "send", "visit", "open", "make", "arrive", "check", "take", "sign"];
const forms = ["He finishes it.", "She writes it.", "He sends it.", "He visits it.", "He opens it.", "He makes it.", "He arrives.", "He checks it.", "He takes it.", "He signs it.", "finishing writing sending visiting opening making arriving checking taking signing", "finished written sent visited opened made arrived checked taken signed", "safely safety safe quickly quickness quick"];
const L = lex({ finish: "verb", write: "verb", send: "verb", visit: "verb noun", open: "verb adj", make: "verb", arrive: "verb", check: "verb noun", take: "verb", sign: "verb noun", put: "verb", safe: "adj", safely: "adv", safety: "noun", quick: "adj", quickly: "adv", quickness: "noun", report: "noun", manager: "noun", decision: "noun", interested: "adj", written: "adj verb", car: "noun", student: "noun", book: "noun verb", down: "verb prep adv", big: "adj", friend: "noun", four: "noun num", rain: "noun", tall: "adj", rest: "noun verb", old: "adj" });

describe("Part 5: chỗ trống có đúng một đáp án", () => {
  const S: Record<string, [string, string]> = {
    modal: ["You must finish the report today.", "finish"], perfect: ["They have finished the report already.", "finished"], "prep-ing": ["Call me before sending the report.", "sending"],
    "third-person": ["She writes a report every week.", "writes"], "to-infinitive": ["We decided to send the report.", "to send"], gerund: ["He enjoys writing long letters.", "writing"], passive: ["The report was checked by the manager.", "checked"],
    "to-verb": ["He came here to finish the report.", "finish"], adverb: ["She drove home quickly.", "quickly"], adjective: ["The road is very quick.", "quick"], "adj-before-noun": ["It was a quick decision.", "quick"], possessive: ["We read their report yesterday.", "their"],
    preposition: ["I am interested in the report.", "in"], conjunction: ["He stayed home because he felt tired.", "because"], during: ["He slept during the meeting.", "during"],
    "because-of": ["We stayed home because of the rain.", "because of"], relative: ["The man who is here is my boss.", "who"], comparative: ["My car is bigger than yours.", "bigger"], pair: ["You can either stay here or leave.", "or"],
    quantifier: ["He reads many books at night.", "many"], "such-a": ["It was such a long day.", "such"], enough: ["She is old enough to drive.", "enough"], "for-since": ["They have lived here for ten years.", "for"],
    "used-to": ["He used to visit us often.", "visit"], causative: ["Let me finish my report.", "finish"], agreement: ["There are two books on the table.", "are"],
  };
  /** Thêm biến thể của các luật có nhiều dạng đáp án. */
  const MORE: [string, string, string][] = [
    ["relative", "I met a man whose car was stolen.", "whose"], ["pair", "He speaks neither French nor German.", "nor"], ["pair", "She speaks both French and German.", "and"], ["quantifier", "I know every student in the school.", "every"],
    ["for-since", "I have been ill since last week.", "since"], ["agreement", "One of my friends is a doctor.", "is"], ["because-of", "He went out despite the rain.", "despite"], ["because-of", "Because of the rain we stayed home.", "Because of"], ["gerund", "I look forward to visiting the city.", "visiting"],
  ];
  const corpus = new C.Corpus(many([...forms, "downs downing downed", "cars students books friends fours", "big", ...Object.values(S).map(([s]) => s), ...MORE.map(([, s]) => s)]));
  const verbs = new C.Verbs(L, corpus, [...VERBS, "put", "down", "zzz"]);
  it("động từ: chỉ nhận khi mọi dạng chia có người dùng thật", () => {
    expect(verbs.base.has("finish")).toBe(true);
    expect(verbs.base.has("put")).toBe(false);
    expect(verbs.base.has("down")).toBe(false); // từ điển có nghĩa "to down" nhưng đây là giới từ
    expect(verbs.of("writing")).toEqual({ v: "write", kind: "ing" });
    expect(verbs.of("report")).toBeNull();
  });
  it.each([...Object.entries(S).map(([r, [s, a]]) => [r, s, a] as const), ...MORE])("luật %s: %s", (rule, s, answer) => {
    const b = C.blanksOf(s, L, verbs, corpus).find((x) => x.rule === rule);
    expect(b, s).toBeDefined();
    expect([b!.answer, s.slice(b!.start, b!.end)]).toEqual([answer, answer]);
    expect(b!.wrong).toHaveLength(3);
    expect(uniq([answer, ...b!.wrong])).toBe(true);
    expect(b!.note).not.toBe("");
  });
  it.each([
    ["Whose book is this?", "relative"], ["The rain and the rest of the day.", "pair"], ["He raised both hands and finished it.", "pair"], ["Either of you or your friend can visit us.", "pair"], ["I read every day.", "quantifier"], ["He comes every four years.", "quantifier"],
    ["He is used to visit the city.", "used-to"], ["I have a report for you.", "for-since"], ["I would rather stay than leave.", "comparative"], ["There are books on the table.", "agreement"], ["It is because he is tired.", "because-of"],
  ])("không ra câu hỏi khi có thể có hơn một đáp án: %s", (s, rule) => expect(C.blanksOf(s, L, verbs, corpus).filter((b) => b.rule === rule)).toEqual([]));
  it("họ từ chỉ lấy từ có thật trong từ điển", () => {
    expect(C.familyOf("quick", L, corpus)).toEqual({ adj: "quick", adv: "quickly", noun: "quickness" });
    expect(C.familyOf("safe", L, corpus)).toBeNull(); // "safety" không theo luật ghép đuôi → bỏ, không đoán
    expect(C.familyOf("interested", L, corpus)).toBeNull();
    expect(C.familyOf("report", L, corpus)).toBeNull();
  });
  it("cụm động từ + danh từ: nhiễu là động từ không bao giờ đi với danh từ đó", () => {
    const lines = [...many(["You make a decision."], 100), ...["send", "write", "take", "finish"].flatMap((v) => many([`You ${v} a report.`], 1500))], vn = new C.VerbNoun(lines, verbs, L);
    const b = vn.blank("We must make a decision soon.")!;
    expect(b.answer).toBe("make");
    expect(b.wrong.every((w) => ["send", "write", "take", "finish"].includes(w))).toBe(true);
    expect(vn.blank("We must send a decision soon.")).toBeNull();
    expect(vn.blank("We like it.")).toBeNull();
  });
  it("dựng câu hỏi: đúng schema, không trùng câu, bỏ chủ đề nặng", () => {
    const vn = new C.VerbNoun([], verbs, L), src = Object.values(S).map(([en], i) => ({ id: `${i}`, en, vi: `câu ${i}` }));
    const items = C.buildPart5([...src, { id: "dup", en: src[0]!.en, vi: "lặp" }, { id: "bad", en: "You must finish the war report today.", vi: "x" }], L, verbs, vn, corpus, 50);
    expect(items.length).toBeGreaterThanOrEqual(5);
    for (const i of items) {
      ExamItemSchema.parse(i);
      const q = i.questions[0]!, from = src.find((x) => `P5-${x.id}` === i.id)!;
      expect(q.q!.replace("_____", q.options[q.answer]!)).toBe(from.en);
      expect(uniq(q.options)).toBe(true);
    }
    expect(new Set(items.map((i) => i.questions[0]!.q)).size).toBe(items.length);
    expect(C.buildPart5(src, L, verbs, vn, corpus, 2)).toHaveLength(2);
    // câu gần như trùng và câu về tôn giáo/chính trị bị bỏ
    const near = [{ id: "a", en: "You must finish the report today." }, { id: "b", en: "You must finish the report today please." }, { id: "c", en: "You must finish the report for Trump today." }];
    expect(C.buildPart5(near, L, verbs, vn, new C.Corpus(many([...forms, ...near.map((x) => x.en)])), 9)).toHaveLength(1);
  });
});

describe("Part 1: câu tả ảnh", () => {
  it("đổi lời kể thành câu trọn vẹn, chỉ thêm is/are", () => {
    expect(C.sceneSentences("In this image we can see a man sitting on a chair, wearing a hat. In the background there are trees.")).toEqual(["A man is sitting on a chair."]);
    expect(C.sceneSentences("There are two people riding bicycles.")).toEqual(["Two people are riding bicycles."]);
    expect(C.sceneSentences("There is a group of people walking on the road.")).toEqual(["A group of people are walking on the road."]);
  });
  it("bỏ câu sai số, câu 'few people', câu chỉ nói vị trí trong khung hình", () => {
    expect(C.sceneSentences("There is a people sitting on a bench.")).toEqual([]);
    expect(C.sceneSentences("There are few people sitting on a bench.")).toEqual([]);
    expect(C.sceneSentences("There is a man standing in the background.")).toEqual([]);
    expect(C.sceneSentences("I can see trees and sky.")).toEqual([]);
  });
  it("tách lời kể thành từng câu", () => expect(C.toldSentences("In this image, there is a dog. The dog is black.")).toEqual(["There is a dog.", "The dog is black."]));

  const scenes: [string, string[], string][] = [
    ["a", ["dog"], "There is a dog running on the grass."], ["b", ["person", "car"], "There is a man driving a car on the road."], ["c", ["person", "horse"], "There is a woman riding a horse on the road."],
    ["d", ["person", "book"], "There is a boy reading a book on the grass."], ["e", ["person", "boat"], "There is a girl sitting in a boat on the river."], ["f", ["cat"], "There is a cat lying on the floor near a book."],
    ["g", ["person", "chair"], "There is a man holding a chair on the grass."],
  ];
  const rows = scenes.map(([id, objects, told]): C.PhotoRow => ({ id, file: `/exam/${id}.webp`, told, captions: C.sceneSentences(told), objects, license: "CC BY 2.0", attribution: `Ảnh ${id}`, caption: C.NARRATIVES }));
  const corpus = new C.Corpus(many([...rows.flatMap((r) => [...r.captions, r.told])]));
  it("đáp án là lời tả của chính ảnh; nhiễu nhắc tới vật không có trong ảnh", () => {
    const { items, photos } = C.buildPart1(rows, corpus, 60);
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(photos).toHaveLength(items.length);
    for (const i of items) {
      ExamItemSchema.parse(i);
      const r = rows.find((x) => `P1-${x.id}` === i.id)!, q = i.questions[0]!;
      expect(r.captions).toContain(q.options[q.answer]);
      expect(uniq(q.options)).toBe(true);
      q.options.forEach((o, k) => {
        if (k === q.answer) return;
        expect(C.mentioned(o).some((m) => ![...m.objects].some((x) => r.objects.includes(x))), `${i.id}: ${o}`).toBe(true);
        expect(q.why![k]).toMatch(/^Trong ảnh không có/);
      });
      expect(i.photo!.source.attribution).toBe(r.attribution);
    }
  });
  it("vật được kể tới nhưng thiếu nhãn thì không dùng làm nhiễu", () => {
    const told = rows.map((r) => (r.id === "a" ? { ...r, told: `${r.told} There is a person, a cat, a horse, a car, a boat, a chair and a book.` } : r));
    expect(C.buildPart1(told, corpus, 60).items.some((i) => i.id === "P1-a")).toBe(false);
  });
  it("bài Nói/Viết theo ảnh: hai từ bắt buộc nằm trong câu mẫu", () => {
    const r: C.PhotoRow = { ...rows[1]!, told: "There is a man driving a car on the road. There is a dog running on the grass. There is a cat lying on the floor near a book." }, { tasks } = C.buildPhotoTasks([r, rows[0]!], corpus, 5);
    expect(tasks.map((t) => t.kind)).toEqual(["PHOTO_TALK", "PHOTO_SENTENCE", "PHOTO_SENTENCE"]);
    tasks.forEach((t) => ExamTaskSchema.parse(t));
    expect(tasks[0]!.id).toBe("PT-b"); // tả ảnh cần có người và đủ câu mẫu; ảnh chỉ có con chó chỉ dùng cho bài viết câu
    for (const t of tasks.slice(1)) for (const w of t.words!) expect(t.samples[0]!.toLowerCase()).toContain(w);
    expect(C.buildPhotoTasks([r, rows[0]!], corpus, 1).tasks.map((t) => t.kind)).toEqual(["PHOTO_TALK", "PHOTO_SENTENCE"]);
  });
});

const turn = (speaker: "USER" | "SYSTEM", utterance: string, actions: [string, string, string[]][], extra: Partial<C.SgdFrame> = {}, service = "Restaurants_1"): C.SgdTurn => ({ speaker, utterance, frames: [{ service, actions: actions.map(([act, slot, values]) => ({ act, slot, values })), ...extra }] });
/** Hội thoại đặt bàn hoàn chỉnh; `time`/`city`/`seats` đổi theo mã. */
function booking(id: string, time: string, city: string, seats: string): C.SgdDialogue {
  return { dialogue_id: id, services: ["Restaurants_1"], turns: [
    turn("USER", "i want to book a table for dinner tonight please.", [["INFORM_INTENT", "intent", ["Reserve"]]]),
    turn("SYSTEM", "Which city do you want to eat in?", [["REQUEST", "city", []]]),
    turn("USER", `I want to eat in ${city} please.`, [["INFORM", "city", [city]]]),
    turn("SYSTEM", "What time do you want to eat dinner?", [["REQUEST", "time", []]]),
    turn("USER", `We want to eat dinner at ${time} please.`, [["INFORM", "time", [time]]]),
    turn("SYSTEM", "How many people will come to dinner?", [["REQUEST", "party_size", []]]),
    turn("USER", `There will be ${seats} people at the table.`, [["INFORM", "party_size", [seats]]]),
    turn("SYSTEM", "Your table is ready for you tonight.", [["NOTIFY_SUCCESS", "", []]]),
    turn("USER", "What is the phone number of the place?", [["REQUEST", "phone_number", []]], { state: { active_intent: "Reserve", slot_values: { time: [time], city: [city], party_size: [seats], date: ["tonight"], restaurant_name: ["Green Table"] } } }),
    turn("SYSTEM", "The phone number is 555-123-4567.", [["INFORM", "phone_number", ["555-123-4567"]]], { service_results: [{ phone_number: "555-123-4567", has_live_music: "False", restaurant_name: "Green Table" }] }),
    turn("USER", "Do they have live music at the place?", [["REQUEST", "has_live_music", []]], { state: { active_intent: "Reserve", slot_values: { time: [time], city: [city], party_size: [seats], date: ["tonight"], restaurant_name: ["Green Table"] } } }),
    turn("SYSTEM", "No they do not have live music.", [["INFORM", "has_live_music", ["False"]]]),
  ] };
}

describe("hội thoại: Part 2, Part 3, bảng thông tin, email", () => {
  const ds = [booking("1", "7 pm", "Oakland", "two"), booking("2", "8 pm", "Fremont", "three"), booking("3", "6 pm", "Berkeley", "four"), booking("4", "5 pm", "Vallejo", "five"), booking("5", "9 pm", "Petaluma", "six")];
  const corpus = new C.Corpus(many(ds.flatMap((d) => d.turns.map((t) => C.tidy(t.utterance)))));
  const intents: C.Intents = new Map([["Restaurants_1.Reserve", "Reserve a table at a restaurant"], ["Hotels_1.Book", "Book a hotel room"], ["Buses_1.Find", "Find a bus"], ["Movies_1.Find", "Find a movie"], ["Banks_1.Send", "Send money"]]);
  it("sửa lỗi gõ máy móc, không đổi chữ", () => {
    expect(C.tidy("what time is it")).toBe("What time is it?");
    expect(C.tidy("i am here .Thanks")).toBe("I am here. Thanks.");
    expect(C.tidy("THeir office is open. WHat time?")).toBe("Their office is open. What time?");
    expect(C.tidy("I need an ATM in the USA")).toBe("I need an ATM in the USA.");
  });
  it("viết hoa lại tên riêng theo kho câu, không đụng từ thường", () => {
    const c = new C.Corpus(many(["We flew to San Diego on Monday.", "I watch TV at home.", "We may go in May."]));
    c.add(many(["i want san diego on monday"]), false);
    expect(C.fixCase("I want to fly to san diego on monday and watch tv at home in may.", c)).toBe("I want to fly to San Diego on Monday and watch TV at home in may.");
  });
  it("loại thông tin theo tên ô", () => { expect(C.classOf("appointment_time")).toBe("TIME"); expect(C.classOf("party_size")).toBe("COUNT"); expect(C.classOf("mystery")).toBeNull(); });
  it("Part 2: nhiễu trả lời cho loại câu hỏi khác", () => {
    const pairs = C.qaPairs(ds, corpus), items = C.buildPart2(pairs, 20);
    expect(items.length).toBeGreaterThanOrEqual(3); // câu hỏi trùng nhau giữa các hội thoại chỉ lấy một lần
    for (const i of items) {
      ExamItemSchema.parse(i);
      const q = i.questions[0]!, p = pairs.find((x) => `P2-${x.id}` === i.id)!;
      expect(q.options).toHaveLength(3);
      expect(q.options[q.answer]).toBe(p.a);
      if (p.cls !== "KIND") for (const [k, o] of q.options.entries()) if (k !== q.answer) expect(C.CARRIES[p.cls](o)).toBe(false);
    }
  });
  it("Part 2: bỏ câu kể gõ nhầm dấu hỏi", () => {
    const d = booking("7", "7 pm", "Oakland", "two");
    d.turns[4]!.utterance = "We want to eat dinner at 7 pm please?";
    expect(C.qaPairs([d], corpus).some((p) => p.slot === "time")).toBe(false);
  });
  it("Part 3: không dùng mô tả viết cho máy; mục đích dễ lẫn không làm nhiễu; bỏ đuôi tên bang", () => {
    const it2: C.Intents = new Map([["Restaurants_1.Reserve", "Reserve a table at a restaurant"], ["Hotels_1.Book", "Book a hotel room"], ["Homes_1.Find", "Find a place to stay"], ["Buses_1.Find", "Find a bus"], ["Movies_1.Find", "Find a movie"], ["Media_1.Find", "Find a film to watch"], ["Banks_1.Show", "Show the user their balance"]]);
    const phoenix = booking("1", "7 pm", "Phoenix, AZ", "two");
    for (const t of phoenix.turns) for (const f of t.frames) if (f.state) f.state.slot_values.city = ["Phoenix, AZ", "Phoenix"];
    const dd = [phoenix, ...ds.slice(1)], c2 = new C.Corpus(many(dd.flatMap((d) => d.turns.map((t) => C.tidy(t.utterance)))));
    const items = C.buildPart3(dd, it2, c2, 20).items;
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const i of items) {
      expect(i.questions[0]!.options).not.toContain("Show the user their balance");
      for (const [a, b] of [["Book a hotel room", "Find a place to stay"], ["Find a movie", "Find a film to watch"]]) expect(i.questions[0]!.options.includes(a!) && i.questions[0]!.options.includes(b!)).toBe(false);
      expect(i.questions.flatMap((q) => q.options).join("|")).not.toMatch(/, AZ/);
    }
    expect(C.buildPart3(ds, new Map([...it2, ["Restaurants_1.Reserve", "Reserve a table for the user"]]), corpus, 20).items).toEqual([]);
  });
  it("hai cách nói cùng nghĩa có cùng khóa; khác nghĩa thì khác khóa", () => {
    const d = booking("1", "7 pm", "SF", "two");
    d.turns[8]!.frames[0]!.state!.slot_values = { city: ["SF", "San Francisco"], cuisine: ["diner", "American"], date: ["the 8th", "next Friday"] };
    const alias = C.aliasOf([d, booking("2", "8 pm", "San Fran", "two")]), same = (slot: string, ...v: string[]) => new Set(v.map((x) => C.meaning(slot, x, alias))).size;
    expect(same("city", "SF", "San Francisco", "san francisco")).toBe(1);
    expect(same("cuisine", "Diner", "American")).toBe(1);
    expect(same("date", "The 12th", "12th of March", "March 12th 2019", "12th of this month")).toBe(1);
    expect(same("date", "Next Friday", "Friday next week")).toBe(1);
    expect(same("date", "Today", "Later today")).toBe(1);
    expect(same("time", "18:30", "6:30 pm", "Half past 6 in the evening", "half past six")).toBe(1);
    expect(same("time", "Quarter to 12 in the morning", "11:45")).toBe(1);
    expect(same("time", "Quarter past one", "13:15")).toBe(1);
    expect(same("time", "Noon", "12 pm", "12:00")).toBe(1);
    expect(same("party_size", "Two", "2", "2 people")).toBe(1);
    expect(same("city", "SF", "Oakland")).toBe(2);
    expect(same("date", "March 1st", "11th of March", "Tomorrow", "Monday")).toBe(4);
    expect(same("time", "7 pm", "7:15", "Quarter to 7", "in the evening")).toBe(4);
    expect(same("party_size", "Two", "3", "just me")).toBe(3);
  });
  it("Part 3: không có hai lựa chọn cùng nghĩa, kể cả khi hai người nói theo hai cách", () => {
    const d = booking("1", "7 pm", "Oakland", "two"), it2: C.Intents = intents;
    d.turns[7]! = turn("SYSTEM", "Your table is ready for you at 19:00.", [["CONFIRM", "time", ["19:00"]]]); // chính là 7 pm: không phải phương án sai
    const pool = ["19:00", "7:00 pm", "8 pm", "6 pm", "5 pm"].map((x, i) => booking(`p${i}`, x, "Fremont", "three")), all = [d, ...pool];
    const c2 = new C.Corpus(many(all.flatMap((x) => x.turns.map((t) => C.tidy(t.utterance))))), alias = C.aliasOf(all);
    const items = C.buildPart3(all, it2, c2, 30).items, times = items.flatMap((i) => i.questions.filter((q) => /time/.test(q.q ?? "")));
    expect(times.length).toBeGreaterThan(0);
    for (const q of times) expect(new Set(q.options.map((o) => C.meaning("time", o, alias))).size).toBe(4);
  });
  it("Part 3: đáp án có trong hội thoại, nhiễu 'không có' thì đúng là không có", () => {
    const { items, used } = C.buildPart3(ds, intents, corpus, 20);
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(used.size).toBe(items.length);
    for (const i of items) {
      ExamItemSchema.parse(i);
      expect(i.questions).toHaveLength(3);
      const said = i.script!.map((l) => l.t).join(" ").toLowerCase();
      expect(i.questions[0]!.options[i.questions[0]!.answer]).toBe("Reserve a table at a restaurant");
      for (const q of i.questions) {
        expect(uniq(q.options)).toBe(true);
        if (q.evidence) expect(said).toContain(q.evidence.toLowerCase());
        q.options.forEach((o, k) => { if (q.why?.[k] === "Không có trong hội thoại.") expect(said).not.toContain(o.toLowerCase()); });
      }
    }
  });
  it("hội thoại nhiều dịch vụ chỉ lấy đoạn đầu", () => {
    const d = booking("6", "7 pm", "Oakland", "two"), two = { ...d, services: ["Restaurants_1", "Hotels_1"], turns: [...d.turns, turn("USER", "I need a hotel.", [["INFORM_INTENT", "intent", ["Book"]]], {}, "Hotels_1")] };
    expect(C.firstTopic(two).turns).toHaveLength(12);
    expect(C.firstTopic(d)).toBe(d);
  });
  it("bảng thông tin và email lấy dữ kiện từ hội thoại; bỏ hội thoại đã dùng", () => {
    const t = C.buildInfoTasks(ds, corpus, 2, new Set(["1"]));
    t.forEach((x) => ExamTaskSchema.parse(x));
    expect(t.map((x) => x.kind).sort()).toEqual(["EMAIL", "EMAIL", "INFO", "INFO"]);
    expect(t.some((x) => x.id.endsWith("-1"))).toBe(false);
    const info = t.find((x) => x.kind === "INFO")!;
    expect(info.facts).toContainEqual({ label: "Phone number", value: "555-123-4567" });
    expect(info.facts).toContainEqual({ label: "Live music", value: "No" });
    expect(info.asks).toHaveLength(2);
  });
});

describe("Part 4, 6, 7, đọc to, ý kiến", () => {
  const base = ["You must finish the report today.", "They have finished the report already.", "She writes a report every week.", "We decided to send the report.", "The report was checked by the manager.", "The road is very safe."];
  const corpus = new C.Corpus(many([...forms, ...base])), verbs = new C.Verbs(L, corpus, VERBS);
  const row = (n: number, passage: string, vi: string, k = 0): C.ReadingRow => ({ link: `https://en.wikinews.org/${n}`, passage, passage_vi: vi, question: `Question ${n}.${k}: what was checked by the manager?`, question_vi: `Câu ${n}.${k}?`, options: ["The report", "The road", "The week", "The museum"], options_vi: ["Báo cáo", "Con đường", "Tuần", "Bảo tàng"], answer: 0 });
  const long = [...base, "You must send the report today.", "They have written the report already.", "You must sign the report every week."].join(" "), short = "The report was checked by the manager. The road is very safe.", mid = Array.from({ length: 8 }, () => "The museum is near the old road.").join(" ");
  const rows = [row(1, long, "Bản dịch dài."), row(2, short, "Báo cáo đã được quản lý kiểm tra. Đường rất an toàn."), row(2, short, "Báo cáo đã được quản lý kiểm tra. Đường rất an toàn.", 1), row(3, mid, "Bảo tàng."), row(4, "The old museum is closed.", "Bảo tàng cũ đóng cửa."), row(5, "The war was long.", "Chiến tranh.")];
  it("mỗi đoạn văn chỉ dùng cho một Part; bỏ chủ đề nặng", () => {
    expect(C.groupPassages(rows)).toHaveLength(4);
    const { items, read } = C.buildReading(rows, L, verbs, corpus, { part4: 1, part6: 1, read: 1 });
    items.forEach((i) => ExamItemSchema.parse(i));
    expect(items.map((i) => i.part).sort()).toEqual([4, 6, 7]);
    expect(read.map((t) => t.prompt)).toEqual([mid]);
    const six = items.find((i) => i.part === 6)!;
    expect(six.questions.reduce((t, q, k) => t.replace(`[${k + 1}]`, q.options[q.answer]!), six.passage!)).toBe(long);
    const four = items.find((i) => i.part === 4)!;
    expect(four.questions[0]!.options[four.questions[0]!.answer]).toBe("The report");
    expect(four.questions[0]!.options_vi![four.questions[0]!.answer]).toBe("Báo cáo");
    expect(four.questions[0]!.evidence).toBe("The report was checked by the manager.");
  });
  it("Part 4 không lấy đoạn có lời trích dẫn", () => {
    const t = '"The report was checked by the manager," he said.', rs = [row(8, t, "x"), row(8, t, "x", 1)];
    expect(C.buildReading(rs, L, verbs, corpus, { part4: 5, part6: 0, read: 0 }).items.map((i) => i.part)).toEqual([7]);
  });
  it("bỏ câu hỏi có hai lựa chọn giống nhau", () => {
    const r = { ...row(9, "The old museum is closed.", "x"), options: ["The report", "the report ", "A", "B"] };
    expect(C.buildReading([r], L, verbs, corpus, { part4: 0, part6: 0, read: 0 }).items).toEqual([]);
  });
  it("câu hỏi nói: chỉ câu hỏi đời thường hỏi người học", () => {
    const t = C.buildAnswerTasks([{ id: "1", en: "What do you usually do on weekends?", vi: "a" }, { id: "2", en: "What did Tom do last night?", vi: "b" }, { id: "3", en: "What do you usually do in summer?", vi: "c" }], () => true, 9);
    expect(t).toHaveLength(1);
    ExamTaskSchema.parse(t[0]);
  });
  it("đề nêu ý kiến: chỉ chủ đề đã duyệt, đủ hai phía", () => {
    const arg = (topic: string, pro: boolean, k: number) => ({ topic, pro, quality: 0.9, argument: `some people think that this plan number ${"abc"[k]} would help many families every single day` });
    const rows = [0, 1].flatMap((k) => [true, false].map((p) => arg("We should abolish zoos", p, k + (p ? 0 : 1)))), t = C.buildOpinionTasks([...rows, arg("We should ban whaling", true, 0), arg("We should ban fast food", true, 1)]);
    expect(t.map((x) => [x.kind, x.prompt])).toEqual([["OPINION", "We should abolish zoos."], ["ESSAY", "We should abolish zoos."]]);
    t.forEach((x) => ExamTaskSchema.parse(x));
    expect(t[0]!.samples).toHaveLength(4);
  });
});
