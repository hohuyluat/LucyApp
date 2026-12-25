/**
 * Dựng kho luyện đề 7 Part + Nói/Viết từ dữ liệu mở (không AI):  pnpm --filter web exam:build [--no-photos]
 * Tải nguồn một lần vào content/.cache/exam; ghi src/content/exam.json và public/exam/*.webp. Cùng đầu vào → cùng đầu ra.
 */
import { execFileSync } from "node:child_process";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import {
  buildAnswerTasks, buildInfoTasks, buildListings, buildOpinionTasks, buildPart1, buildPart2, buildPart3, buildPart5, buildPart6, buildPhotoTasks, buildPress, buildReading, Corpus, fixCase, isClean, NARRATIVES, noticesOf, sceneSentences, parseCsv, parseCsvObjects, qaPairs, tidy, trialKey, Verbs, VerbNoun,
  type ArgumentRow, type GovPage, type Lexicon, type PhotoRow, type ReadingRow, type SgdDialogue, type StarcArticle, type Trial,
} from "@lucy/content";
import { ExamBankSchema, type ExamBank } from "@lucy/schemas";

setDefaultAutoSelectFamilyAttemptTimeout(3000); // mạng có IPv6 chập chờn: 250 ms mặc định là quá ngắn
const ROOT = resolve(import.meta.dirname, "../../.."), CACHE = join(ROOT, "content/.cache/exam"), OPEN = join(ROOT, "content/.cache/open");
const PHOTOS = resolve(import.meta.dirname, "../public/exam"), OUT = resolve(import.meta.dirname, "../src/content/exam.json");
const LIMIT = { part1: 120, part2: 400, part3: 200, part4: 160, press4: 90, press7: 90, part5: 1200, part6: 25, notice: 45, table: 130, read: 40, photo: 40, info: 40, answer: 80 };
const HF = "https://huggingface.co/datasets/ibm-research/argument_quality_ranking_30k/resolve/main/";
const FILES: Record<string, string> = {
  "belebele.zip": "https://dl.fbaipublicfiles.com/belebele/Belebele.zip",
  "sgd.zip": "https://codeload.github.com/google-research-datasets/dstc8-schema-guided-dialogue/zip/refs/heads/master",
  "onestop-qa.zip": "https://codeload.github.com/berzak/onestop-qa/zip/refs/heads/master",
  "arg_train.csv": `${HF}train.csv`, "arg_dev.csv": `${HF}dev.csv`, "arg_test.csv": `${HF}test.csv`,
};
const WIKT = "https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz";

async function download(url: string, to: string) {
  if (existsSync(to)) return;
  console.log(`↓ ${url}`);
  const r = await fetch(url, { headers: { "user-agent": "lucy-content-builder/1.0" } });
  if (!r.ok || !r.body) throw new Error(`Tải thất bại (${r.status}): ${url}`);
  await pipeline(Readable.fromWeb(r.body as never), createWriteStream(`${to}.part`));
  renameSync(`${to}.part`, to);
}
const MAX = 1024 * 1024 * 1024;
const unzip = (zip: string, name: string) => execFileSync("unzip", ["-p", join(CACHE, zip), name], { maxBuffer: MAX }).toString("utf8");
const names = (zip: string) => execFileSync("unzip", ["-Z1", join(CACHE, zip)], { maxBuffer: MAX }).toString("utf8").split("\n");
const bz = (name: string) => execFileSync("bzip2", ["-dc", join(OPEN, name)], { maxBuffer: MAX }).toString("utf8").split("\n");

