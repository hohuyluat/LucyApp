/**
 * Dựng từ vựng từ NGUỒN MỞ bằng luật thuần (không AI):
 *  - danh sách từ TSL (TOEIC) + NGSL — CC BY-SA 4.0
 *  - nghĩa Việt + phiên âm từ Wiktionary tiếng Việt (bản trích kaikki.org) — CC BY-SA
 *  - câu ví dụ Anh–Việt từ Tatoeba — CC BY 2.0 FR
 */
import { findTarget } from "./inflect";
import { selectExamples, TatoebaFileSource } from "./sources";
import type { DictEntry, DictionarySource, WordRow } from "./types";

export const OPEN_ZONE = "TOEIC";
export const OPEN_WORD_SOURCE = {
  type: "WIKTIONARY",
  license: "CC BY-SA 4.0",
  attribution: "Nghĩa: Wiktionary tiếng Việt (vi.wiktionary.org, qua kaikki.org); danh sách từ: TSL/NGSL — Browne, C. & Culligan, B. (newgeneralservicelist.com)",
};

/** Bỏ qua các từ NGSL đứng đầu: gần như toàn từ chức năng (the, be, and…). */
const NGSL_SKIP = 150;
/** Câu ví dụ chứa các từ này không hợp với người học mọi lứa tuổi. */
export const OPEN_BLOCKLIST = ["kill", "killed", "kills", "murder", "murdered", "suicide", "sex", "sexual", "rape", "raped", "drug", "drugs", "drunk", "damn", "hell", "stupid", "idiot", "shit", "fuck", "die", "died", "dead", "death", "gun", "shot", "blood", "naked", "bomb"];

const POS_OK = new Set(["noun", "verb", "adj", "adv"]);
/** Nhãn nghĩa hiếm/chuyên ngành: chỉ dùng khi không còn nghĩa nào khác. */
const MARKED = /\((?:[^)]*)(từ cổ|từ hiếm|thơ ca|hàng hải|pháp lý|tiếng lóng|thông tục|thực vật|động vật|y học|toán|vật lý|hoá|quân sự|tôn giáo|sử học)[^)]*\)/i;
const NOT_A_MEANING = /^(xem|số nhiều|quá khứ|phân từ|động tính từ|như|viết tắt|dạng|ngôi|cách viết|so sánh|cấp)(\s|$)/;

export interface WiktEntry { pos: string; glosses: string[]; ipa: string | null }
interface RawEntry { word?: string; lang_code?: string; pos?: string; senses?: { glosses?: string[] }[]; sounds?: { ipa?: string }[] }

/** Một dòng JSONL của kaikki → mục từ tiếng Anh dùng được (hoặc null). */
export function parseWiktLine(line: string, want: ReadonlySet<string>): { word: string; entry: WiktEntry } | null {
  if (!line.includes('"en"')) return null;
  let e: RawEntry;
  try { e = JSON.parse(line) as RawEntry; } catch { return null; }
  const word = (e.word ?? "").toLowerCase();
  if (e.lang_code !== "en" || !want.has(word) || !e.pos || !POS_OK.has(e.pos)) return null;
  const glosses = (e.senses ?? []).flatMap((s) => s.glosses ?? []).filter(Boolean);
  const ipa = e.sounds?.find((s) => s.ipa)?.ipa ?? null;
  return glosses.length ? { word, entry: { pos: e.pos, glosses, ipa } } : null;
}

