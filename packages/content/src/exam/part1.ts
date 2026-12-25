import type { ExamItem, ExamTask } from "@lucy/schemas";
import { Corpus, HEAVY, isClean, placeOptions, shuffleBy, words } from "./text";

export interface PhotoRow {
  id: number | string; file: string; captions: string[];
  /** loại vật người gắn nhãn xác nhận CÓ trong ảnh */
  objects: string[];
  license: string; attribution: string;
  /** toàn bộ lời kể về ảnh của người tả: vật nhắc ở đây không được dùng làm lý do "không có trong ảnh" */
  told: string;
  /** nguồn của lời tả */
  caption: { type: string; license: string; attribution: string };
}
export const NARRATIVES = { type: "NARRATIVES", license: "CC BY 4.0", attribution: "Lời tả ảnh: Localized Narratives — Pont-Tuset và cộng sự, Google Research; ảnh từ Open Images" };

/** Cách gọi khác của 80 loại vật trong bộ nhãn: câu nhắc tới một từ ở đây tức là nói có vật đó. */
const ALSO: Record<string, string[]> = {
  person: ["man", "woman", "boy", "girl", "people", "men", "women", "child", "children", "kid", "kids", "player", "guy", "lady", "baby", "crowd", "group", "skier", "surfer", "snowboarder", "skateboarder", "couple", "person", "persons", "batter", "chef", "rider", "someone"],
  bicycle: ["bike", "bikes"], car: ["vehicle", "vehicles", "traffic", "taxi"], motorcycle: ["motorbike", "motorcycles", "scooter", "bike", "bikes"], airplane: ["plane", "planes", "jet", "jets", "aircraft"], train: ["locomotive"], boat: ["ship", "ships", "sailboat", "canoe"],
  bird: ["seagull", "duck", "ducks", "pigeon", "geese", "parrot", "owl"], cat: ["kitten", "kitty"], dog: ["puppy"], cow: ["cattle", "bull", "calf"], bear: ["bears", "cub"], horse: ["pony"], sheep: ["lamb", "lambs"], handbag: ["purse", "bag", "bags"], backpack: ["bag", "bags"], suitcase: ["luggage", "bag", "bags"], "sports ball": ["ball", "balls", "soccer", "baseball", "tennis", "basketball"], skis: ["ski", "skiing", "skier"], snowboard: ["snowboarding"], skateboard: ["skateboarding", "skate"], surfboard: ["surfing", "surf"], "tennis racket": ["tennis", "racket", "racquet"], "baseball bat": ["baseball", "bat"], kite: ["kites"],
  "wine glass": ["wine", "glass", "glasses"], cup: ["cups", "mug", "coffee", "glass"], bowl: ["bowls"], sandwich: ["sandwiches", "burger"], cake: ["cakes", "cupcake", "cupcakes", "dessert"], donut: ["donuts", "doughnut", "doughnuts"], couch: ["sofa"], "potted plant": ["plant", "plants"], bed: ["bedroom"], "dining table": ["table", "tables", "desk"], tv: ["television", "monitor", "screen"], laptop: ["computer", "laptops"], keyboard: ["computer"], "cell phone": ["phone", "phones", "cellphone"], refrigerator: ["fridge"], oven: ["stove"], knife: ["knives"], book: ["bookshelf"], "teddy bear": ["teddy", "bear", "stuffed"], bench: ["benches"], chair: ["chairs", "seat"], "traffic light": ["traffic"], bus: ["buses"], sink: ["bathroom"],
};
const FORMS = new Map<string, Set<string>>();
const add = (w: string, o: string) => { const s = FORMS.get(w) ?? new Set<string>(); s.add(o); FORMS.set(w, s); };
const OBJECTS = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "tv", "laptop", "keyboard", "cell phone", "microwave", "oven", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "traffic light"];
for (const o of OBJECTS) { if (!o.includes(" ")) { add(o, o); add(`${o}s`, o); } for (const w of ALSO[o] ?? []) add(w, o); }
/** Mỗi mục là một từ trong câu cùng các loại vật mà từ đó có thể chỉ. */
export function mentioned(caption: string): { word: string; objects: Set<string> }[] {
  return (caption.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => (FORMS.has(w) ? [{ word: w, objects: FORMS.get(w)! }] : []));
}

