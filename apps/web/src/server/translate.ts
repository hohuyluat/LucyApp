import vi from "@/content/article-vi.json";
import { TOPICS } from "./topics";

/** Bản dịch tiếng Việt của bài báo, do NGƯỜI dịch gửi lên qua CSV (không dùng máy dịch/AI). Khóa là tên bài. */
export interface Translation { by: string; license: string; text: string[] }
export const TRANSLATIONS = vi as Record<string, Translation>;
export interface TranslationRow { title: string; paragraph: string; en: string; vi: string; translator: string; license: string }
export const COLUMNS: (keyof TranslationRow)[] = ["title", "paragraph", "en", "vi", "translator", "license"];

const articles = () => new Map(Object.values(TOPICS).flatMap((t) => t.articles).map((a) => [a.title, a.text]));
const cell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Bảng trống (hoặc đã điền phần có sẵn) để người dịch điền cột vi, translator. */
export function exportCsv(done: Record<string, Translation>): string {
  const rows = [...articles()].flatMap(([title, text]) => text.map((en, i) => [title, `${i + 1}`, en, done[title]?.text[i] ?? "", done[title]?.by ?? "", done[title]?.license ?? "CC BY-SA 4.0"]));
  return [COLUMNS, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
/** Nhận bảng đã dịch. Bài chưa dịch đoạn nào thì bỏ qua; dịch dở, thiếu tên người dịch, hoặc câu gốc đã đổi thì báo lỗi, không nhận nửa vời. */
export function importRows(rows: readonly Partial<TranslationRow>[]): { done: Record<string, Translation>; errors: string[] } {
  const done: Record<string, Translation> = {}, errors: string[] = [];
  for (const [title, text] of articles()) {
    const mine = rows.filter((r) => r.title?.trim() === title), filled = mine.filter((r) => r.vi?.trim());
    if (!filled.length) continue;
    const by = new Set(filled.map((r) => r.translator?.trim() ?? "")), lic = new Set(filled.map((r) => r.license?.trim() ?? ""));
    const at = text.map((en, i) => filled.find((r) => Number(r.paragraph) === i + 1 && r.en?.trim() === en.trim())?.vi?.trim() ?? "");
    if (at.some((x) => !x)) errors.push(`${title}: thiếu bản dịch hoặc câu gốc đã đổi ở đoạn ${at.map((x, i) => (x ? 0 : i + 1)).filter(Boolean).join(", ")}`);
    else if (by.size !== 1 || by.has("")) errors.push(`${title}: cần đúng một tên ở cột translator`);
    else if (lic.size !== 1 || lic.has("")) errors.push(`${title}: thiếu cột license`);
    else done[title] = { by: [...by][0]!, license: [...lic][0]!, text: at };
  }
  const known = articles();
  for (const t of new Set(rows.map((r) => r.title?.trim() ?? ""))) if (t && !known.has(t)) errors.push(`${t}: không có bài này`);
  return { done, errors };
}
