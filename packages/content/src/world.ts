/**
 * "Thế giới sống": từ vựng của đồ vật/hành động và kịch bản nói chuyện, dựng bằng luật từ nguồn do NGƯỜI viết (không AI):
 *  - nghĩa Việt + phiên âm: Wiktionary tiếng Việt; câu ví dụ và câu thoại: cặp Anh–Việt của Tatoeba; câu giao tiếp: sổ tay hội thoại Wikivoyage.
 * Bản thiết kế (content/world/plan.json) chỉ tham chiếu nguyên văn câu tiếng Anh; câu nào không có trong nguồn thì cảnh đó bị báo thiếu, không bịa.
 */
import type { Word } from "@lucy/schemas";
import { buildCloze } from "./drills";
import { findTarget } from "./inflect";
import { computeDistractors } from "./group";
import { meaningSegments, OPEN_BLOCKLIST, OPEN_WORD_SOURCE, pickMeaning, type WiktEntry } from "./open";
import { selectExamples } from "./sources";
import type { SentenceCandidate, WordRow } from "./types";

export interface WorldPlan {
  places: Record<string, string[]>;
  actions: string[];
  foods: string[];
  /** tính từ tả cảm giác của Lucy */
  feelings?: string[];
  /** từ → nghĩa phải chọn và loại từ. Nghĩa phải có thật: là một cụm trong Wiktionary, hoặc xuất hiện trong ≥ MIN_EVIDENCE bản dịch Tatoeba của câu chứa từ đó */
  hints: Record<string, { vi?: string; pos?: Word["pos"]; skip?: boolean }>;
  scenes: { id: string; place: string; npc: string; when?: string[]; turns: ["npc" | "you", string][] }[];
}
/** Nghĩa gợi ý không có trong Wiktionary chỉ được nhận khi có chừng này bản dịch của người dùng đúng cụm đó. */
export const MIN_EVIDENCE = 3;
const TATOEBA_MEANING = { type: "TATOEBA", license: "CC BY 2.0 FR", attribution: "Nghĩa: theo bản dịch của người đóng góp Tatoeba (tatoeba.org)" };

export interface Line { en: string; vi: string; src: string }
export interface SceneTurn extends Line { who: "npc" | "you" }
export interface WorldScene { id: string; place: string; npc: string; when: string[]; turns: SceneTurn[] }
export interface WorldBuild { words: (Word & { zone: string })[]; places: Record<string, string[]>; scenes: WorldScene[]; missing: { what: string; reason: string }[] }

export const PHRASEBOOK_SOURCE = { type: "WIKIVOYAGE", license: "CC BY-SA 4.0", attribution: "Vietnamese phrasebook — Wikivoyage contributors (en.wikivoyage.org)" };

/** Câu so khớp không phân biệt dấu nháy cong/thẳng và khoảng trắng thừa. */
export const lineKey = (s: string) => s.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

