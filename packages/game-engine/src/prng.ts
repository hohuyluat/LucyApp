/** PRNG xác định (mulberry32) — client và server sinh cùng một đề từ cùng seed (DEC-08). */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: Rng, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}

/** Fisher–Yates, trả mảng mới. */
export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Rút một phần tử theo trọng số (> 0). Mảng rỗng → undefined. */
export function weightedPick<T>(items: readonly { item: T; weight: number }[], rng: Rng): T | undefined {
  const total = items.reduce((s, x) => s + Math.max(0, x.weight), 0);
  if (items.length === 0) return undefined;
  if (total <= 0) return items[randInt(rng, items.length)]!.item;
  let r = rng() * total;
  for (const x of items) {
    r -= Math.max(0, x.weight);
    if (r < 0) return x.item;
  }
  return items[items.length - 1]!.item;
}

export function newSeed(): number {
  // 32-bit; dùng crypto khi có (browser/Node ≥ 19), nếu không dùng Math.random
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0]!;
  return Math.floor(Math.random() * 4294967296);
}