export interface WiktRow { w: string; n: number; pos: string[]; ipa: string | null; vi: [string, string, string][]; form_of: [string, string][] }
/** Rút gọn Wiktionary tiếng Anh (534 MB nén) còn các từ hay gặp: loại từ, phiên âm, bản dịch tiếng Việt do người viết. */
export async function loadWikt(corpus: Corpus): Promise<Map<string, WiktRow>> {
  const small = join(CACHE, "enwikt.jsonl"), out = new Map<string, WiktRow>();
  if (existsSync(small)) { for (const l of readFileSync(small, "utf8").split("\n")) if (l) { const r = JSON.parse(l) as WiktRow; out.set(r.w, r); } return out; }
  const big = join(CACHE, "enwiktionary.jsonl.gz");
  await download(WIKT, big);
  type Tr = { lang_code?: string; code?: string; word?: string; sense?: string };
  for await (const l of createInterface({ input: createReadStream(big).pipe(createGunzip()), crlfDelay: Infinity })) {
    const e = JSON.parse(l) as { word?: string; pos?: string; sounds?: { ipa?: string }[]; translations?: Tr[]; senses?: { translations?: Tr[]; form_of?: { word: string }[] }[] };
    const w = e.word ?? "";
    if (w !== w.toLowerCase() || corpus.n(w) < 5 || !e.pos) continue;
    const r = out.get(w) ?? { w, n: corpus.n(w), pos: [], ipa: null, vi: [], form_of: [] };
    if (!r.pos.includes(e.pos)) r.pos.push(e.pos);
    r.ipa ??= e.sounds?.find((s) => s.ipa?.startsWith("/"))?.ipa ?? null;
    for (const t of [...(e.translations ?? []), ...(e.senses ?? []).flatMap((s) => s.translations ?? [])]) if ((t.lang_code ?? t.code) === "vi" && t.word) r.vi.push([e.pos, t.sense ?? "", t.word]);
    for (const s of e.senses ?? []) for (const f of s.form_of ?? []) r.form_of.push([e.pos, f.word]);
    out.set(w, r);
  }
  writeFileSync(small, [...out.values()].map((r) => JSON.stringify(r)).join("\n"));
  return out;
}
/** Kho câu Tatoeba: mọi câu tiếng Anh + các cặp Anh–Việt. */
export function loadSentences() {
  const eng = bz("eng_sentences.tsv.bz2").map((l) => l.split("\t")), en = new Map(eng.map((c) => [c[0]!, c[2] ?? ""])), vi = new Map(bz("vie_sentences.tsv.bz2").map((l) => { const c = l.split("\t"); return [c[0]!, c[2] ?? ""]; }));
  const pairs = new Map<string, { id: string; en: string; vi: string }>();
  for (const l of bz("eng-vie_links.tsv.bz2")) { const [a, b] = l.trim().split("\t"); if (a && b && !pairs.has(a) && en.get(a) && vi.get(b)) pairs.set(a, { id: a, en: en.get(a)!, vi: vi.get(b)! }); }
  return { lines: [...en.values()], pairs: [...pairs.values()], sentences: [...en].map(([id, en]) => ({ id, en })) };
}