const normalize = (s: string) => ` ${s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Tách một định nghĩa thành các cụm nghĩa ngắn, bỏ chú thích trong ngoặc. */
export function meaningSegments(gloss: string, word: string): string[] {
  return gloss
    .normalize("NFC")
    .replace(/\([^()]*\)/g, " ")
    .replace(/^[^()]*\)/, " ") // ngoặc đóng lẻ ở đầu: "+ in, at) đi nghỉ"
    .replace(/\([^)]*$/, " ")
    .split(/[;,:]|\.(?:\s|$)/)
    .map((s) => s.replace(/\s+/g, " ").trim().replace(/^[-–+•]\s*/, ""))
    .map((s) => (s ? s[0]!.toLowerCase() + s.slice(1) : s))
    .filter((s) => s.length >= 2 && s.length <= 32 && s.split(" ").length <= 5 && /^[\p{L} -]+$/u.test(s) && !NOT_A_MEANING.test(s) && !normalize(s).includes(normalize(word)));
}

/**
 * Chọn nghĩa thông dụng nhất: cụm xuất hiện nhiều nhất trong bản dịch Việt của các câu chứa từ đó.
 * Không có bằng chứng → nghĩa đầu tiên không mang nhãn hiếm/chuyên ngành.
 */
export function pickMeaning(glosses: readonly string[], word: string, viSentences: readonly string[]): { meaning: string; score: number } | null {
  const hay = viSentences.map(normalize);
  const cands = glosses.flatMap((g, i) => meaningSegments(g, word).map((meaning, j) => ({ meaning, rank: (MARKED.test(g) ? 10_000 : 0) + i * 100 + j })));
  if (!cands.length) return null;
  const scored = cands.map((c) => ({ ...c, score: hay.filter((h) => h.includes(normalize(c.meaning))).length }));
  scored.sort((a, b) => b.score - a.score || a.rank - b.rank);
  return { meaning: scored[0]!.meaning, score: scored[0]!.score };
}

const difficultyOf = (list: "TSL" | "NGSL", idx: number, total: number) => (list === "NGSL" ? (idx < 1000 ? 1 : 2) : 3 + Math.min(2, Math.floor((idx * 3) / total)));

export interface OpenInput {
  tsl: readonly string[];
  ngsl: readonly string[];
  entries: ReadonlyMap<string, WiktEntry[]>;
  /** TSV Tatoeba: `id\tlang\ttext` (eng + vie) và `engId\tvieId` */
  sentencesTsv: string;
  linksTsv: string;
  /** từ đã có trong kho → bỏ qua */
  existing?: ReadonlySet<string>;
  limit?: number;
  /** nghĩa phải xuất hiện trong ít nhất chừng này câu dịch của người; thiếu thì bỏ từ (mặc định 0 = chấp nhận nghĩa đầu tiên của từ điển) */
  minEvidence?: number;
}
export interface OpenResult { rows: WordRow[]; sentences: TatoebaFileSource; dictionary: DictionarySource; skipped: { existing: number; no_meaning: number; no_example: number } }

export function buildOpenRows(inp: OpenInput): OpenResult {
  const sentences = new TatoebaFileSource(inp.sentencesTsv, inp.linksTsv);
  const skipped = { existing: 0, no_meaning: 0, no_example: 0 };
  const rows: WordRow[] = [];
  const dict = new Map<string, DictEntry>();
  const seen = new Set<string>();
  // TSL trước để khi giới hạn số từ vẫn ưu tiên từ TOEIC
  const all = [
    ...inp.tsl.map((w, i) => ({ w, list: "TSL" as const, i })),
    ...inp.ngsl.map((w, i) => ({ w, list: "NGSL" as const, i })).filter((x) => x.i >= NGSL_SKIP),
  ];
  for (const { w, list, i } of all) {
    if (inp.limit && rows.length >= inp.limit) break;
    const word = w.trim().toLowerCase();
    if (!/^[a-z][a-z-]{2,}$/.test(word) || seen.has(word)) continue;
    seen.add(word);
    if (inp.existing?.has(word)) { skipped.existing++; continue; }
    const cands = sentences.find(word);
    let best: { pos: WordRow["pos"]; meaning: string; score: number; ipa: string | null } | null = null;
    let hadMeaning = false;
    for (const e of inp.entries.get(word) ?? []) {
      const pos = e.pos as WordRow["pos"];
      const vi = cands.filter((c) => findTarget(c.en, word, pos) !== null).map((c) => c.vi);
      const m = pickMeaning(e.glosses, word, vi);
      if (!m || m.score < (inp.minEvidence ?? 0)) continue;
      hadMeaning = true;
      if (!selectExamples(cands, word, pos, { blocklist: OPEN_BLOCKLIST }).length) continue;
      if (!best || m.score > best.score) best = { pos, meaning: m.meaning, score: m.score, ipa: e.ipa };
    }
    if (!best) { skipped[hadMeaning ? "no_example" : "no_meaning"]++; continue; }
    rows.push({ word, pos: best.pos, meaning_vi: best.meaning, zone: OPEN_ZONE, difficulty: difficultyOf(list, i, inp.tsl.length), visual_hint: "", family: { noun: null, verb: null, adj: null, adv: null }, reply_group: null, line: rows.length + 2 });
    if (best.ipa) dict.set(word, { phonetic: `/${best.ipa.replace(/^\/|\/$/g, "")}/`, audio_url: null, definition_en: null, source: OPEN_WORD_SOURCE, audio_source: null });
  }
  return { rows, sentences, dictionary: { name: "viwiktionary", lookup: async (w) => dict.get(w.toLowerCase()) ?? null }, skipped };
}
