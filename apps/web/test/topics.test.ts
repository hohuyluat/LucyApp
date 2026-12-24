import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GRAMMAR_RULES } from "@lucy/content";
import { DEFAULT_CONFIG } from "@lucy/schemas";
import { groupGrammar, topicCredits, TOPICS, zoneSpace } from "@/server/topics";
import type { Database } from "@/server/db";
import { gapBefore, ROOM_IDS } from "@/lib/zone-space";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

const ZONES = DEFAULT_CONFIG.zones.map((z) => z.zone_id);
const OPEN = /^(CC0|Public domain|CC BY( |-SA |$)[\d. a-z-]*)/i;

describe("nội dung mở của không gian chủ đề", () => {
  it("mọi vùng đều có ảnh, bài đọc, từ vựng, ngữ pháp và phòng 3D riêng", () => {
    for (const z of ZONES) {
      const x = TOPICS[z]!;
      expect(x, z).toBeTruthy();
      expect(x.photos.length, `${z} ảnh`).toBeGreaterThanOrEqual(3);
      expect(x.articles.length, `${z} bài`).toBeGreaterThanOrEqual(2);
      expect(x.words.length, `${z} từ`).toBeGreaterThanOrEqual(6);
      expect(x.grammar.length, `${z} ngữ pháp`).toBeGreaterThanOrEqual(3);
      expect(ROOM_IDS).toContain(z);
    }
  });
  it("mẩu nào cũng có người viết/chụp, giấy phép mở và đường dẫn gốc; ảnh có thật trong public", () => {
    for (const c of topicCredits()) { expect(c.by.trim(), c.title).not.toBe(""); expect(c.license, c.title).toMatch(OPEN); expect(c.url, c.title).toMatch(/^https:\/\/(simple\.wikipedia|en\.wiktionary|commons\.wikimedia)\.org\//); }
    for (const x of Object.values(TOPICS)) for (const p of [...x.photos, ...x.words.flatMap((w) => (w.photo ? [w.photo] : []))]) expect(existsSync(join(__dirname, "../public", p.src)), p.src).toBe(true);
  });
  it("từ vựng và ví dụ ngữ pháp đều nằm trong chính bài đọc của chủ đề", () => {
    const rules = new Set(GRAMMAR_RULES.map((r) => r.id));
    for (const [z, x] of Object.entries(TOPICS)) {
      const text = x.articles.flatMap((a) => a.text).join("\n");
      // bỏ "y" cuối vì số nhiều đổi y → ies
      for (const w of x.words) { expect(text.toLowerCase(), `${z} ${w.word}`).toContain(w.word.toLowerCase().replace(/y$/, "")); expect(text, w.word).toContain(w.example!.en); }
      for (const g of x.grammar) { expect(rules).toContain(g.rule); for (const u of g.uses) expect(text, u.target).toContain(`${u.before} ${u.target}${gapBefore(u.after)}${u.after}`.trim()); }
    }
  });
  it("dữ liệu không bị sửa tay lệch định dạng", () => { expect(() => JSON.parse(readFileSync(join(__dirname, "../src/content/topics.json"), "utf8"))).not.toThrow(); });
});

describe("API không gian chủ đề", () => {
  let db: Database;
  beforeAll(async () => { db = await makeTestDb({ lessons: true }); });
  afterAll(async () => { await dropTestDb(db); });
  it("vùng có bài: từ của bài học đứng trước, không trùng; ngữ pháp có câu của bài kèm nghĩa", async () => {
    const u = await makeUser(db), s = await zoneSpace(db, u._id, "OFFICE");
    expect(s.zone).toMatchObject({ unlocked: true, lesson_count: 1 });
    expect(s.words.slice(0, 15).every((w) => w.from === "LESSON")).toBe(true);
    expect(s.words.some((w) => w.from === "TOPIC")).toBe(true);
    const names = s.words.map((w) => w.word.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(s.grammar.some((g) => g.uses.some((x) => x.vi))).toBe(true);
  });
  it("vùng đang khóa vẫn đọc được nhưng báo đúng trạng thái; vùng lạ → 404", async () => {
    const u = await makeUser(db), s = await zoneSpace(db, u._id, "HOTEL");
    expect(s.zone).toMatchObject({ unlocked: false, lesson_count: 0, min_level: 5 });
    expect(s.articles.length).toBeGreaterThan(0);
    await expect(zoneSpace(db, u._id, "KHONG_CO")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("gom câu theo luật, giới hạn số ví dụ", () => {
    const base = [{ rule: "article", uses: Array.from({ length: 9 }, (_, i) => ({ before: "the", target: `x${i}`, after: ".", note: "n", vi: null })) }];
    expect(groupGrammar([], base)[0]!.uses).toHaveLength(4);
  });
});