/** Nhóm chủ đề của GOV.UK dùng cho Part 6: việc làm, tuyển dụng, kinh doanh, đi lại, xe cộ, nhà ở. */
const GOV_GROUPS: Record<string, string[]> = {
  working: ["finding-job", "time-off", "redundancies-dismissals", "contract-working-hours", "tax-minimum-wage", "rights-trade-unions", "workplace-personal-pensions"],
  "employing-people": ["contracts", "dismissals-redundancies", "health-safety", "payroll", "recruiting-hiring", "time-off"],
  business: ["start-your-business", "employ-people", "keep-your-business-running", "grow-your-business", "food-hospitality-retail", "commercial-transport-logistics", "professional-financial-services", "construction-property-management"],
  abroad: ["passports", "travel-abroad", "living-abroad"], driving: ["driving-licences", "vehicle-tax-mot-insurance", "buy-sell-scrap-vehicle", "parking-public-transport-environment", "learning-to-drive"],
  "housing-local-services": ["renting-property", "buying-owning-property", "landlords", "household-energy", "recycling-rubbish", "council-tax"],
};
/** Trang hướng dẫn GOV.UK qua API công khai (Open Government Licence v3.0 cho phép dùng lại, phải ghi nguồn). Bốn trang mỗi lượt, tải một lần rồi giữ lại. */
async function govPages(): Promise<GovPage[]> {
  const to = join(CACHE, "govuk.jsonl"), api = "https://www.gov.uk/api";
  const get = async <T>(u: string): Promise<T> => { const r = await fetch(u, { headers: { "user-agent": "lucy-content-builder/1.0" } }); if (!r.ok) throw new Error(`Tải thất bại (${r.status}): ${u}`); return (await r.json()) as T; };
  if (!existsSync(to)) {
    const seen = new Map<string, string>(), out: GovPage[] = [];
    console.log("↓ GOV.UK (khoảng 2 phút)");
    for (const [group, subs] of Object.entries(GOV_GROUPS)) for (const s of subs) for (const x of (await get<{ results: { link: string; format: string }[] }>(`${api}/search.json?filter_mainstream_browse_pages=${group}/${s}&count=200&fields=link,format`)).results) if (["guide", "answer"].includes(x.format) && !seen.has(x.link)) seen.set(x.link, group);
    const all = [...seen];
    for (let i = 0; i < all.length; i += 4) {
      out.push(...(await Promise.all(all.slice(i, i + 4).map(async ([path, group]): Promise<GovPage> => {
        const d = await get<{ title: string; details: { body?: string; parts?: { title: string; body: string }[] } }>(`${api}/content${path}`);
        return { path, title: d.title, group, parts: d.details.parts?.map((x) => ({ title: x.title.trim(), html: x.body })) ?? [{ title: "", html: d.details.body ?? "" }] };
      }))));
      await new Promise((r) => setTimeout(r, 250));
    }
    writeFileSync(to, out.map((x) => JSON.stringify(x)).join("\n"));
  }
  return readFileSync(to, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as GovPage);
}
/** OneStopQA: bài báo ba trình độ + kết quả người thật làm thử từng câu (qa: chọn đáp án; judge: câu có đúng một đáp án không). */
function onestop(): { articles: StarcArticle[]; trial: Map<string, Trial> } {
  const top = "onestop-qa-master", inner = join(CACHE, "onestop_qa.zip"), trial = new Map<string, Trial>();
  writeFileSync(inner, execFileSync("unzip", ["-p", join(CACHE, "onestop-qa.zip"), `${top}/annotations/onestop_qa.zip`], { maxBuffer: MAX }));
  const file = names("onestop_qa.zip").find((n) => /(^|\/)onestop_qa\.json$/.test(n) && !n.startsWith("__MACOSX"))!;
  for (const f of ["qa", "judge"]) for (const { data: r } of parseCsvObjects(unzip("onestop-qa.zip", `${top}/human_experiments/prolific/${f}.tsv`), "\t").records) {
    if (r.source !== "Onestop") continue;
    const k = trialKey(r.question!), t = trial.get(k) ?? { right: 0, total: 0, options: r.options!.split("|") };
    t.total++; if (/^0(\.0)?$/.test(r.answer_response!) && (f === "qa" || r.number_of_answers_response === "1")) t.right++;
    trial.set(k, t);
  }
  return { articles: (JSON.parse(unzip("onestop_qa.zip", file)) as { data: StarcArticle[] }).data, trial };
}