/** Mở đầu kiểu kể chuyện của Localized Narratives, bỏ đi khi tách câu. */
const LEAD = /^(?:and (?:also )?)?(?:in (?:this|the) (?:image|picture|photo|photograph)|here|in this)\s*,?\s*/i;
const VERBS = "sitting|standing|holding|walking|riding|eating|playing|looking|talking|working|waiting|cooking|reading|carrying|cutting|using|driving|crossing|watching|running|cycling|performing|singing|dancing|flying|swimming|jumping|pushing|pulling|writing|serving|lying|climbing|posing|painting|repairing|sailing|floating|hanging|leaning|parked|placed|arranged|displayed|stacked";
const SCENE = new RegExp(`^((?:a|an|one|two|three|four|five|some|many|few|a few|several)\\s(?:[\\w-]+\\s){1,7}?)(?:(?:is|are)\\s)?((?:${VERBS})\\b.*)$`, "i");
/** Kết câu chỉ nói vị trí trong khung hình: không phải câu tả việc đang diễn ra. */
const FRAME = /\b(?:in|at|on|to|from) (?:the )?(?:front|back|foreground|background|image|picture|photo|middle|center|centre|left|right|top|bottom)(?: side)?\.$|\bin front\.$/i;
/** Lời kể tách thành từng câu trọn vẹn, chỉ bỏ cụm mở đầu "In this image". */
export function toldSentences(told: string): string[] {
  return [...new Set(told.split(/(?<=[.])\s+/).map((s) => s.trim().replace(LEAD, "")).filter((s) => /^[a-z].*\.$/i.test(s)).map((s) => s[0]!.toUpperCase() + s.slice(1)))];
}
/**
 * "In this image we can see a man sitting on a chair, …" → "A man is sitting on a chair."
 * Đổi máy móc: bỏ phần dẫn, thêm is/are trước động từ, cắt ở dấu phẩy đầu tiên. Từ ngữ giữ nguyên của người tả.
 */
export function sceneSentences(told: string): string[] {
  return [...new Set(told.split(/(?<=[.])\s+/).flatMap((s) => {
    const x = s.trim().replace(LEAD, "").replace(/\.$/, "").replace(/^(?:(?:I|we) (?:can )?(?:also )?see|there (?:is|are))\s+/i, "").split(/,| & | and (?=(?:we|I|there|he|she|they|behind|in|on|at|also|it|his|her|this|holding|wearing|smiling)\b)/)[0]!.trim();
    const m = SCENE.exec(x);
    if (!m || /\b(who|which|that|is|are|was|and|with|there)\b/i.test(m[1]!) || /\b(is|are|was|were|which|who)\b/i.test(m[2]!)) return [];
    const who = m[1]!.trim(), plural = !/^(a|an|one)\s/i.test(who) || /^a (few|group|couple|bunch|crowd|number)\b/i.test(who);
    if ((!plural && /people$/i.test(who)) || /^few\b/i.test(who)) return []; // sai số, hoặc "few people" (hầu như không có ai) trong khi ý người tả là "a few"
    const out = `${who[0]!.toUpperCase()}${who.slice(1)} ${plural ? "are" : "is"} ${m[2]!}.`;
    return FRAME.test(out) ? [] : [out];
  }))];
}
/** Câu tả ảnh dùng được cho đề: đủ dài để có nội dung, lời lẽ thông thường. */
export const usable = (c: string, corpus: Corpus) => words(c) >= 6 && words(c) <= 14 && !HEAVY.test(c) && !/\b(this|these|that|objects?|image|picture|here|persons|something|things?)\b/i.test(c) && isClean(c, corpus, 2, 1);
/** Câu "đang ngồi/đang đứng" quá nhiều trong lời tả: xếp sau để đề đa dạng động từ. */
const verbOf = (c: string) => c.toLowerCase().match(new RegExp(`\\b(${VERBS})\\b`))?.[1] ?? c;
const plain = (c: string) => (/\b(sitting|standing|parked)\b/.test(c) ? 1 : 0);

/**
 * Part 1: câu đúng = lời tả ảnh do người viết cho chính ảnh đó.
 * Câu sai = lời tả của ảnh khác có nhắc tới vật mà người gắn nhãn xác nhận KHÔNG có trong ảnh này (và không lời tả nào của ảnh này nhắc tới).
 */
