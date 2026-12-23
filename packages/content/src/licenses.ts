import type { Lesson } from "@lucy/schemas";
import type { SourceMeta } from "./types";

export interface LicenseRow { type: string; license: string; attribution: string; count: number }

/** US-2.12: tổng hợp nguồn + giấy phép từ dữ liệu THỰC TẾ của các bài đã publish. */
export function collectLicenses(lessons: readonly Lesson[]): LicenseRow[] {
  const m = new Map<string, LicenseRow>();
  const add = (s: SourceMeta | null | undefined) => {
    if (!s?.license) return;
    const k = `${s.type}|${s.license}|${s.attribution}`;
    const cur = m.get(k) ?? { type: s.type, license: s.license, attribution: s.attribution, count: 0 };
    cur.count++;
    m.set(k, cur);
  };
  for (const l of lessons) for (const w of l.words) {
    add(w.source as SourceMeta | null | undefined);
    for (const e of w.examples) add(e.source as SourceMeta);
    add(w.audio.source as SourceMeta | null);
    if (w.image.kind === "PHOTO") add(w.image.source as SourceMeta);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

export function licensesToMarkdown(rows: readonly LicenseRow[], generatedAt = new Date()): string {
  const lines = [
    "# Nguồn dữ liệu & giấy phép", "", `> Sinh tự động từ dữ liệu đã publish (${generatedAt.toISOString().slice(0, 10)}). Không sửa tay.`, "",
    "| Loại nguồn | Giấy phép | Ghi công | Số mẩu dữ liệu |", "|---|---|---|---|",
    ...rows.map((r) => `| ${r.type} | ${r.license} | ${r.attribution} | ${r.count} |`), "",
    "## Checklist rà soát trước launch", "- [ ] Mỗi giấy phép ở trên được đọc lại điều kiện *ghi công* và *chia sẻ tương tự* (ShareAlike).", "- [ ] Trang “Nguồn dữ liệu” trong app khớp với bảng này.", "- [ ] Không còn dữ liệu `DEV-FIXTURE` trong bài publish.", "",
  ];
  return lines.join("\n");
}
