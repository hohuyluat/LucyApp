import { ExamItemSchema } from "@lucy/schemas";
import { describe, expect, it } from "vitest";
import * as C from "../src";

const many = (lines: string[], n = 30) => lines.flatMap((l) => Array.from({ length: n }, () => l));
const uniq = (xs: string[]) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length;

describe("bài báo (OneStopQA): Part 4 và Part 7", () => {
  const level = (context: string): C.StarcLevel => ({ context, a_spans: [[0, 5], [6, 11], [0, 11]], d_spans: [[6, 9], [0, 3], [2, 4]] });
  const text = (k: string) => `The ${k} museum opened last week. It sells tickets online for everyone. Many visitors came on Sunday.`;
  const qas = (k: string) => ["When did it open?", "How are tickets sold?", "Who came on Sunday?"].map((q, i) => ({ question: `${q} (${k})`, answers: [`Right ${k} ${i} visitors`, `Near ${k} ${i} visitors`, `Other ${k} ${i} visitors`, `None ${k} ${i} visitors`] }));
  const para = (k: string, over: Partial<C.StarcParagraph> = {}): C.StarcParagraph => ({ Adv: level(text(k)), Int: level(text(k)), Ele: level(text(k)), qas: qas(k), ...over });
  const c = new C.Corpus(many([text("new"), "Right near other none visitors."])), none = new Map<string, C.Trial>();
  const build = (ps: C.StarcParagraph[], trial = none, limit = { part4: 1, part7: 9 }) => C.buildPress([{ title: "A New Museum", paragraphs: ps }], trial, c, limit);

  it("mỗi đoạn dùng cho một Part; dẫn chứng Part 4 là trọn câu, Part 7 là đúng cụm trong bài", () => {
    const out = build([para("a"), para("b"), para("c")]);
    for (const x of out) ExamItemSchema.parse(x);
    expect(out.map((x) => x.part).sort()).toEqual([4, 7, 7]);
    expect(new Set(out.map((x) => x.source.id)).size).toBe(3);
    const four = out.find((x) => x.part === 4)!, seven = out.find((x) => x.part === 7)!;
    expect(four.script).toHaveLength(3);
    expect(four.questions[0]!.evidence).toMatch(/^The . museum opened last week\.$/);
    expect(four.questions[2]!.evidence!.split(". ")).toHaveLength(2); // cụm vắt qua hai câu → lấy cả hai câu
    expect(seven.passage).toMatch(/^A New Museum\n\nThe/);
    for (const q of seven.questions) { expect(seven.passage).toContain(q.evidence); expect(q.options[q.answer]).toMatch(/^Right/); expect(q.why!.filter(Boolean)).toHaveLength(3); }
  });
  it("bỏ câu mà người thật làm thử không thống nhất đáp án", () => {
    const bad = new Map([[C.trialKey("When did it open? (a)"), { right: 1, total: 6 }], [C.trialKey("Who came on Sunday? (a)"), { right: 5, total: 6 }]]);
    const [x] = build([para("a")], bad);
    expect(x!.questions.map((q) => q.q)).toEqual(["How are tickets sold? (a)", "Who came on Sunday? (a)"]);
    expect(build([para("a")], new Map(qas("a").slice(0, 2).map((q) => [C.trialKey(q.question), { right: 0, total: 6 }])))).toEqual([]); // còn 1 câu: bỏ cả bài
  });
  it("lựa chọn bị cắt mất chữ cuối: lấy lại từ bản đủ, không có thì bỏ câu", () => {
    const cut = (k: string) => para(k, { qas: qas(k).map((q, i) => (i ? q : { ...q, answers: ["They sell ticket", ...q.answers.slice(1)] })) });
    const full = new Map([[C.trialKey("When did it open? (a)"), { right: 6, total: 6, options: ["They sell tickets", ...qas("a")[0]!.answers.slice(1)] }]]);
    expect(build([cut("a")], full)[0]!.questions[0]!.options).toContain("They sell tickets");
    expect(build([cut("a")])[0]!.questions.map((q) => q.q)).not.toContain("When did it open? (a)");
  });
  it("Part 4 không lấy bài nhiều lời trích dẫn hoặc câu hỏi nói tới 'đoạn văn'; bỏ chủ đề nặng", () => {
    expect(build([para("a", { Ele: level(`“One,” he said. “Two,” she said. ${text("a")}`) })]).map((x) => x.part)).toEqual([7]);
    expect(build([para("a", { qas: qas("a").map((q) => ({ ...q, question: `According to the article, ${q.question}` })) })]).map((x) => x.part)).toEqual([7]);
    expect(build([para("a", { Int: level(`${text("a")} The murder shocked the town.`) })])).toEqual([]);
  });
});

