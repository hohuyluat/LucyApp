import { POS } from "@lucy/schemas";
import { parseCsvObjects } from "./csv";
import type { WordRow } from "./types";

export interface WordlistResult {
  rows: WordRow[];
  errors: { line: number; message: string }[];
  /** số từ theo zone (US-2.2 #2: mỗi zone ≥ 45 từ cho mẻ đầu) */
  perZone: Record<string, number>;
  zoneWarnings: string[];
}

const REQUIRED = ["word", "pos", "meaning_vi", "zone", "difficulty"];

/** US-2.2: nhập CSV từ gốc, báo lỗi từng dòng và từ trùng toàn cục. */
export function importWordlist(csv: string, zones: readonly string[], minPerZone = 45): WordlistResult {
  const { header, records } = parseCsvObjects(csv);
  const errors: WordlistResult["errors"] = [];
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Thiếu cột bắt buộc: ${missing.join(", ")}` }], perZone: {}, zoneWarnings: [] };

  const rows: WordRow[] = [];
  const seen = new Map<string, number>();
  for (const { line, data: d } of records) {
    const word = d.word!.toLowerCase();
    const problems: string[] = [];
    if (!word) problems.push("thiếu word");
    if (!(POS as readonly string[]).includes(d.pos!)) problems.push(`pos không hợp lệ "${d.pos}"`);
    if (!d.meaning_vi) problems.push("thiếu meaning_vi");
    if (!zones.includes(d.zone!)) problems.push(`zone không có trong danh sách "${d.zone}"`);
    const diff = Number(d.difficulty);
    if (!Number.isInteger(diff) || diff < 1 || diff > 5) problems.push("difficulty phải là số nguyên 1–5");
    const key = word;
    if (word && seen.has(key)) problems.push(`từ trùng với dòng ${seen.get(key)}`);
    if (problems.length) { errors.push({ line, message: problems.join("; ") }); continue; }
    seen.set(key, line);
    rows.push({
      word, pos: d.pos as WordRow["pos"], meaning_vi: d.meaning_vi!, zone: d.zone!, difficulty: diff, visual_hint: d.visual_hint ?? "",
      family: { noun: d.family_noun || null, verb: d.family_verb || null, adj: d.family_adj || null, adv: d.family_adv || null },
      reply_group: d.reply_group || null, line,
    });
  }
  const perZone: Record<string, number> = {};
  for (const r of rows) perZone[r.zone] = (perZone[r.zone] ?? 0) + 1;
  const zoneWarnings = zones.filter((z) => (perZone[z] ?? 0) < minPerZone).map((z) => `Zone ${z} mới có ${perZone[z] ?? 0}/${minPerZone} từ (chưa đủ 3 bài)`);
  return { rows, errors, perZone, zoneWarnings };
}
