import type { Word } from "@lucy/schemas";
import { tokenize } from "./inflect";

export interface GrammarRule { id: string; test: (ctx: Ctx) => boolean; note: (ctx: Ctx) => string }
export interface Ctx { prev: string | null; prev2: string | null; next: string | null; pos: Word["pos"]; atStart: boolean; atEnd: boolean }

const ARTICLES = ["the", "a", "an"];
const MODALS = ["will", "would", "can", "could", "should", "may", "might", "must", "shall"];
const BE = ["am", "is", "are", "was", "were", "be", "been", "being"];
const HAVE = ["have", "has", "had"];
const POSSESSIVE = ["my", "your", "his", "her", "our", "their", "its"];
const DEGREE = ["very", "quite", "really", "too", "so", "extremely", "fairly"];
const PREPS = ["in", "on", "at", "of", "for", "with", "by", "from", "about", "after", "before", "without", "during"];
const CONJ = ["and", "or", "but"];

/** ≥ 12 luật (US-2.11 #2). Thứ tự = ưu tiên. */
export const GRAMMAR_RULES: GrammarRule[] = [
  { id: "article", test: (c) => !!c.prev && ARTICLES.includes(c.prev), note: (c) => `Sau mạo từ '${c.prev}' cần một danh từ (hoặc tính từ đứng trước danh từ).` },
  { id: "possessive", test: (c) => !!c.prev && POSSESSIVE.includes(c.prev), note: (c) => `Sau tính từ sở hữu '${c.prev}' cần một danh từ (có thể có tính từ đứng trước).` },
  { id: "to-infinitive", test: (c) => c.prev === "to", note: () => "Sau 'to' cần động từ nguyên mẫu (hoặc một danh từ nếu 'to' là giới từ)." },
  { id: "modal", test: (c) => !!c.prev && MODALS.includes(c.prev), note: (c) => `Sau động từ khiếm khuyết '${c.prev}' cần động từ nguyên mẫu không 'to'.` },
  { id: "please", test: (c) => c.prev === "please", note: () => "Sau 'please' trong câu đề nghị cần động từ nguyên mẫu." },
  { id: "not", test: (c) => !!c.prev && ["not", "never"].includes(c.prev) && !!c.prev2 && [...MODALS, "do", "does", "did"].includes(c.prev2), note: (c) => `Sau '${c.prev2} ${c.prev}' cần động từ nguyên mẫu.` },
  { id: "have", test: (c) => !!c.prev && HAVE.includes(c.prev), note: (c) => `Sau '${c.prev}' (thì hoàn thành) cần quá khứ phân từ (V3); nếu '${c.prev}' là động từ chính thì cần danh từ.` },
  { id: "be", test: (c) => !!c.prev && BE.includes(c.prev), note: (c) => `Sau '${c.prev}' có thể là tính từ, V-ing (tiếp diễn) hoặc quá khứ phân từ (bị động).` },
  { id: "degree", test: (c) => !!c.prev && DEGREE.includes(c.prev), note: (c) => `Sau trạng từ chỉ mức độ '${c.prev}' cần một tính từ hoặc trạng từ.` },
  { id: "preposition", test: (c) => !!c.prev && PREPS.includes(c.prev), note: (c) => `Sau giới từ '${c.prev}' cần một danh từ hoặc V-ing.` },
  { id: "conjunction", test: (c) => !!c.prev && CONJ.includes(c.prev), note: (c) => `Sau liên từ '${c.prev}' dùng từ loại giống vế đứng trước (cấu trúc song song).` },
  { id: "before-noun", test: (c) => !!c.next && ["document", "report", "meeting", "service", "product", "order", "manager", "team", "price", "plan"].includes(c.next), note: () => "Đứng trước một danh từ thường là tính từ (hoặc danh từ bổ nghĩa)." },
  { id: "before-article-object", test: (c) => !!c.next && [...ARTICLES, "this", "that", "these", "those", "all"].includes(c.next) && !c.atStart, note: () => "Trước một cụm danh từ làm tân ngữ thường là động từ (hoặc giới từ)." },
  { id: "sentence-start", test: (c) => c.atStart, note: (c) => (c.pos === "noun" ? "Đầu câu, vị trí này là chủ ngữ nên cần một danh từ." : "Đầu câu cần chủ ngữ hoặc động từ nguyên mẫu (câu mệnh lệnh).") },
  { id: "sentence-end", test: (c) => c.atEnd, note: () => "Cuối câu, sau động từ thường là trạng từ hoặc danh từ làm tân ngữ." },
];

const GENERIC: Record<Word["pos"], string> = {
  noun: "Chỗ trống cần một danh từ.", verb: "Chỗ trống cần một động từ (chú ý chia đúng thì/dạng).", adj: "Chỗ trống cần một tính từ.",
  adv: "Chỗ trống cần một trạng từ.", prep: "Chỗ trống cần một giới từ.", conj: "Chỗ trống cần một liên từ.", phrase: "Chỗ trống cần cụm từ phù hợp với ngữ cảnh.",
};

/** Ghi chú ngữ pháp theo mẫu ngữ cảnh quanh chỗ trống; không khớp luật nào → ghi chú chung theo `pos`. */
export function grammarNote(clozeSentence: string, pos: Word["pos"]): { note: string; rule: string } {
  const idx = clozeSentence.indexOf("_____");
  const before = tokenize(clozeSentence.slice(0, Math.max(0, idx))).map((t) => t.text.toLowerCase());
  const after = tokenize(clozeSentence.slice(idx + 5)).map((t) => t.text.toLowerCase());
  const ctx: Ctx = { prev: before[before.length - 1] ?? null, prev2: before[before.length - 2] ?? null, next: after[0] ?? null, pos, atStart: before.length === 0, atEnd: after.length === 0 };
  for (const r of GRAMMAR_RULES) if (r.test(ctx)) return { note: r.note(ctx), rule: r.id };
  return { note: GENERIC[pos], rule: "generic" };
}