describe("GOV.UK: thông báo cho Part 6", () => {
  const page = (html: string, o: Partial<C.GovPage> = {}): C.GovPage => ({ path: "/renting", title: "Renting a home", group: "housing", parts: [{ title: "Deposits", html }], ...o });
  const S = ["Your landlord must protect your deposit within thirty days of receiving the money.", "The landlord must send you the details of the scheme in writing.", "You can ask for the deposit back when your tenancy ends.", "The landlord has ten days to return the money to the tenant.", "The scheme offers a free service if you cannot agree about the deposit."];
  const p = (xs: string[]) => xs.map((x) => `<p>${x}</p>`).join("");

  it("ghép các đoạn liền nhau, bỏ danh sách, bảng, khung lưu ý và câu dẫn sang trang khác", () => {
    const [n] = C.noticesOf(page(`<h2 id="a">Your &amp; my deposit</h2>${p(S.slice(0, 3))}<p>Find out more about deposits.</p><p>You must:</p>${p(S.slice(3))}<ul><li><p>Ẩn.</p></li></ul><div role="note"><div><p>Trong khung.</p></div></div>`));
    expect(n!.title).toBe("Renting a home: Your & my deposit");
    expect(n!.text).toBe(S.join(" "));
    expect(n!.source).toMatchObject({ license: "OGL v3.0", id: "/renting" });
    expect(n!.source.attribution).toContain("Contains public sector information licensed under the Open Government Licence v3.0; bài gốc: https://www.gov.uk/renting");
  });
  it("danh sách chen giữa thì tách đoạn; đoạn ngắn, có từ viết tắt hoặc tên vùng thì bỏ", () => {
    expect(C.noticesOf(page(`${p(S.slice(0, 2))}<ul><li>x</li></ul>${p(S.slice(2))}`))).toEqual([]);
    expect(C.noticesOf(page(p([...S.slice(0, 4), "The HMRC office will write to you about the deposit you paid."])))).toEqual([]);
    expect(C.noticesOf(page(p([...S.slice(0, 4), "The rules are different in Scotland and you must check them first."])))).toEqual([]);
  });
  it("câu mở đầu nhắc lại thứ đã cắt thì bỏ; bài dài tách thành nhiều đoạn", () => {
    expect(C.noticesOf(page(p(["You do not need to apply for these.", ...S])))[0]!.text).toBe(S.join(" "));
    const long = C.noticesOf(page(p([...S, ...S, ...S].map((x, i) => x.replace("landlord", `landlord${"abc"[Math.floor(i / 5)]}`)))));
    expect(long.length).toBeGreaterThan(1);
    expect(uniq(long.map((x) => x.key))).toBe(true);
    for (const x of long) expect(C.words(x.text)).toBeLessThanOrEqual(130);
  });

  const lex: C.Lexicon = new Map(Object.entries({ protect: "verb", send: "verb", ask: "verb", return: "verb noun", offer: "verb noun", deposit: "noun", landlord: "noun", agree: "verb", collect: "verb", train: "verb noun", clean: "verb adj", visit: "verb noun", check: "verb noun" }).map(([w, x]) => [w, new Set(x.split(" "))]));
  const forms = "He protects it. He sends it. He asks it. He returns it. He offers it. He agrees. He collects it. He trains it. He cleans it. He visits it. He checks it. protecting sending asking returning offering agreeing collecting training cleaning visiting checking protected sent asked returned offered agreed collected trained cleaned visited checked";
  const other = (topic: string, noun: string, i: number): C.Notice => ({ key: `x${i}`, group: `g${i}`, title: `${topic} ${noun}`, text: [`Every ${topic} needs a new ${noun} before the winter season starts.`, `The ${topic} should check the ${noun} twice during every visit.`, `Most ${topic}s collect the ${noun} from a small shop near the station.`, `Some ${topic}s clean the ${noun} with warm water and soft paper.`].join(" "), source: { type: "GOVUK", license: "OGL v3.0", attribution: "GOV.UK …", id: `/x${i}` } });
  const main = (): C.Notice => ({ key: "rent", group: "housing", title: "Renting a home", text: S.join(" "), source: { type: "GOVUK", license: "OGL v3.0", attribution: "GOV.UK …", id: "/renting" } });
  const others = [other("driver", "licence", 1), other("farmer", "tractor", 2), other("teacher", "blackboard", 3), other("baker", "oven", 4)];
  const corpus = new C.Corpus(many([...S, ...others.map((x) => x.text), forms])), verbs = new C.Verbs(lex, corpus, lex.keys());

  it("4 chỗ trống: 3 từ + 1 câu; câu nhiễu từ bài khác nhóm, không chung từ khóa; dẫn chứng khớp bài đã điền", () => {
    const set = C.buildPart6([main(), ...others], lex, verbs, corpus, 9).find((x) => x.id === "P6-rent")!;
    ExamItemSchema.parse(set);
    expect(set.questions).toHaveLength(4);
    const k = set.questions.findIndex((q) => q.q), q = set.questions[k]!;
    expect(q.q).toBe(`Which sentence best fits blank [${k + 1}]?`);
    expect(S).toContain(q.options[q.answer]);
    expect(q.why!.filter(Boolean)).toHaveLength(3);
    const own = C.topicWords(`${main().title} ${main().text}`);
    for (const [i, o] of q.options.entries()) if (i !== q.answer) for (const w of C.topicWords(o)) expect(own.has(w), `${o}: ${w}`).toBe(false);
    const filled = set.questions.reduce((t, x, i) => t.replace(`[${i + 1}]`, x.options[x.answer]!), set.passage!);
    expect(filled).toBe(`Renting a home\n\n${S.join(" ")}`);
    for (const x of set.questions) expect(filled).toContain(x.evidence);
    expect(uniq(set.questions.map((x) => x.options[x.answer]!))).toBe(true);
  });
  it("không đủ câu nhiễu thì chỉ điền từ; quá ít chỗ trống thì bỏ; mỗi trang gốc tối đa hai đoạn", () => {
    const [alone] = C.buildPart6([main()], lex, verbs, corpus, 9);
    expect(alone!.questions.every((q) => q.q === null)).toBe(true);
    expect(C.buildPart6([{ ...main(), text: "Hello there. Good morning. See you soon." }], lex, verbs, corpus, 9)).toEqual([]);
    expect(C.buildPart6([1, 2, 3].map((i) => ({ ...main(), key: `r${i}` })), lex, verbs, corpus, 9)).toHaveLength(2);
    expect(C.buildPart6([main(), ...others], lex, verbs, corpus, 0)).toEqual([]);
  });
});

