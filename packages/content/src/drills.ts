import type { Word } from "@lucy/schemas";
import { grammarNote } from "./grammar";
import { applyForm, findTarget, forms, tokenize } from "./inflect";
import { buildReply, hashString } from "./reply";
import type { WordRow } from "./types";

type Example = Word["examples"][number];
type Cloze = NonNullable<NonNullable<Word["drills"]["cloze"]>>;

/** Danh sách dạng từ trong gia đình từ (≥ 3 dạng khác nhau mới dùng chế độ FORM). */
export function familyForms(row: Pick<WordRow, "word" | "pos" | "family">): string[] {
  return [...new Set([row.family.noun, row.family.verb, row.family.adj, row.family.adv].filter((x): x is string => !!x).map((x) => x.toLowerCase()))];
}

/**
 * US-2.11 #1: cloze từ câu ví dụ. Che đúng MỘT chỗ (biến cách vẫn khớp).
 * `vocabPool`: ứng viên nhiễu cùng pos (ưu tiên theo thứ tự). Thử FORM nếu đủ ≥ 3 dạng, ngược lại VOCAB.
 */
export function buildCloze(row: WordRow, ex: Example, vocabPool: readonly { word: string; pos: Word["pos"] }[], prefer: "VOCAB" | "FORM" = "VOCAB"): Cloze | null {
  const m = findTarget(ex.en, row.word, row.pos);
  if (!m) return null;
  const sentence = ex.en.slice(0, m.start) + "_____" + ex.en.slice(m.end);
  if (sentence.split("_____").length !== 2) return null;
  const answer = m.surface;
  const lower = answer.toLowerCase();

  let options: Cloze["options"] | null = null;
  const fam = familyForms(row);
  if (prefer === "FORM" && fam.length >= 3 && fam.includes(row.word.toLowerCase()) === true) {
    const others = fam.filter((f) => f !== lower);
    if (others.length >= 3 && fam.includes(lower)) options = { kind: "FORM", distractors: others.slice(0, 3) };
  }
  if (!options) {
    const picked: string[] = [];
    for (const c of vocabPool) {
      if (c.pos !== row.pos || c.word.toLowerCase() === row.word.toLowerCase()) continue;
      const surface = applyForm(c.word, c.pos, m.kind);
      if (surface === lower || picked.includes(surface)) continue;
      // không cho nhiễu cũng là một biến cách hợp lệ của đáp án
      if (forms(row.word, row.pos).has(surface)) continue;
      picked.push(m.surface[0] === m.surface[0]!.toUpperCase() && m.start === 0 ? surface[0]!.toUpperCase() + surface.slice(1) : surface);
      if (picked.length === 3) break;
    }
    if (picked.length < 3) return null;
    options = { kind: "VOCAB", distractors: picked };
  }
  const { note } = grammarNote(sentence, row.pos);
  return { example_id: ex.id, sentence, answer, options, grammar_note: note };
}

export function blocksEligible(ex: Example): boolean {
  const n = tokenize(ex.en).length;
  return n >= 4 && n <= 12;
}

export function buildReplyDrill(row: WordRow) {
  const r = buildReply(row.word, row.pos, row.reply_group, hashString(row.word));
  return r && r.distractors.length >= 2 ? { question: r.question, correct: r.correct, distractors: r.distractors } : null;
}

export interface DrillReport { words: number; cloze: number; clozeForm: number; reply: number; blocks: number; noDrill: number }

/** US-2.11 #6 */
export function drillReport(words: readonly Word[]): DrillReport {
  const r: DrillReport = { words: words.length, cloze: 0, clozeForm: 0, reply: 0, blocks: 0, noDrill: 0 };
  for (const w of words) {
    const c = !!w.drills.cloze, rp = !!w.drills.reply, b = w.examples.some(blocksEligible);
    if (c) r.cloze++;
    if (w.drills.cloze?.options.kind === "FORM") r.clozeForm++;
    if (rp) r.reply++;
    if (b) r.blocks++;
    if (!c && !rp && !b) r.noDrill++;
  }
  return r;
}
