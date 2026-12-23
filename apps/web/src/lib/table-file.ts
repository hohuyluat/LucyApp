import { parseCsv } from "@lucy/content/src/csv";

/** Đọc file .xlsx (trang đầu) hoặc .csv (dấu phẩy hoặc chấm phẩy) thành các dòng {tên cột: giá trị}. */
export async function readTable(file: File): Promise<Record<string, string>[]> {
  let table: unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser"); // chỉ tải thư viện khi cần
    table = await readSheet(file);
  } else {
    const text = await file.text();
    const head = text.split(/\r?\n/, 1)[0] ?? "";
    table = parseCsv(text, head.split(";").length > head.split(",").length ? ";" : ",");
  }
  const header = (table[0] ?? []).map((h) => String(h ?? "").replace(/^﻿/, "").trim().toLowerCase());
  return table.slice(1)
    .map((r) => Object.fromEntries(header.map((h, i) => [h, String(r[i] ?? "").trim()])))
    .filter((r) => Object.values(r).some(Boolean));
}
