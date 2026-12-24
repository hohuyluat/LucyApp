import { describe, expect, it } from "vitest";
import { parseCsvObjects } from "@lucy/content";
import { exportCsv, importRows, TRANSLATIONS } from "@/server/translate";
import { TOPICS } from "@/server/topics";

const rowsOf = (csv: string) => parseCsvObjects(csv).records.map((r) => r.data);
const first = TOPICS.HOTEL!.articles[0]!;
const fill = (f: (i: number) => object) => rowsOf(exportCsv({})).map((r, i) => (r.title === first.title ? { ...r, ...f(i) } : r));

describe("bản dịch bài báo do người dịch", () => {
  it("xuất đủ mọi đoạn của mọi bài, đọc lại được nguyên văn", () => {
    const rows = rowsOf(exportCsv({})), n = new Map(Object.values(TOPICS).flatMap((t) => t.articles).map((a) => [a.title, a.text.length]));
    expect(rows).toHaveLength([...n.values()].reduce((a, b) => a + b, 0));
    expect(rows.filter((r) => r.title === first.title).map((r) => r.en)).toEqual(first.text);
    expect(importRows(rows)).toEqual({ done: {}, errors: [] });
  });
  it("nhận bài dịch đủ; xuất lại vẫn giữ bản dịch", () => {
    const { done, errors } = importRows(fill((i) => ({ vi: `Đoạn, "số" ${i}`, translator: "Người Dịch" })));
    expect(errors).toEqual([]);
    expect(done[first.title]).toMatchObject({ by: "Người Dịch", license: "CC BY-SA 4.0" });
    expect(done[first.title]!.text).toHaveLength(first.text.length);
    expect(importRows(rowsOf(exportCsv(done))).done).toEqual(done);
  });
  it("từ chối bản dịch thiếu tên người dịch, câu gốc đã đổi, hoặc bài lạ", () => {
    expect(importRows(fill(() => ({ vi: "x", translator: "" }))).errors).toHaveLength(1);
    expect(importRows(fill(() => ({ vi: "x", translator: "A", en: "khác" }))).errors).toHaveLength(1);
    expect(importRows([{ title: "Không có", vi: "x" }]).errors).toHaveLength(1);
  });
  it("bản dịch đang dùng khớp số đoạn, có tên người dịch và giấy phép", () => {
    const n = new Map(Object.values(TOPICS).flatMap((t) => t.articles).map((a) => [a.title, a.text.length]));
    for (const [t, x] of Object.entries(TRANSLATIONS)) { expect(x.text, t).toHaveLength(n.get(t)!); expect(x.by && x.license, t).toBeTruthy(); }
  });
});
