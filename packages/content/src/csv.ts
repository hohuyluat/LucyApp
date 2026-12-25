/** Đọc CSV (RFC 4180 rút gọn): dấu ngoặc kép, dấu phẩy/xuống dòng trong ô, "" thoát. */
export function parseCsv(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (inQ) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else inQ = false;
      } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(",")).join("\n") + "\n";
}

export function parseCsvObjects(text: string, delimiter = ","): { header: string[]; records: { line: number; data: Record<string, string> }[] } {
  const rows = parseCsv(text, delimiter);
  const header = (rows[0] ?? []).map((h) => h.trim());
  const records = rows.slice(1).map((r, i) => ({ line: i + 2, data: Object.fromEntries(header.map((h, j) => [h, (r[j] ?? "").trim()])) }));
  return { header, records };
}
