import type { ExamBank, ExamItem, ExamTask } from "@lucy/schemas";
import raw from "@/content/exam.json";

/** Kho đề (chỉ ở server: file có đáp án). Dựng bằng `pnpm --filter web exam:build`. */
const bank = raw as unknown as ExamBank;
export const EXAM_ITEMS: readonly ExamItem[] = bank.items;
export const EXAM_TASKS: readonly ExamTask[] = bank.tasks;
export const EXAM_BY_ID: ReadonlyMap<string, ExamItem> = new Map(bank.items.map((i) => [i.id, i]));

/** Nguồn của kho đề cho trang ghi công: gộp theo giấy phép, từng ảnh ghi riêng tên tác giả. */
export function examCredits(): { license: string; attribution: string; count: number }[] {
  const out = new Map<string, { license: string; attribution: string; count: number }>();
  for (const s of [...bank.items, ...bank.tasks].flatMap((x) => [x.source, ...(x.photo ? [x.photo.source] : [])])) {
    // mỗi bài đọc có một địa chỉ gốc riêng → gộp phần tên nguồn
    const attribution = s.attribution.split("; bài gốc:")[0]!, k = `${s.license}|${attribution}`;
    const r = out.get(k) ?? { license: s.license, attribution, count: 0 };
    r.count++; out.set(k, r);
  }
  return [...out.values()].sort((a, b) => b.count - a.count || a.attribution.localeCompare(b.attribution));
}
