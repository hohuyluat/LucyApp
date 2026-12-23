/**
 * Xuất kho nội dung THẬT (chỉ ĐỌC từ DB hiện tại) để đóng gói vào app Windows:
 * lessons, word_bank, shop_items, app_config. Bỏ mọi bài còn dữ liệu DEV-FIXTURE (BR-14: không đưa vào bản phát hành).
 * Dùng: tsx scripts/pack/export-content.ts <thư mục đích>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BSON } from "mongodb";
const { EJSON } = BSON;
import { DEV_FIXTURE_LICENSE } from "@lucy/schemas";
import { connect } from "../_env";

const out = process.argv[2];
if (!out) { console.error("Thiếu thư mục đích"); process.exit(1); }
mkdirSync(out, { recursive: true });

const database = await connect(3);
const lessons = (await database.c.lessons.find({ is_published: true }).toArray()).filter((l) => !l.words.some((w) => w.examples.some((e) => e.source.license === DEV_FIXTURE_LICENSE)));
const ids = new Set(lessons.map((l) => l.lesson_id));
const words = (await database.c.word_bank.find({}).toArray()).filter((w) => ids.has((w as { lesson_id?: string }).lesson_id ?? ""));
const items = await database.c.shop_items.find({}).toArray();
const config = await database.db.collection("app_config").find({}).toArray();

const files: Record<string, unknown[]> = { lessons, word_bank: words, shop_items: items, app_config: config };
for (const [name, docs] of Object.entries(files)) {
  writeFileSync(join(out, `${name}.json`), EJSON.stringify(docs as never, { relaxed: false }));
  console.log(`  ${name}: ${docs.length}`);
}
await database.client.close();
