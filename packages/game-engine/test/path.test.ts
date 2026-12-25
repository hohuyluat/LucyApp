import { describe, expect, it } from "vitest";
import { clear, findPath, mulberry32, type Floor, type Spot2 } from "../src";

const room: Floor = { x0: -9, z0: -6, x1: 9, z1: 7, blocks: [[-2, -2, 2, 1], [3, -6, 7, -4], [-9, -3, -5, 0]] };
const inBlock = (p: Spot2, f = room) => f.blocks.some((b) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3]);

describe("đi vòng qua đồ đạc", () => {
  it("đường thẳng trống thì đi thẳng", () => { expect(findPath(room, [-8, 3], [8, 3])).toEqual([[8, 3]]); expect(clear(room, [0, 5], [0, 5])).toBe(true); });
  it("bị chắn thì vòng, mọi đoạn đều không xuyên vật; điểm cuối đúng chỗ", () => {
    const rng = mulberry32(3); let bent = 0;
    for (let i = 0; i < 200; i++) {
      const p = (): [number, number] => { for (;;) { const q: [number, number] = [rng() * 17.6 - 8.8, rng() * 12.6 - 5.8]; if (!inBlock(q)) return q; } }, a = p(), b = p(), path = findPath(room, a, b);
      expect(path.at(-1)).toEqual(b); if (path.length > 1) bent++;
      // đoạn đầu và cuối có thể nhích vào ô lưới sát mép vật; các đoạn giữa phải trống hẳn
      for (let k = 1; k < path.length - 1; k++) expect(clear(room, path[k - 1]!, path[k]!)).toBe(true);
    }
    expect(bent).toBeGreaterThan(20);
  });
  it("ngồi trong vật cản thì bước ra chỗ trống gần nhất; đích trong vật thì vào từ cạnh gần", () => {
    const out = findPath(room, [-6, -1], [0, 4]); expect(inBlock(out[0]!)).toBe(false); expect(out.at(-1)).toEqual([0, 4]);
    const into = findPath(room, [0, 4], [-6, -1]); expect(into.at(-1)).toEqual([-6, -1]); expect(into.length).toBeGreaterThan(1);
  });
  it("không có đường thì vẫn trả về đích", () => {
    const shut: Floor = { x0: 0, z0: 0, x1: 4, z1: 4, blocks: [[-1, 1.5, 5, 2.5]] }; expect(findPath(shut, [1, 0.5], [1, 3.6])).toEqual([[1, 3.6]]);
    expect(findPath({ x0: 0, z0: 0, x1: 1, z1: 1, blocks: [[-1, -1, 2, 2]] }, [0, 0], [1, 1])).toEqual([[1, 1]]);
  });
});
