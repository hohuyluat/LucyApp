import type { ExamItem, ExamTask } from "@lucy/schemas";
import { Corpus, HEAVY, isClean, placeOptions, shuffleBy, words } from "./text";

/** Bộ hội thoại đặt dịch vụ Schema-Guided Dialogue: câu nói do người viết lại, mỗi lượt được gắn nhãn đang hỏi/đáp điều gì. */
export interface SgdAction { act: string; slot: string; values: string[] }
export interface SgdFrame { service: string; actions: SgdAction[]; state?: { active_intent: string; slot_values: Record<string, string[]> }; service_results?: Record<string, string>[] }
export interface SgdTurn { speaker: "USER" | "SYSTEM"; utterance: string; frames: SgdFrame[] }
export interface SgdDialogue { dialogue_id: string; services: string[]; turns: SgdTurn[] }
/** `${service}.${intent}` → mô tả ý định (người viết) */
export type Intents = ReadonlyMap<string, string>;
export const SGD_SOURCE = { type: "SGD", license: "CC BY-SA 4.0", attribution: "Schema-Guided Dialogue — Google Research (Rastogi và cộng sự, 2019)" };

type Cls = "TIME" | "DATE" | "PLACE" | "ADDRESS" | "COUNT" | "KIND" | "PRICE" | "PHONE" | "YESNO";
const CLS: [RegExp, Cls][] = [
  [/(^|_)(time)$/, "TIME"], [/(^|_)date$/, "DATE"], [/address/, "ADDRESS"], [/^phone_number$/, "PHONE"],
  [/^(number_of_\w+|party_size|group_size|travelers|passengers)$/, "COUNT"], [/(price|fare|cost|balance|rent)(_per_\w+)?$/, "PRICE"],
  [/^(city|location|area|where_to|origin|destination|origin_city|destination_city|pickup_city|city_of_event|from_location|to_location|from_city|to_city|from_station|to_station|venue|event_location|pickup_location)$/, "PLACE"],
  [/^(cuisine|genre|category|event_type|type|car_type|ride_type|show_type|subcategory|seating_class)$/, "KIND"],
  [/^(has_\w+|serves_alcohol|pets_\w+|furnished|free_entry|good_for_kids|refundable|is_\w+|offers_\w+)$/, "YESNO"],
];
export const classOf = (slot: string): Cls | null => CLS.find(([re]) => re.test(slot))?.[1] ?? null;

