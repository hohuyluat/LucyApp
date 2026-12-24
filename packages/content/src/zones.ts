import type { WordRow } from "./types";

/**
 * Xếp từ vào vùng học bằng thống kê (không AI): một từ thuộc vùng nào nếu trong kho câu thật nó hay đi cùng từ hạt giống của vùng đó.
 * Điểm = PMI (mức đi cùng cao hơn ngẫu nhiên bao nhiêu lần) nhân mức tin cậy theo số câu.
 */
export interface ZoneOptions { perZone: number; /** số câu tối thiểu có cả từ và hạt giống */ minHits?: number; /** PMI tối thiểu */ minPmi?: number }
const surface = (w: string): string[] => [w, `${w}s`, `${w}es`, `${w}ed`, `${w}ing`, ...(w.endsWith("e") ? [`${w}d`, `${w.slice(0, -1)}ing`] : []), ...(/[^aeiou]y$/.test(w) ? [`${w.slice(0, -1)}ies`, `${w.slice(0, -1)}ied`] : [])];

export function assignZones(rows: readonly WordRow[], seeds: Readonly<Record<string, readonly string[]>>, corpus: Iterable<string>, o: ZoneOptions): Map<string, WordRow[]> {
  const zones = Object.keys(seeds), minHits = o.minHits ?? 4, minPmi = o.minPmi ?? 1.2;
  // từ hạt giống xuất hiện ở nhiều vùng (bàn, ghế…) không phân biệt được vùng nào
  const uses = new Map<string, number>();
  for (const z of zones) for (const w of new Set(seeds[z]!.map((x) => x.toLowerCase()))) uses.set(w, (uses.get(w) ?? 0) + 1);
  const seedOf = new Map<string, number[]>(), rowOf = new Map<string, number>();
  zones.forEach((z, i) => { for (const w of new Set(seeds[z]!.map((x) => x.toLowerCase()))) if (uses.get(w) === 1 && !w.includes(" ")) for (const f of surface(w)) seedOf.set(f, [...(seedOf.get(f) ?? []), i]); });
  rows.forEach((r, i) => { for (const f of surface(r.word)) if (!rowOf.has(f)) rowOf.set(f, i); });
  const both = rows.map(() => new Array<number>(zones.length).fill(0)), total = new Array<number>(rows.length).fill(0), zoneTotal = new Array<number>(zones.length).fill(0);
  let n = 0;
  for (const line of corpus) {
    const words = new Set(line.toLowerCase().match(/[a-z]+/g) ?? []);
    if (words.size < 3) continue;
    n++;
    const zs = new Set<number>(), rs = new Set<number>();
    for (const w of words) { for (const z of seedOf.get(w) ?? []) zs.add(z); const r = rowOf.get(w); if (r !== undefined) rs.add(r); }
    for (const z of zs) zoneTotal[z]!++;
    for (const r of rs) { total[r]!++; for (const z of zs) both[r]![z]!++; }
  }
  const out = new Map<string, WordRow[]>(zones.map((z) => [z, []])), ranked: { r: number; z: number; score: number }[] = [];
  rows.forEach((_, r) => zones.forEach((_z, z) => {
    const k = both[r]![z]!;
    if (k < minHits) return;
    const pmi = Math.log2((k * n) / (total[r]! * zoneTotal[z]!));
    if (pmi >= minPmi) ranked.push({ r, z, score: pmi * (k / (k + 10)) });
  }));
  // cặp điểm cao nhất được chọn trước; mỗi từ chỉ vào một vùng
  ranked.sort((a, b) => b.score - a.score || a.r - b.r);
  const taken = new Set<number>();
  for (const { r, z } of ranked) { const list = out.get(zones[z]!)!; if (taken.has(r) || list.length >= o.perZone) continue; taken.add(r); list.push({ ...rows[r]!, zone: zones[z]! }); }
  // mỗi bài 15 từ cùng độ khó: xếp dễ → khó, cả nhóm lấy độ khó ở giữa
  for (const [z, list] of out) {
    const full = list.slice(0, Math.floor(list.length / 15) * 15).sort((a, b) => a.difficulty - b.difficulty);
    out.set(z, full.map((r, i) => ({ ...r, difficulty: full[Math.floor(i / 15) * 15 + 7]!.difficulty })));
  }
  return out;
}