/** Sổ tay hội thoại: mỗi dòng `; English (chú thích) : Tiếng Việt (phiên âm)`. Bỏ dòng có chỗ trống hoặc chưa dịch. */
export function parsePhrasebook(wikitext: string): Line[] {
  const out: Line[] = [];
  for (const raw of wikitext.split("\n")) {
    const m = /^;\s*(.+?)\s*:\s*(.+)$/.exec(raw.replace(/<!--.*?-->/g, "").replace(/\{\{.*?\}\}/g, ""));
    if (!m) continue;
    const strip = (s: string) => s.replace(/\((?:[^()]|\([^()]*\))*\)/g, " ").replace(/'{2,}/g, "").replace(/\s+/g, " ").trim();
    const en = strip(m[1]!), vi = strip(m[2]!.split(/ {3,}|\bNote:|<br/i)[0]!);
    if (!en || !vi || /_{2,}|\.\.\.|\/|\[|\]/.test(en + vi) || lineKey(en) === lineKey(vi)) continue;
    if (!/[.?!]$/.test(en)) continue; // chỉ lấy câu, không lấy từ rời
    out.push({ en, vi, src: "WV" });
  }
  return out;
}

/** Nhiều người dịch cùng một câu: ưu tiên cách xưng hô trung tính "bạn/tôi", rồi bản dịch đứng trước. */
const register = (vi: string) => (/(^|\s)(mày|tao|ấy|tui|cậu|tớ|mình|em|anh|chị|ông|bà|cô|má|mẹ|con)(\s|[?.!,]|$)/i.test(vi) ? 1 : 0) + (/^[\p{Lu}"“]/u.test(vi) ? 0 : 2);
export function buildLines(sentences: readonly SentenceCandidate[], phrasebook: readonly Line[]): Map<string, Line> {
  const by = new Map<string, Line>();
  const add = (l: Line) => { const k = lineKey(l.en), had = by.get(k); if (!had || register(l.vi) < register(had.vi)) by.set(k, l); };
  for (const s of sentences) add({ en: s.en, vi: s.vi, src: `T${s.id}` });
  for (const p of phrasebook) if (!by.has(lineKey(p.en))) add(p);
  return by;
}

export const worldId = (word: string) => `W_${word.toUpperCase().replace(/[^A-Z]+/g, "_")}`;

/** Thêm vào danh sách chặn chung: rượu bia, trộm cắp… không hợp trong đời sống hằng ngày của Lucy. */
const BLOCK = [...OPEN_BLOCKLIST, "beer", "wine", "robbed", "stolen", "stole", "police", "prison", "terrorist", "beat", "horny", "genitals"];
/** Câu có tên riêng đứng sau câu không có: đọc tự nhiên hơn trong mọi hoàn cảnh. */
const NAMES = /\b(Tom|Mary|Sami|Layla|Yanni|Ziri|Mennad|Baya|John|Helen|Rima|Icarus|Taro|Ken|Jim|Bob)\b/;

export interface WorldInput {
  plan: WorldPlan;
  /** từ của phòng chủ đề (topics.json): vùng → từ */
  topics: Record<string, string[]>;
  entries: ReadonlyMap<string, WiktEntry[]>;
  /** mọi cặp câu Anh–Việt */
  sentences: readonly SentenceCandidate[];
  phrasebook: readonly Line[];
  emoji?: Record<string, string>;
}

export function buildWorld(inp: WorldInput): WorldBuild {
  const { plan } = inp, missing: WorldBuild["missing"] = [];
  const zoneOf = new Map<string, string>(), prefer = new Map<string, Word["pos"]>();
  const add = (w: string, zone: string, pos: Word["pos"]) => { if (!zoneOf.has(w)) zoneOf.set(w, zone); if (!prefer.has(w)) prefer.set(w, pos); };
  for (const [z, ws] of Object.entries(plan.places)) if (z !== "TOWN" && z !== "HOME") for (const w of ws) add(w, z, "noun");
  for (const z of ["HOME", "TOWN"]) for (const w of plan.places[z] ?? []) add(w, z, "noun");
  for (const w of plan.foods) add(w, "HOME", "noun");
  for (const w of plan.actions) if (!zoneOf.has(w)) add(w, "HOME", "verb");
  for (const w of plan.feelings ?? []) if (!zoneOf.has(w)) add(w, "HOME", "adj");
  for (const [z, ws] of Object.entries(inp.topics)) for (const w of ws) if (!zoneOf.has(w)) zoneOf.set(w, z);

  const byToken = new Map<string, SentenceCandidate[]>();
  for (const s of inp.sentences) for (const t of new Set(s.en.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g) ?? [])) { const a = byToken.get(t); if (a) a.push(s); else byToken.set(t, [s]); }
  const near = (word: string) => { const head = word.split(" ")[0]!, out = new Set<SentenceCandidate>(); for (const [t, list] of byToken) if (t.startsWith(head.slice(0, Math.max(2, head.length - 2))) && t.length <= head.length + 4) for (const s of list) out.add(s); return [...out]; };

  const rows: (WordRow & { ipa: string | null; examples: SentenceCandidate[]; from: Word["source"] })[] = [];
  for (const [word, zone] of zoneOf) {
    if (plan.hints[word]?.skip) continue;
    const hint = plan.hints[word], cands = near(word), planned = prefer.has(word);
    let best: { pos: Word["pos"]; meaning: string; score: number; ipa: string | null; ex: SentenceCandidate[]; from: Word["source"] } | null = null, hadMeaning = false;
    const says = (vi: string, m: string) => new RegExp(`(^|[^\\p{L}])${m}($|[^\\p{L}])`, "iu").test(vi.normalize("NFC"));
    const fits = (pos: Word["pos"]) => cands.filter((c) => findTarget(c.en, word, pos));
    const entries = [...(inp.entries.get(word) ?? [])];
    if (!entries.length) entries.push({ pos: hint?.pos ?? prefer.get(word) ?? "noun", glosses: [], ipa: null });
    for (const e of entries) {
      const pos = e.pos as Word["pos"], want = hint?.pos ?? prefer.get(word);
      if (want && pos !== want) continue;
      const segs = e.glosses.flatMap((g) => meaningSegments(g, word)), seen = hint?.vi ? fits(pos).filter((c) => says(c.vi, hint.vi!)).length : 0;
      const inWikt = !!hint?.vi && segs.includes(hint.vi);
      const m = hint?.vi ? (inWikt || seen >= MIN_EVIDENCE ? { meaning: hint.vi, score: 1e6 + seen } : null) : pickMeaning(e.glosses, word, fits(pos).map((c) => c.vi));
      if (!m) continue;
      hadMeaning = true;
      const pool = selectExamples(cands, word, pos, { blocklist: BLOCK, max: 200 });
      // câu mà bản dịch có đúng nghĩa đã chọn đứng trước: ví dụ minh họa đúng nghĩa đó
      const rank = (c: SentenceCandidate) => (says(c.vi, m.meaning) ? 0 : 2) + (NAMES.test(c.en) ? 1 : 0);
      const ex = pool.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
      if ((ex.length || planned) && (!best || m.score > best.score)) best = { pos, meaning: m.meaning, score: m.score, ipa: e.ipa ?? entries.find((x) => x.ipa)?.ipa ?? null, ex, from: hint?.vi && !inWikt ? TATOEBA_MEANING : OPEN_WORD_SOURCE };
    }
    if (!best) { missing.push({ what: word, reason: hadMeaning ? "không có câu ví dụ Anh–Việt 4–12 từ" : hint?.vi ? `không nguồn nào có nghĩa "${hint.vi}"` : "Wiktionary không có nghĩa dùng được" }); continue; }
    rows.push({ word, pos: best.pos, meaning_vi: best.meaning, zone, difficulty: 1, visual_hint: "", family: { noun: null, verb: null, adj: null, adv: null }, reply_group: null, line: rows.length + 2, ipa: best.ipa, examples: best.ex, from: best.from });
  }

  const meta = rows.map((r) => ({ word_id: worldId(r.word), word: r.word, pos: r.pos, zone: r.zone }));
  // từ không có câu ví dụ chỉ dùng để chạm và xem nghĩa, không vào kho ôn tập
  const usable = new Set(rows.filter((r) => r.examples.length).map((r) => worldId(r.word))), bankable = meta.filter((m) => usable.has(m.word_id));
  const words = rows.map((r): Word & { zone: string } => {
    const examples = r.examples.map((c, k) => ({ id: `ex${k + 1}`, en: c.en, vi: c.vi, tag: "LIFE" as const, audio_url: null, source: c.source }));
    const pool = [...meta].sort((a, b) => Number(b.zone === r.zone) - Number(a.zone === r.zone) || a.word.localeCompare(b.word));
    let cloze = null;
    for (const ex of examples) { cloze = buildCloze(r, ex, pool, "VOCAB"); if (cloze) break; }
    const emoji = inp.emoji?.[r.word];
    return {
      word_id: worldId(r.word), word: r.word, pos: r.pos, phonetic: r.ipa ? `/${r.ipa.replace(/^\/|\/$/g, "")}/` : null, meaning_vi: r.meaning_vi, source: r.from,
      audio: { url: null, tts: "BROWSER", source: null }, image: emoji ? { kind: "EMOJI", emoji } : { kind: "NONE" }, examples, drills: { cloze, reply: null }, word_family: null,
      distractor_ids: computeDistractors({ word_id: worldId(r.word), pos: r.pos, zone: r.zone }, bankable), visualizable: !!emoji, zone: r.zone,
    };
  });

  const have = new Set(words.map((w) => w.word));
  const lines = buildLines(inp.sentences, inp.phrasebook), scenes: WorldScene[] = [];
  for (const s of plan.scenes) {
    const turns = s.turns.map(([who, en]) => { const l = lines.get(lineKey(en)); if (!l) missing.push({ what: `${s.id}: ${en}`, reason: "câu không có trong nguồn" }); return l ? { who, ...l } : null; });
    if (turns.every((x): x is SceneTurn => !!x)) scenes.push({ id: s.id, place: s.place, npc: s.npc, when: s.when ?? [], turns });
  }
  const places = Object.fromEntries([...Object.entries(plan.places), ["ACTIONS", plan.actions], ["FOODS", plan.foods], ["FEELINGS", plan.feelings ?? []]].map(([k, ws]) => [k, (ws as string[]).filter((w) => have.has(w))]));
  return { words, places, scenes, missing };
}
