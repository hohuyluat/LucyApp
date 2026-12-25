import vi from "./vi.json";
import { named } from "@/lib/style";

/** US-0.10: mọi chuỗi UI nằm ở vi.json; hàm t nhận khóa dạng "khu.vuc" và thay biến {n}. Thiếu khóa → trả lại khóa (và test sẽ fail). */
type Dict = { [k: string]: string | Dict };
const dict = vi as Dict;

export function lookup(key: string, d: Dict = dict): string | undefined {
  let cur: string | Dict | undefined = d;
  for (const part of key.split(".")) {
    if (typeof cur !== "object" || cur === null) return undefined;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : undefined;
}

export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = lookup(key);
  if (s === undefined) return key;
  // "Lucy" là tên game ở vài khu, còn lại là tên nhân vật (người chơi chọn nam thì là Luca)
  return (/^(style|meta|download|pwa|sources|legal|exam\.mic|world\.canvas)\b/.test(key) ? s : named(s)).replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Danh sách mọi khóa dạng chuỗi (để test). */
export function allKeys(d: Dict = dict, prefix = ""): string[] {
  return Object.entries(d).flatMap(([k, v]) => (typeof v === "string" ? [prefix + k] : allKeys(v, `${prefix}${k}.`)));
}