describe("bảng biểu cho Part 7", () => {
  type Rows = Record<string, string>[];
  const talk = (service: string, rows: Rows, id = "d1"): C.SgdDialogue => ({ dialogue_id: id, services: [service], turns: [{ speaker: "SYSTEM", utterance: "ok", frames: [{ service, actions: [], service_results: rows }] }] }) as unknown as C.SgdDialogue;
  const bus = (leaving_time: string, fare: string, transfers = "1", o: Record<string, string> = {}) => ({ from_location: "Fresno", to_location: "Sacramento", leaving_date: "2019-03-13", leaving_time, fare, transfers, travelers: "1", ...o });
  const BUS = [bus("08:30", "68"), bus("09:50", "75", "0"), bus("11:40", "65"), bus("14:00", "76")];
  const hotel = (hotel_name: string, price_per_night: string, has_wifi: string) => ({ destination: "Paris", hotel_name, street_address: `${price_per_night} Main St`, price_per_night, has_wifi });
  const HOTEL = [hotel("Alba", "100", "True"), hotel("Brio", "150", "True"), hotel("Casa", "120", "False"), hotel("Dora", "90", "False")];

  it("đọc bảng: gọi tên theo giờ, sắp theo giờ, định dạng giờ và giá", () => {
    const [l] = C.listingsOf(talk("Buses_1", [...BUS].reverse()));
    expect(l).toMatchObject({ kind: "BUS", title: "Buses from Fresno to Sacramento – Wednesday, March 13", slots: ["time", "stops", "price"] });
    expect(l!.rows.map((r) => r.time)).toEqual(["08:30", "09:50", "11:40", "14:00"]);
  });
  it("bỏ dịch vụ lạ, bảng dưới 4 dòng, dòng thiếu ô, giá cho nhiều người, khác ngày, đến nơi hôm sau", () => {
    expect(C.listingsOf(talk("Doctors_1", BUS))).toEqual([]);
    expect(C.listingsOf(talk("Buses_1", BUS.slice(1)))).toEqual([]);
    expect(C.listingsOf(talk("Buses_1", [...BUS.slice(1), bus("16:00", "")]))).toEqual([]);
    expect(C.listingsOf(talk("Buses_1", [...BUS.slice(1), bus("16:00", "70", "1", { travelers: "2" })]))).toEqual([]);
    expect(C.listingsOf(talk("Buses_1", [...BUS.slice(1), bus("16:00", "70", "1", { leaving_date: "2019-03-14" })]))).toEqual([]);
    expect(C.listingsOf(talk("Buses_1", [...BUS, BUS[0]!]))[0]!.rows).toHaveLength(4); // dòng trùng
    const fly = (outbound_departure_time: string, outbound_arrival_time: string) => ({ origin_city: "Paris", destination_city: "Rome", departure_date: "2019-03-13", outbound_departure_time, outbound_arrival_time, price: outbound_departure_time.slice(0, 2), number_stops: "0", airlines: "Delta", passengers: "1" });
    expect(C.listingsOf(talk("Flights_1", [fly("10:00", "12:00"), fly("11:00", "13:00"), fly("12:00", "14:00"), fly("23:00", "01:00")]))).toEqual([]);
  });

  /** Tính lại đáp án từ bảng theo cách khác với code dựng đề. */
  const ask = (l: C.Listing, q: RegExp) => C.asksOf(l).find((a) => q.test(a.q));
  it("câu hỏi trên bảng giờ xe: đáp án đúng theo số liệu", () => {
    const l = C.listingsOf(talk("Buses_1", BUS))[0]!;
    expect(ask(l, /lowest fare/)!.right).toBe("The 11:40 A.M. bus");
    expect(ask(l, /highest fare/)!.right).toBe("The 2:00 P.M. bus");
    expect(ask(l, /requires no transfer/)!.right).toBe("The 9:50 A.M. bus");
    expect(ask(l, /last bus leave/)!.right).toBe("2:00 P.M.");
    expect(ask(l, /leave before noon/)!.right).toBe("Three");
    expect(ask(l, /tickets for/)!.note).toMatch(/^\$\d+ × [23] = \$\d+\.$/);
    for (const a of C.asksOf(l)) { expect(a.wrong).toHaveLength(3); expect(uniq([a.right, ...a.wrong.map((w) => w.t)]), a.q).toBe(true); expect([a.note, ...a.wrong.map((w) => w.why)].join(" ")).not.toContain(".."); }
  });
  it("hai điều kiện: đúng một dòng thỏa cả hai, từng điều kiện một thì chưa đủ", () => {
    const l = C.listingsOf(talk("Hotels_1", HOTEL))[0]!, a = ask(l, /needs Wi-Fi and wants to pay/)!, cap = Number(/\$(\d+)/.exec(a.q)![1]);
    const ok = HOTEL.filter((h) => h.has_wifi === "True" && Number(h.price_per_night) <= cap);
    expect(ok.map((h) => h.hotel_name)).toEqual([a.right]);
    expect(HOTEL.filter((h) => Number(h.price_per_night) <= cap).length).toBeGreaterThan(1);
  });
  it("giá bằng nhau thì không hỏi rẻ nhất; cột có/không giống nhau thì không hỏi", () => {
    const l = C.listingsOf(talk("Hotels_1", HOTEL.map((h) => ({ ...h, price_per_night: "100", street_address: h.hotel_name, has_wifi: "True" }))))[0]!;
    expect(C.asksOf(l).map((a) => a.group).sort()).toEqual(["absent", "math"]);
    expect(C.buildListings([talk("Hotels_1", HOTEL.map((h) => ({ ...h, price_per_night: "100", street_address: h.hotel_name, has_wifi: "True" })))], 5)).toEqual([]); // không đủ 3 kiểu hỏi
  });
  it("mọi loại bảng dựng được bộ 3 câu hợp lệ, 3 kiểu hỏi khác nhau, dẫn chứng là tên dòng", () => {
    const four = <T,>(f: (n: string, i: number) => T) => ["Alba", "Brio", "Casa", "Dora"].map(f), yn = (i: number) => (i === 1 ? "True" : "False");
    const all: [string, Rows][] = [
      ["Buses_1", BUS], ["Hotels_1", HOTEL],
      ["Events_3", four((n, i) => ({ city: "Rome", date: "2019-03-13", event_name: n, venue: `Hall ${n}`, time: `${17 + i}:00`, price_per_ticket: `${40 + i * 10}` }))],
      ["RentalCars_3", four((n, i) => ({ city: "Rome", car_name: n, car_type: "SUV", pickup_location: `Station ${i}`, price_per_day: `${30 + i}` }))],
      ["Homes_1", four((n, i) => ({ area: "Rome", property_name: n, number_of_beds: "2", rent: `${1000 + i * 100}`, pets_allowed: yn(i), furnished: yn(i + 1) }))],
      ["Travel_1", four((n, i) => ({ location: "Rome", attraction_name: n, category: "Museum", free_entry: yn(i), good_for_kids: i < 2 ? "True" : "False" }))],
      ["Restaurants_1", four((n, i) => ({ city: "Rome", restaurant_name: n, street_address: `${i} Road`, price_range: "cheap", has_live_music: yn(i), serves_alcohol: i > 1 ? "True" : "False" }))],
      ["Trains_1", four((_, i) => ({ from: "Rome", to: "Paris", date_of_journey: "2019-03-13", journey_start_time: `${10 + i}:15`, total: `${50 + i}`, to_station: "Central", number_of_adults: "1" }))],
      ["Flights_1", four((_, i) => ({ origin_city: "Rome", destination_city: "Paris", departure_date: "2019-03-13", outbound_departure_time: `${10 + i}:15`, outbound_arrival_time: `${12 + i}:15`, price: `${150 + i}`, number_stops: `${i}`, airlines: "Delta", passengers: "1" }))],
    ];
    const out = C.buildListings(all.map(([s, r], i) => talk(s, r, `d${i}`)), 99);
    expect(out).toHaveLength(all.length);
    for (const x of out) {
      ExamItemSchema.parse(x);
      expect(x.questions).toHaveLength(3);
      for (const q of x.questions) { expect(uniq(q.options), q.q!).toBe(true); expect(q.q_vi!.length).toBeGreaterThan(5); if (q.evidence) expect(x.table!.rows.map((r) => r[0])).toContain(q.evidence); }
    }
    expect(C.buildListings(all.map(([s, r], i) => talk(s, r, `d${i}`)), 2)).toHaveLength(2);
    expect(C.buildListings([talk("Buses_1", BUS), talk("Buses_1", BUS, "d2")], 9)).toHaveLength(1); // cùng tiêu đề chỉ lấy một
  });
});