/** Câu hỏi phải có dạng khớp với loại thông tin được hỏi. */
const ASKS: Record<Cls, RegExp> = {
  TIME: /^(at )?what time\b|^when\b/i, DATE: /^(on )?(what|which) (day|date)\b|^when\b/i, PLACE: /^(in |from |at )?(which|what) (city|town|area|location|station|bus station|place|venue)\b|^where\b/i,
  ADDRESS: /^where\b|^what('s| is) (the|their|its) (street )?address\b|^(can|could|may) .*address/i, COUNT: /^(for )?how many\b/i, KIND: /^(what|which) (kind|type|sort|genre|category|cuisine)\b/i,
  PRICE: /^how much\b|^what('s| is| will| would) the (total |ticket )?(price|cost|fare|rent)\b/i, PHONE: /^(what|can|could|do|may)\b.*\b(phone|contact|number)\b/i, YESNO: /^(is|are|do|does|can|will)\b/i,
};
const TIMEISH = /\b(\d{1,2}(:\d\d)?\s?(am|pm|a\.m|p\.m|o'clock)|\d{1,2}:\d\d|noon|midnight|morning|afternoon|evening|night|half past|quarter)\b/i;
const DATEISH = /\b(today|tomorrow|(mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}(st|nd|rd|th)|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) of|week|day after)\b/i;
const YES = /^(yes|yeah|yep|yup|no|nope|sure|absolutely|unfortunately)\b/i;
/** Câu trả lời thật sự mang loại thông tin này không (để loại nhiễu vô tình đúng, và loại đáp án lạc đề). */
export const CARRIES: Record<Cls, (a: string) => boolean> = {
  TIME: (a) => TIMEISH.test(a), DATE: (a) => DATEISH.test(a), PLACE: (a) => /\b(in|to|from|at|near|around)\s+(the\s+)?[A-Z]|^[A-Z][\w. ]+\.$/.test(a) || /\b(street|avenue|road|station)\b/i.test(a), ADDRESS: (a) => /\d+ .*\b(street|avenue|road|drive|boulevard|way|lane|place|court|highway|square|plaza|parkway)\b|\bin [A-Z]/i.test(a),
  COUNT: (a) => /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|just me)\b/i.test(a) && !/\$|\d{3}/.test(a), KIND: () => true, PRICE: (a) => /\$|\bdollars?\b|\bfree\b/i.test(a), PHONE: (a) => /\d{3}[- ]\d/.test(a), YESNO: (a) => YES.test(a),
};
const VI: Record<Cls, string> = { TIME: "giờ giấc", DATE: "ngày nào", PLACE: "địa điểm", ADDRESS: "địa chỉ", COUNT: "số lượng", KIND: "loại nào", PRICE: "giá tiền", PHONE: "số điện thoại", YESNO: "có hay không" };

const acts = (t: SgdTurn) => t.frames.flatMap((f) => f.actions);
/** Sửa máy móc lỗi gõ: thiếu hoa đầu câu, thiếu dấu kết câu, dính câu, khoảng trắng thừa. Không đổi chữ nào. */
export function tidy(s: string): string {
  let x = s.trim().replace(/o"clock/g, "o'clock").replace(/\s+/g, " ").replace(/\s+([,.?!])/g, "$1").replace(/([a-z][.?!])([A-Z])/g, "$1 $2").replace(/\bi\b/g, "I").replace(/\b([A-Z])([A-Z])([a-z]{2,})\b/g, (_, a: string, b: string, c: string) => a + b.toLowerCase() + c).replace(/,$/, "");
  x = x.replace(/(^|[.?!]\s+)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
  if (/[.?!]$/.test(x)) return x;
  const last = x.split(/(?<=[.?!])\s+/).pop()!;
  return x + (/^(what|which|when|where|who|how|do|does|did|is|are|can|could|would|will|should|shall|may|and what|and when|and where)\b/i.test(last) ? "?" : ".");
}
/** "On which day you will return?": thiếu đảo ngữ */
const NO_INVERSION = /^(on |in |at |for |from )?(what|which|when|where|how many|how much|how)\s+(\w+\s+){0,2}(you|we|they|the|your|that|it|this)\s+(will|does|is|would|want|are|plan|need|like)\b/i;
export interface Pair { q: string; a: string; cls: Cls; slot: string; id: string }

export function qaPairs(ds: readonly SgdDialogue[], corpus: Corpus): Pair[] {
  const out: Pair[] = [], seenQ = new Set<string>(), seenA = new Set<string>();
  for (const d of ds) for (let i = 0; i + 1 < d.turns.length; i++) {
    const x = acts(d.turns[i]!), y = acts(d.turns[i + 1]!);
    if (x.length !== 1 || y.length !== 1 || x[0]!.act !== "REQUEST" || y[0]!.act !== "INFORM" || x[0]!.slot !== y[0]!.slot) continue;
    const slot = x[0]!.slot, cls = classOf(slot), q = tidy(d.turns[i]!.utterance), a = tidy(d.turns[i + 1]!.utterance);
    if (!cls || NO_INVERSION.test(q) || /^for .* for\?$/i.test(q) || !ASKS[cls].test(q) || !CARRIES[cls](a) || !q.endsWith("?") || words(q) < 4 || words(q) > 14 || words(a) < 2 || words(a) > 13) continue;
    if (cls !== "YESNO" && YES.test(a)) continue;
    if (a.endsWith("?") && !/^(how|what|is|are|can|could|do|does|would|will|maybe|perhaps)\b/i.test(a)) continue; // câu kể mà gõ nhầm dấu hỏi
    const kq = q.toLowerCase(), ka = a.toLowerCase();
    if (seenQ.has(kq) || seenA.has(ka) || HEAVY.test(q + a) || !isClean(q, corpus, 4, 0) || !a.split(/(?<=[.?!])\s+/).every((x) => isClean(x, corpus, 3, 0))) continue;
    seenQ.add(kq); seenA.add(ka);
    out.push({ q, a, cls, slot, id: `${d.dialogue_id}-${i}` });
  }
  return out;
}

/** Hai loại có thể trả lời thay nhau ("When…?" hỏi được cả giờ lẫn ngày) thì không làm nhiễu cho nhau. */
const CLOSE: Partial<Record<Cls, Cls[]>> = { TIME: ["DATE"], DATE: ["TIME"], PLACE: ["ADDRESS"], ADDRESS: ["PLACE"], KIND: ["YESNO", "PLACE"] };

/** Part 2: câu hỏi và lời đáp nối tiếp nhau trong hội thoại thật; nhiễu là lời đáp cho loại câu hỏi khác. */
export function buildPart2(pairs: readonly Pair[], limit: number): ExamItem[] {
  const byCls = new Map<Cls, Pair[]>();
  for (const p of shuffleBy(pairs, "p2", (x) => x.id)) byCls.set(p.cls, [...(byCls.get(p.cls) ?? []), p]);
  const order: Pair[] = [];
  for (let i = 0; order.length < limit && i < pairs.length; i++) for (const l of byCls.values()) if (l[i] && order.length < limit) order.push(l[i]!);
  return order.flatMap((p) => {
    const wrong: { t: string; why: string }[] = [], used = new Set<Cls>();
    for (const o of shuffleBy(pairs, p.id, (x) => x.id)) {
      if (wrong.length === 2) break;
      if (o.cls === p.cls || used.has(o.cls) || CLOSE[p.cls]?.includes(o.cls)) continue;
      if (p.cls === "KIND" ? !["TIME", "DATE", "COUNT", "PRICE", "PHONE"].includes(o.cls) : CARRIES[p.cls](o.a)) continue;
      used.add(o.cls);
      wrong.push({ t: o.a, why: `Câu này trả lời về ${VI[o.cls]}, không phải điều được hỏi.` });
    }
    if (wrong.length < 2) return [];
    const id = `P2-${p.id}`;
    return [{ id, part: 2, script: [{ s: words(p.q) % 2 ? "W" as const : "M" as const, t: p.q }], questions: [{ q: null, ...placeOptions(id, p.a, wrong), note: `Câu hỏi muốn biết ${VI[p.cls]}, và câu này trả lời đúng điều đó.` }], source: { ...SGD_SOURCE, id: p.id } }];
  });
}

/** Mẫu câu hỏi Part 3 theo loại thông tin người khách đã chốt. {S} = the man / the woman. */
const STEMS: Record<string, [string, string]> = {
  time: ["What time does {S} choose?", "{V} chọn mấy giờ?"], appointment_time: ["What time will the appointment be?", "Cuộc hẹn vào lúc mấy giờ?"], show_time: ["What time does the show start?", "Suất chiếu bắt đầu lúc mấy giờ?"], pickup_time: ["What time will the car be picked up?", "Xe được nhận lúc mấy giờ?"], leaving_time: ["What time will {S} leave?", "{V} khởi hành lúc mấy giờ?"], journey_start_time: ["What time will {S} leave?", "{V} khởi hành lúc mấy giờ?"], event_time: ["What time is the event?", "Sự kiện diễn ra lúc mấy giờ?"],
  date: ["What day does {S} choose?", "{V} chọn ngày nào?"], appointment_date: ["When is the appointment?", "Cuộc hẹn vào ngày nào?"], show_date: ["What day does {S} want to see the show?", "{V} muốn xem vào ngày nào?"], event_date: ["What day is the event?", "Sự kiện diễn ra ngày nào?"], check_in_date: ["When will {S} check in?", "{V} nhận phòng ngày nào?"], departure_date: ["When will {S} depart?", "{V} khởi hành ngày nào?"], leaving_date: ["When will {S} leave?", "{V} khởi hành ngày nào?"], pickup_date: ["When will the car be picked up?", "Xe được nhận ngày nào?"], visit_date: ["When does {S} want to visit the property?", "{V} muốn đến xem nhà ngày nào?"], date_of_journey: ["When will {S} travel?", "{V} đi ngày nào?"],
  party_size: ["How many people is the reservation for?", "Đặt chỗ cho mấy người?"], number_of_tickets: ["How many tickets does {S} want?", "{V} muốn mấy vé?"], number_of_seats: ["How many seats does {S} need?", "{V} cần mấy chỗ?"], travelers: ["How many people will travel?", "Có mấy người đi?"], passengers: ["How many people will travel?", "Có mấy người đi?"], group_size: ["How many people will travel?", "Có mấy người đi?"], number_of_rooms: ["How many rooms does {S} need?", "{V} cần mấy phòng?"], number_of_days: ["How many days will {S} stay?", "{V} ở lại mấy ngày?"], number_of_beds: ["How many bedrooms does {S} want?", "{V} muốn mấy phòng ngủ?"], number_of_adults: ["How many adults will stay?", "Có mấy người lớn ở?"], number_of_riders: ["How many people will ride in the cab?", "Có mấy người đi xe?"],
  city: ["Which city does {S} mention?", "{V} nhắc tới thành phố nào?"], location: ["Which place does {S} mention?", "{V} nhắc tới nơi nào?"], area: ["Where does {S} want to live?", "{V} muốn sống ở đâu?"], destination: ["Where does {S} want to go?", "{V} muốn đi đâu?"], destination_city: ["Where does {S} want to go?", "{V} muốn đi đâu?"], to_location: ["Where does {S} want to go?", "{V} muốn đi đâu?"], to: ["Where does {S} want to go?", "{V} muốn đi đâu?"], where_to: ["Where does {S} want to stay?", "{V} muốn ở lại đâu?"], pickup_city: ["Where will the car be picked up?", "Xe được nhận ở đâu?"], city_of_event: ["Where will the event take place?", "Sự kiện diễn ra ở đâu?"],
  cuisine: ["What kind of food does {S} want?", "{V} muốn ăn loại món nào?"], genre: ["What genre does {S} like?", "{V} thích thể loại nào?"], car_type: ["What type of car does {S} want?", "{V} muốn loại xe nào?"], ride_type: ["What type of ride does {S} choose?", "{V} chọn loại xe nào?"], seating_class: ["What class of seat does {S} want?", "{V} muốn hạng ghế nào?"],
};
/** Điều khách hỏi thêm về nơi/dịch vụ được giới thiệu. */
const ASKED: Record<string, [string, string]> = {
  phone_number: ["The phone number", "Số điện thoại"], street_address: ["The address", "Địa chỉ"], address: ["The address", "Địa chỉ"], venue_address: ["The address", "Địa chỉ"], address_of_location: ["The address", "Địa chỉ"], has_wifi: ["The internet connection", "Mạng Internet"], pets_welcome: ["The rules about pets", "Quy định về thú cưng"], pets_allowed: ["The rules about pets", "Quy định về thú cưng"], price_per_night: ["The price", "Giá"], total_price: ["The price", "Giá"], ride_fare: ["The price", "Giá"], fare: ["The price", "Giá"], price: ["The price", "Giá"], price_range: ["The price", "Giá"], average_rating: ["The customer rating", "Điểm đánh giá"], rating: ["The customer rating", "Điểm đánh giá"], has_live_music: ["The live music", "Nhạc sống"], serves_alcohol: ["The drinks", "Đồ uống có cồn"], has_laundry_service: ["The laundry service", "Dịch vụ giặt"], good_for_kids: ["Activities for children", "Có hợp với trẻ em không"], free_entry: ["The entrance fee", "Phí vào cửa"], furnished: ["The furniture", "Nội thất"], wait_time: ["The waiting time", "Thời gian chờ"],
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function clean(d: SgdDialogue, corpus: Corpus): boolean {
  return d.turns.every((t) => { const u = tidy(t.utterance); return !HEAVY.test(u) && words(u) <= 32 && u.split(/(?<=[.?!])\s+/).every((s) => isClean(s, corpus, 4, 0)); });
}

/** Hội thoại nhiều dịch vụ: lấy đoạn đầu, khi còn nói về dịch vụ thứ nhất. */
export function firstTopic(d: SgdDialogue): SgdDialogue {
  if (d.services.length === 1) return d;
  const service = d.turns[0]!.frames[0]!.service, end = d.turns.findIndex((t) => t.frames.some((f) => f.service !== service)), n = end < 0 ? d.turns.length : end;
  return { ...d, services: [service], turns: d.turns.slice(0, n - (n % 2)) };
}

/** Mô tả viết cho máy ("Show the user their balance for a given account") thì không dùng làm lựa chọn trong đề. */
const FOR_MACHINE = /\b(users?|given|specified|specific|certain|selected|wish|leg|devices?|attributes|you|your|yours|parameters?|relevant|customers?|optional|optionally|criteria|personnel|playback|inventory|click|portal|finder|data|database|indicated|provided|providing|requested|chosen|desired|preferred|itinerar(?:y|ies)|source|catalogue|flightplans|particulars|quote|stream(?:ing)?|cast|origin|point a|personal)\b|[()/]/i;
/** Hai loại dịch vụ có mục đích dễ lẫn thì không làm nhiễu cho nhau. */
const ALIKE: Record<string, string> = { Media: "film", Movies: "film", Banks: "money", Payment: "money", Hotels: "stay", Homes: "stay", Calendar: "plan", Alarm: "plan", Events: "out", Travel: "out" };
/** Bộ dữ liệu tự đánh dấu các cách nói tương đương ("SF" = "San Francisco", "diner" = "American"): gom mỗi nhóm về một đại diện. */
export function aliasOf(ds: readonly SgdDialogue[]): (v: string) => string {
  const up = new Map<string, string>(), root = (x: string): string => { const p = up.get(x); return p === undefined || p === x ? x : root(p); };
  for (const d of ds) for (const t of d.turns) for (const f of t.frames) for (const [slot, vs] of Object.entries(f.state?.slot_values ?? {})) {
    if (vs.length > 1 && ["PLACE", "KIND"].includes(classOf(slot) ?? "")) for (const v of vs.slice(1)) { const a = root(norm(vs[0]!)), b = root(norm(v)); if (a !== b) up.set(b, a); }
  }
  return (v) => root(norm(v));
}
const NUMBER = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** Hai giá trị cùng khóa là cùng một điều: "the 12th" = "12th of March", "Atlanta" = "ATL". Giờ bỏ qua sáng/chiều để hai lựa chọn không chỉ khác nhau am/pm. */
export function meaning(slot: string, v: string, alias: (v: string) => string): string {
  const cls = classOf(slot), x = v.toLowerCase().replace(/[a-z]+/g, (w) => { const n = NUMBER.indexOf(w); return n < 0 ? w : String(n); }), n = /\d+/.exec(x)?.[0];
  if (cls === "DATE") return n ? `#${n}` : /(mon|tues|wednes|thurs|fri|satur|sun)day/.exec(x)?.[0] ?? x.replace(/^later /, "");
  if (cls === "TIME") {
    if (/\b(noon|midnight)\b/.test(x)) return "0";
    const m = /(\d{1,2})(?::(\d\d))?/.exec(x);
    return m ? String((Number(m[1]) * 60 + (/half past/.test(x) ? 30 : /quarter past/.test(x) ? 15 : /quarter to/.test(x) ? 705 : Number(m[2] ?? 0))) % 720) : x;
  }
  return cls === "COUNT" ? n ?? x : alias(v);
}
/** "today" và "the 1st", "this Friday" và "the 8th" có thể là cùng một ngày: các lựa chọn phải cùng một kiểu nói. */
const dateKind = (v: string) => (/\d/.test(v) ? "số" : /[a-z]day\b/i.test(v) && !/to-?day\b/i.test(v) ? "thứ" : "khác");

export interface Built3 { items: ExamItem[]; used: Set<string> }
/** Part 3: hội thoại một dịch vụ; đáp án lấy từ nhãn trạng thái cuối cùng của hội thoại, nhiễu là giá trị cùng loại KHÔNG phải lựa chọn cuối. */
export function buildPart3(ds: readonly SgdDialogue[], intents: Intents, corpus: Corpus, limit: number): Built3 {
  const good = ds.map(firstTopic).filter((d) => d.turns.length >= 6 && d.turns.length <= 16 && clean(d, corpus));
  const alias = aliasOf(ds), pool = new Map<string, Map<string, string>>();
  /** "Phoenix, AZ" → "Phoenix", "Toronto, Ontario" → "Toronto": bỏ đuôi khi bộ dữ liệu coi hai cách viết là một */
  const short = (v: string) => { const x = v.replace(/,?\s+\S+$/, ""); return x !== v && alias(x) === alias(v) ? x : v; };
  const show = (slot: string, v: string) => (classOf(slot) === "PLACE" ? cap(v.replace(/\b(?!(?:the|and|for|del)\b)[a-z]{3,}/g, cap)) : cap(v));
  for (const d of ds) for (const t of d.turns) if (t.speaker === "USER") for (const a of acts(t)) if (a.act === "INFORM" && STEMS[a.slot] && a.values[0]) {
    const m = pool.get(a.slot) ?? new Map<string, string>(), v = short(a.values[0]); m.set(norm(v), show(a.slot, v)); pool.set(a.slot, m);
  }
  const intentText = [...new Set(intents.values())].filter((t) => !FOR_MACHINE.test(t)), groupOf = (k: string) => ALIKE[k] ?? k;
  const items: ExamItem[] = [], used = new Set<string>(), perService = new Map<string, number>();
  for (const d of shuffleBy(good, "p3", (x) => x.dialogue_id)) {
    if (items.length >= limit) break;
    const service = d.services[0]!, kind = service.split("_")[0]!, total = d.turns.reduce((n, t) => n + words(t.utterance), 0);
    if (total < 60 || total > 180 || (perService.get(kind) ?? 0) >= Math.ceil(limit / 5)) continue;
    const id = `P3-${d.dialogue_id}`, man = items.length % 2 === 0, S = man ? "the man" : "the woman", V = man ? "Người đàn ông" : "Người phụ nữ";
    const said = norm(d.turns.map((t) => t.utterance).join(" ")), text = ` ${said} `;
    const qs: ExamItem["questions"] = [];
    // 1) mục đích
    const first = d.turns.find((t) => acts(t).some((a) => a.act === "INFORM_INTENT")), intent = first && acts(first).find((a) => a.act === "INFORM_INTENT")!.values[0]!;
    const goal = intent && intents.get(`${service}.${intent}`);
    if (!goal || !first || FOR_MACHINE.test(goal)) continue;
    const kindOfText = (t: string) => [...intents].find(([, v]) => v === t)![0].split("_")[0]!;
    const wrongGoals: string[] = [], kinds = new Set([groupOf(kind)]);
    for (const t of shuffleBy(intentText, id, (x) => x)) { const k = groupOf(kindOfText(t)); if (kinds.has(k) || wrongGoals.length === 3) continue; kinds.add(k); wrongGoals.push(t); }
    qs.push({ q: `What does ${S} want to do?`, q_vi: `${V} muốn làm gì?`, ...placeOptions(id, goal, wrongGoals.map((t) => ({ t, why: "Hội thoại không nói về việc này." }))), note: "Mục đích thường nằm ngay câu đầu.", evidence: first.utterance });
    // 2) điều đã chốt
    const state = [...d.turns].reverse().find((t) => t.speaker === "USER")!.frames[0]!.state?.slot_values ?? {};
    const slots = shuffleBy(Object.keys(state).filter((k) => STEMS[k]), id, (x) => x);
    for (const slot of slots) {
      if (qs.length === 3) break;
      const final = new Set(state[slot]!.map(norm)), cls = classOf(slot), key = (v: string) => meaning(slot, v, alias);
      const turn = [...d.turns].reverse().find((t) => t.speaker === "USER" && acts(t).some((a) => a.slot === slot && a.values.some((v) => final.has(norm(v)))));
      const raw = turn && acts(turn).find((a) => a.slot === slot)!.values[0], value = raw && short(raw);
      if (!value || !turn!.utterance.includes(value) || qs.some((q) => q.options.includes(show(slot, value)))) continue;
      const taken = new Set([...state[slot]!, raw!].map(key)), heard = new Set(norm(value).split(" ")), wrong: { t: string; why: string }[] = [];
      const add = (v: string, why: string) => {
        if (taken.has(key(v)) || (cls === "DATE" && dateKind(v) !== dateKind(value)) || (cls === "KIND" && norm(v).split(" ").some((w) => heard.has(w)))) return;
        taken.add(key(v)); for (const w of norm(v).split(" ")) heard.add(w);
        wrong.push({ t: show(slot, v), why });
      };
      const told = d.turns.flatMap((t) => acts(t)).filter((a) => classOf(a.slot) === cls);
      for (const v of told.filter((a) => a.slot === slot && ["INFORM", "OFFER", "CONFIRM"].includes(a.act)).flatMap((a) => a.values)) if (!wrong.length) add(short(v), "Có nhắc tới, nhưng không phải lựa chọn cuối cùng.");
      for (const v of told.flatMap((a) => a.values)) taken.add(key(v));
      const shape = (v: string) => `${/\d/.test(v)}${/am|pm/i.test(v)}${Math.min(3, v.split(" ").length)}`;
      for (const [k, t] of shuffleBy([...(pool.get(slot) ?? [])], id, (x) => x[0])) {
        if (wrong.length === 3) break;
        if (!text.includes(` ${k} `) && shape(t) === shape(value)) add(t, "Không có trong hội thoại.");
      }
      if (wrong.length < 3) continue;
      const [en, vi] = STEMS[slot]!;
      qs.push({ q: en.replace("{S}", S), q_vi: vi.replace("{V}", V), ...placeOptions(id + slot, show(slot, value), wrong), note: "Đáp án nằm trong câu người khách chốt lựa chọn.", evidence: turn!.utterance });
    }
    // 3) điều khách hỏi thêm
    const askTurn = d.turns.find((t) => t.speaker === "USER" && acts(t).some((a) => a.act === "REQUEST" && ASKED[a.slot]));
    if (qs.length < 3 && askTurn) {
      const asked = new Set(d.turns.flatMap((t) => acts(t)).filter((a) => ["REQUEST", "INFORM", "OFFER"].includes(a.act) && ASKED[a.slot]).map((a) => ASKED[a.slot]![0]));
      const right = ASKED[acts(askTurn).find((a) => a.act === "REQUEST" && ASKED[a.slot])!.slot]!, wrong = shuffleBy([...new Set(Object.values(ASKED).map((x) => x[0]))].filter((x) => !asked.has(x)), id, (x) => x).slice(0, 3);
      qs.push({ q: `What does ${S} ask about?`, q_vi: `${V} hỏi về điều gì?`, ...placeOptions(`${id}ask`, right[0], wrong.map((t) => ({ t, why: "Không ai hỏi điều này." }))), note: `Người khách hỏi thêm về: ${right[1].toLowerCase()}.`, evidence: askTurn.utterance });
    }
    if (qs.length < 3) continue;
    for (const q of qs) if (q.evidence) q.evidence = tidy(q.evidence);
    used.add(d.dialogue_id);
    perService.set(kind, (perService.get(kind) ?? 0) + 1);
    items.push({ id, part: 3, script: d.turns.map((t) => ({ s: (t.speaker === "USER") === man ? "M" as const : "W" as const, t: tidy(t.utterance) })), questions: qs, source: { ...SGD_SOURCE, id: d.dialogue_id } });
  }
  return { items, used };
}

const LABEL = (slot: string) => cap(slot.replace(/^has_/, "").replace(/_/g, " "));
/** Nói câu 8–10 (nhìn bảng thông tin, trả lời khách) và Viết email đặt chỗ: bảng + câu hỏi + lời đáp đều lấy từ hội thoại thật. */
export function buildInfoTasks(ds: readonly SgdDialogue[], corpus: Corpus, limit: number, skip: ReadonlySet<string>): ExamTask[] {
  const info: ExamTask[] = [], mail: ExamTask[] = [];
  for (const d of shuffleBy(ds, "info", (x) => x.dialogue_id)) {
    if (skip.has(d.dialogue_id) || d.services.length !== 1) continue;
    const source = { ...SGD_SOURCE, id: d.dialogue_id };
    if (info.length < limit) {
      const asks: { q: string; a: string; slot: string; v: string }[] = [];
      d.turns.forEach((t, i) => {
        const x = acts(t), next = d.turns[i + 1];
        if (t.speaker !== "USER" || !next || x.length !== 1 || x[0]!.act !== "REQUEST") return;
        const y = acts(next);
        if (y.length !== 1 || y[0]!.act !== "INFORM" || y[0]!.slot !== x[0]!.slot) return;
        const q = tidy(t.utterance), a = tidy(next.utterance);
        if (q.endsWith("?") && words(q) >= 4 && isClean(q, corpus, 2) && isClean(a, corpus, 2) && !asks.some((z) => z.slot === x[0]!.slot)) asks.push({ q, a, slot: x[0]!.slot, v: y[0]!.values[0] ?? "" });
      });
      const rows = d.turns.flatMap((t) => t.frames.flatMap((f) => f.service_results ?? []));
      const row = rows.find((r) => asks.length >= 2 && asks.every((a) => r[a.slot] !== undefined && norm(r[a.slot]!) === norm(a.v)) || (asks.length >= 2 && asks.every((a) => r[a.slot] !== undefined) && rows.length === 1));
      if (row && asks.length >= 2) info.push({ id: `IN-${d.dialogue_id}`, kind: "INFO", prompt: "", facts: Object.entries(row).filter(([, v]) => v).map(([k, v]) => ({ label: LABEL(k), value: v === "True" ? "Yes" : v === "False" ? "No" : v })), asks: asks.slice(0, 3).map(({ q, a }) => ({ q, a })), samples: [], source });
    }
    if (mail.length < limit && ["Restaurants", "Hotels", "RentalCars", "Services", "Homes"].includes(d.services[0]!.split("_")[0]!)) {
      const last = [...d.turns].reverse().find((t) => t.speaker === "USER")!.frames[0]!.state?.slot_values ?? {};
      const facts = Object.entries(last).filter(([k]) => ["DATE", "TIME", "COUNT", "PLACE"].includes(classOf(k) ?? "") || /name$/.test(k)).map(([k, v]) => ({ label: LABEL(k), value: v[0]! }));
      const samples = d.turns.filter((t) => t.speaker === "USER" && acts(t).some((a) => a.act === "INFORM" || a.act === "INFORM_INTENT")).map((t) => tidy(t.utterance)).filter((u) => words(u) >= 7 && isClean(u, corpus, 2));
      if (facts.length >= 4 && samples.length >= 2) mail.push({ id: `EM-${d.dialogue_id}`, kind: "EMAIL", prompt: d.services[0]!.split("_")[0]!, facts: facts.slice(0, 6), samples: samples.slice(0, 4), source });
    }
    if (info.length >= limit && mail.length >= limit) break;
  }
  return [...info, ...mail];
}