export function buildPart1(rows: readonly PhotoRow[], corpus: Corpus, limit: number): { items: ExamItem[]; photos: PhotoRow[] } {
  const good = rows.map((r) => ({ r, full: r.captions.filter((c) => usable(c, corpus)) })).filter((x) => x.full.length && x.r.objects.some((o) => OBJECTS.includes(o)));
  // ảnh có người trước: đề thật phần lớn tả người, và nhiễu cũng tả người nên khó hơn
  const people = (x: (typeof good)[number]) => (x.r.objects.includes("person") ? 0 : 1);
  const items: ExamItem[] = [], photos: PhotoRow[] = [], used = new Map<string, number>(), count = new Map<string, number>(); // count: mỗi động từ tối đa 1/6 số câu, mỗi câu đúng tối đa 2 lần
  for (const { r, full } of shuffleBy(good, "p1", (x) => String(x.r.id)).sort((a, b) => people(a) - people(b) || plain(a.full[0]!) - plain(b.full[0]!))) {
    if (items.length >= limit) break;
    const has = new Set(r.objects), told = new Set(mentioned(`${r.told} ${r.captions.join(" ")}`).flatMap((m) => [...m.objects]));
    // đáp án không được nhắc vật mà nhãn không xác nhận
    const correct = full.find((c) => mentioned(c).length > 0 && (count.get(verbOf(c)) ?? 0) < limit / 6 && (count.get(c) ?? 0) < 2 && mentioned(c).every((m) => [...m.objects].some((o) => has.has(o))));
    if (!correct) continue;
    const wrong: { t: string; why: string }[] = [], topics = new Set<string>();
    for (const o of shuffleBy(good, `p1${r.id}`, (x) => String(x.r.id)).sort((x, y) => plain(x.full[0]!) - plain(y.full[0]!))) {
      if (wrong.length === 3) break;
      if (o.r.id === r.id) continue;
      const t = o.full[0]!, bad = mentioned(t).find((m) => ![...m.objects].some((x) => has.has(x) || told.has(x)));
      if (!bad || topics.has(verbOf(t)) || (used.get(t) ?? 0) >= 2) continue;
      // nhiễu gần giống: có người thì nhiễu cũng tả người
      if (has.has("person") && !mentioned(t).some((m) => m.objects.has("person"))) continue;
      topics.add(verbOf(t));
      wrong.push({ t, why: bad.objects.has("person") ? "Trong ảnh không có người." : `Trong ảnh không có “${bad.word}”.` });
    }
    if (wrong.length < 3) continue;
    for (const w of wrong) used.set(w.t, (used.get(w.t) ?? 0) + 1);
    const id = `P1-${r.id}`, p = placeOptions(id, correct, wrong), src = { type: "PHOTO", id: String(r.id), license: r.license, attribution: r.attribution };
    items.push({ id, part: 1, photo: { file: r.file, source: src }, questions: [{ q: null, ...p, note: `Câu này tả đúng ảnh. Người gắn nhãn xác nhận trong ảnh có: ${r.objects.filter((o) => OBJECTS.includes(o)).slice(0, 6).join(", ")}.` }], source: { ...r.caption, id: String(r.id) } });
    for (const k of [verbOf(correct), correct]) count.set(k, (count.get(k) ?? 0) + 1);
    photos.push(r);
  }
  return { items, photos };
}

const VERBISH = new Set(["sitting", "standing", "holding", "walking", "riding", "eating", "playing", "looking", "wearing", "talking", "working", "waiting", "cooking", "reading", "carrying", "cutting", "using", "driving", "crossing", "smiling", "watching", "running", "lying", "flying", "parked", "pushing", "pulling", "climbing", "jumping", "swimming"]);
/**
 * Nói và Viết theo ảnh: câu mẫu = lời kể của người tả ảnh.
 * Viết câu: hai từ bắt buộc (một vật, một động từ) lấy từ chính câu tả, mỗi từ không quá 1/5 số đề. Tả ảnh: cần ít nhất 3 câu mẫu và có người trong ảnh.
 */
export function buildPhotoTasks(rows: readonly PhotoRow[], corpus: Corpus, limit: number): { tasks: ExamTask[]; photos: PhotoRow[] } {
  const talk: ExamTask[] = [], write: ExamTask[] = [], photos: PhotoRow[] = [], count = new Map<string, number>(), few = (w: string) => (count.get(w) ?? 0) < Math.ceil(limit / 5);
  for (const r of shuffleBy(rows, "photo-task", (x) => String(x.id))) {
    if (talk.length >= limit && write.length >= limit) break;
    const photo = { file: r.file, source: { type: "PHOTO", id: String(r.id), license: r.license, attribution: r.attribution } }, source = { ...r.caption, id: String(r.id) };
    const scenes = r.captions.filter((c) => usable(c, corpus)), before = talk.length + write.length;
    const pick = write.length >= limit ? undefined : scenes.map((c) => ({ c, v: (c.toLowerCase().match(/[a-z]+/g) ?? []).find((w) => VERBISH.has(w)), n: mentioned(c).find((m) => !m.objects.has("person"))?.word })).find((x) => x.v && x.n && few(x.v) && few(x.n));
    if (pick) {
      write.push({ id: `PS-${r.id}`, kind: "PHOTO_SENTENCE", prompt: "", photo, words: [pick.n!, pick.v!], samples: [pick.c, ...scenes.filter((x) => x !== pick.c)].slice(0, 3), source });
      for (const w of [pick.n!, pick.v!]) count.set(w, (count.get(w) ?? 0) + 1);
    }
    if (talk.length < limit && r.objects.includes("person")) {
      const samples = toldSentences(r.told).filter((c) => words(c) >= 5 && words(c) <= 30 && !HEAVY.test(c) && isClean(c, corpus));
      if (samples.length >= 3) talk.push({ id: `PT-${r.id}`, kind: "PHOTO_TALK", prompt: "", photo, samples, source });
    }
    if (talk.length + write.length > before) photos.push(r);
  }
  return { tasks: [...talk, ...write], photos };
}