type Row = PhotoRow & { url: string };
const OI = "https://storage.googleapis.com/";
const OI_FILES: Record<string, string> = {
  "open_images_validation_captions.jsonl": `${OI}localized-narratives/annotations/open_images_validation_captions.jsonl`,
  "validation-images-with-rotation.csv": `${OI}openimages/2018_04/validation/validation-images-with-rotation.csv`,
  "validation-annotations-bbox.csv": `${OI}openimages/v5/validation-annotations-bbox.csv`,
  "class-descriptions-boxable.csv": `${OI}openimages/v5/class-descriptions-boxable.csv`,
};
/** Tên lớp của Open Images → tên vật dùng chung trong part1.ts. Lớp không có ở đây thì giữ nguyên chữ thường. */
const OI_NAME: Record<string, string> = {
  man: "person", woman: "person", boy: "person", girl: "person", table: "dining table", desk: "dining table", "coffee table": "dining table", "kitchen & dining room table": "dining table", "mobile phone": "cell phone", television: "tv", "computer monitor": "tv", "computer keyboard": "keyboard", "coffee cup": "cup", mug: "cup",
  football: "sports ball", ball: "sports ball", "tennis ball": "sports ball", hamburger: "sandwich", houseplant: "potted plant", flowerpot: "potted plant", ski: "skis", "gas stove": "oven", "luggage and bags": "suitcase", "studio couch": "couch", "sofa bed": "couch", taxi: "car", limousine: "car", van: "car", drink: "cup", doughnut: "donut", canoe: "boat", duck: "bird", goose: "bird", bull: "cow", cattle: "cow", bookcase: "book", "land vehicle": "car", vehicle: "car",
};
/** Ảnh có lớp này thì không dùng (không hợp với người học mọi lứa tuổi). */
const OI_SKIP = new Set(["swimwear", "brassiere", "bikini", "weapon", "rifle", "handgun", "shotgun", "missile", "tank", "toilet", "bidet", "human body"]);
/** Ảnh Open Images: file tải về có sẵn tên tác giả và giấy phép, lời tả do người viết (Localized Narratives). */
async function openImages(): Promise<Row[]> {
  const dir = join(CACHE, "oi"), rd = (f: string) => readFileSync(join(dir, f), "utf8");
  mkdirSync(dir, { recursive: true });
  for (const [f, u] of Object.entries(OI_FILES)) await download(u, join(dir, f));
  const names = new Map(parseCsv(rd("class-descriptions-boxable.csv")).map((r) => [r[0]!, r[1]!.toLowerCase()])), objects = new Map<string, Map<string, number>>(), skip = new Set<string>();
  for (const l of rd("validation-annotations-bbox.csv").split("\n").slice(1)) {
    const c = l.split(","), raw = names.get(c[2] ?? "");
    if (!raw) continue;
    if (OI_SKIP.has(raw) || c[11] === "1") skip.add(c[0]!); // c[11] = tranh vẽ, không phải ảnh chụp
    const o = OI_NAME[raw] ?? (raw.startsWith("human ") ? "person" : raw), m = objects.get(c[0]!) ?? new Map<string, number>();
    m.set(o, (m.get(o) ?? 0) + 1); objects.set(c[0]!, m);
  }
  const told = new Map<string, string>();
  for (const l of rd("open_images_validation_captions.jsonl").split("\n")) if (l) { const r = JSON.parse(l) as { image_id: string; caption: string }; told.set(r.image_id, `${told.get(r.image_id) ?? ""} ${r.caption}`.trim()); }
  return parseCsvObjects(rd("validation-images-with-rotation.csv")).records.flatMap(({ data: r }): Row[] => {
    const id = r.ImageID!, o = objects.get(id), t = told.get(id), author = r.Author?.replace(/\s+/g, " ").trim();
    if (!o || !t || skip.has(id) || !author || (r.Rotation && Number(r.Rotation) !== 0) || !r.License?.includes("creativecommons.org/licenses/by/2.0")) return [];
    return [{ id, file: `/exam/${id}.webp`, captions: sceneSentences(t), told: t, caption: NARRATIVES, objects: [...o].sort((x, y) => y[1] - x[1]).map(([k]) => k), license: "CC BY 2.0", attribution: `Ảnh: ${author} trên Flickr (${r.OriginalLandingURL!.replace(/^https?:\/\/(www\.)?/, "")}), đã thu nhỏ`, url: `https://open-images-dataset.s3.amazonaws.com/validation/${id}.jpg` }];
  });
}
async function savePhotos(rows: { file: string; url: string }[]) {
  mkdirSync(PHOTOS, { recursive: true });
  const raw = join(CACHE, "photos"); mkdirSync(raw, { recursive: true });
  for (let i = 0; i < rows.length; i += 8) await Promise.all(rows.slice(i, i + 8).map(async (r) => {
    const name = r.file.split("/").pop()!.replace(".webp", ".jpg"), src = join(raw, name), to = join(PHOTOS, name.replace(".jpg", ".webp"));
    await download(r.url, src);
    if (!existsSync(to)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", src, "-vf", "scale='min(640,iw)':-2", "-quality", "72", "-map_metadata", "-1", to]);
  }));
  const keep = new Set(rows.map((r) => r.file.split("/").pop()!));
  for (const f of readdirSync(PHOTOS)) if (f.endsWith(".webp") && !keep.has(f)) rmSync(join(PHOTOS, f));
}

async function main() {
  mkdirSync(CACHE, { recursive: true }); mkdirSync(dirname(OUT), { recursive: true });
  for (const [f, u] of Object.entries(FILES)) await download(u, join(CACHE, f));
  if (!existsSync(join(OPEN, "eng_sentences.tsv.bz2"))) throw new Error("Thiếu kho câu Tatoeba: chạy `pnpm --filter web content import-open --dry-run` trước");
  const { lines, pairs, sentences } = loadSentences();
  const corpus = new Corpus(lines), wikt = await loadWikt(corpus);
  const lex: Lexicon = new Map([...wikt].map(([w, r]) => [w, new Set(r.pos)]));
  const verbs = new Verbs(lex, corpus, [...wikt.values()].filter((r) => r.n >= 100 && !r.form_of.some(([p]) => p === "verb")).map((r) => r.w)), vn = new VerbNoun(lines, verbs, lex);
  console.log(`Kho câu: ${lines.length}; cặp Anh–Việt: ${pairs.length}; từ điển: ${wikt.size}; động từ: ${verbs.base.size}`);

  // câu tiếng Anh có từ trong danh sách TOEIC: gần văn cảnh công việc hơn, dùng thêm cho Part 5
  const tsl = new Set(parseCsv(readFileSync(join(OPEN, "tsl.csv"), "utf8")).slice(1).map((r) => (r[0] ?? "").trim().toLowerCase())), haveVi = new Set(pairs.map((x) => x.id));
  const business = sentences.filter((x) => x.en.length > 45 && x.en.length < 120 && !haveVi.has(x.id) && new Set((x.en.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => tsl.has(w))).size >= 1);
  console.log(`Câu văn cảnh công việc: ${business.length}`);
  const files = names("sgd.zip"), raw: SgdDialogue[] = [], intents = new Map<string, string>();
  for (const f of files) {
    if (/\/(train|dev|test)\/dialogues_\d+\.json$/.test(f)) raw.push(...(JSON.parse(unzip("sgd.zip", f)) as SgdDialogue[]).map((d) => ({ ...d, dialogue_id: `${/\/(train|dev|test)\//.exec(f)![1]}_${d.dialogue_id}` })));
    if (/\/(train|dev|test)\/schema\.json$/.test(f)) for (const s of JSON.parse(unzip("sgd.zip", f)) as { service_name: string; intents: { name: string; description: string }[] }[]) for (const i of s.intents) intents.set(`${s.service_name}.${i.name}`, i.description);
  }
  const bel = names("belebele.zip"), jl = (l: string) => unzip("belebele.zip", bel.find((n) => n.endsWith(`${l}.jsonl`))!).split("\n").filter(Boolean).map((x) => JSON.parse(x) as Record<string, string>);
  const vi = new Map(jl("vie_Latn").map((r) => [`${r.link}|${r.question_number}|${r.correct_answer_num}`, r])), dupe = new Set<string>();
  const reading: ReadingRow[] = jl("eng_Latn").flatMap((r) => {
    const k = `${r.link}|${r.question_number}|${r.correct_answer_num}`, v = vi.get(k), o = (x: Record<string, string>) => [1, 2, 3, 4].map((i) => x[`mc_answer${i}`]!.trim());
    if (!v || dupe.has(k)) return [];
    dupe.add(k);
    return [{ link: r.link!, passage: r.flores_passage!, passage_vi: v.flores_passage!, question: r.question!, question_vi: v.question!, options: o(r), options_vi: o(v), answer: Number(r.correct_answer_num) - 1 }];
  });
  const args: ArgumentRow[] = ["train", "dev", "test"].flatMap((s) => parseCsvObjects(readFileSync(join(CACHE, `arg_${s}.csv`), "utf8")).records.map((r) => ({ topic: r.data.topic!, argument: r.data.argument!, pro: r.data.stance_WA === "1", quality: Number(r.data.WA) })));

  const rows = await openImages();
  console.log(`Ảnh có lời tả, nhãn và tên tác giả: ${rows.length}`);
  const p1 = buildPart1(rows, corpus, LIMIT.part1), taken = new Set(p1.photos.map((p) => p.id)), ph = buildPhotoTasks(rows.filter((r) => !taken.has(r.id)), corpus, LIMIT.photo);
  const p5 = buildPart5([...pairs, ...business], lex, verbs, vn, corpus, LIMIT.part5);
  const os = onestop(), press = buildPress(os.articles, os.trial, corpus, { part4: LIMIT.press4, part7: LIMIT.press7 }), notices = (await govPages()).flatMap(noticesOf);
  const letters = buildPart6(notices, lex, verbs, corpus, LIMIT.notice), tables = buildListings(raw, LIMIT.table);
  console.log(`Bài báo: ${press.length} bộ (${os.trial.size} câu có người làm thử); thông báo: ${notices.length} đoạn → ${letters.length} bộ; bảng biểu: ${tables.length}`);
  const rd = buildReading(reading, lex, verbs, corpus, { part4: LIMIT.part4, part6: LIMIT.part6, read: LIMIT.read });
  // còn lại là hội thoại: thêm cách nói của chính bộ hội thoại (cặp từ gặp ≥ 4 lần ở các câu khác nhau mới tính là đúng)
  const answers = buildAnswerTasks(pairs, (s) => isClean(s, corpus, 3, 0), LIMIT.answer);
  // người gõ hội thoại hay quên viết hoa tên riêng: sửa theo kho câu trước khi dựng đề
  const say = (s: string) => fixCase(s.replace(/o"clock/g, "o'clock"), corpus), dialogues = raw.map((d): SgdDialogue => ({ ...d, turns: d.turns.map((t) => ({ ...t, utterance: say(tidy(t.utterance)), frames: t.frames.map((f) => ({ ...f, actions: f.actions.map((a) => ({ ...a, values: a.values.map(say) })), ...(f.state ? { state: { ...f.state, slot_values: Object.fromEntries(Object.entries(f.state.slot_values).map(([k, v]) => [k, v.map(say)])) } } : {}) })) })) }));
  corpus.add(new Set(dialogues.flatMap((d) => d.turns.map((t) => t.utterance))), false);
  const p3 = buildPart3(dialogues, intents, corpus, LIMIT.part3);
  const p2 = buildPart2(qaPairs(dialogues.filter((d) => !p3.used.has(d.dialogue_id)), corpus), LIMIT.part2);
  const bank: ExamBank = ExamBankSchema.parse({
    items: [...p1.items, ...p2, ...p3.items, ...rd.items, ...press, ...letters, ...tables, ...p5].sort((a, b) => a.part - b.part || a.id.localeCompare(b.id)),
    tasks: [...rd.read, ...ph.tasks, ...answers, ...buildInfoTasks(dialogues, corpus, LIMIT.info, p3.used), ...buildOpinionTasks(args)],
  });
  if (!process.argv.includes("--no-photos")) await savePhotos(rows.filter((r) => taken.has(r.id) || ph.photos.some((p) => p.id === r.id)));
  writeFileSync(OUT, JSON.stringify(bank));
  const count = (xs: { k: string | number; n: number }[]) => xs.reduce<Record<string, string>>((m, x) => { const [i, q] = (m[x.k] ?? "0/0").split("/").map(Number); m[x.k] = `${i! + 1}/${q! + x.n}`; return m; }, {});
  console.log("Part: bộ câu/số câu", count(bank.items.map((i) => ({ k: i.part, n: i.questions.length }))), "\nNói–Viết", count(bank.tasks.map((t) => ({ k: t.kind, n: 1 }))));
}
if (process.argv[1]?.endsWith("exam-build.ts")) main().catch((e) => { console.error(e); process.exit(1); });
