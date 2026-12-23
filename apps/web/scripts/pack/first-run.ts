/**
 * Chạy bởi launcher của app Windows (đóng gói bằng esbuild thành first-run.mjs, KHÔNG cần tsx):
 *   init      → bật replica set 1 node (cần cho transaction), tạo index, nạp nội dung lần đầu / khi có bản nội dung mới
 *   shutdown  → tắt mongod êm
 * Cấu hình qua biến môi trường: LUCY_MONGO_PORT, LUCY_DB, LUCY_CONTENT_DIR, LUCY_CONTENT_MARK (file ghi phiên bản nội dung đã nạp).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BSON, MongoClient } from "mongodb";
const { EJSON } = BSON;
import { initDatabase } from "../../src/server/indexes";
import { openDatabase } from "../../src/server/db";
import { seedAll } from "../../src/server/seed";

const port = Number(process.env.LUCY_MONGO_PORT ?? 27217);
const dbName = process.env.LUCY_DB ?? "lucyapp";
const direct = `mongodb://127.0.0.1:${port}/?directConnection=true`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (m: string) => console.log(`[first-run] ${m}`);

async function rawClient(tries: number): Promise<MongoClient> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    const c = new MongoClient(direct, { serverSelectionTimeoutMS: 2_000, connectTimeoutMS: 2_000 });
    try { await c.connect(); await c.db("admin").command({ ping: 1 }); return c; } catch (e) { last = e; await c.close().catch(() => {}); await sleep(1_000); }
  }
  throw last;
}

async function ensureReplicaSet(c: MongoClient): Promise<void> {
  const admin = c.db("admin");
  try { await admin.command({ replSetGetStatus: 1 }); }
  catch (e) {
    const code = (e as { code?: number }).code;
    if (code !== 94 && code !== 93) throw e; // 94 NotYetInitialized
    say("khởi tạo replica set");
    await admin.command({ replSetInitiate: { _id: "rs0", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  }
  for (let i = 0; i < 60; i++) {
    const h = await admin.command({ hello: 1 });
    if (h.isWritablePrimary) return;
    await sleep(500);
  }
  throw new Error("Mongo không lên được PRIMARY");
}

/** Nạp/cập nhật nội dung theo khóa tự nhiên; không đụng dữ liệu người chơi. app_config chỉ thêm phần còn thiếu. */
async function importContent(dir: string, mark: string): Promise<void> {
  const version = existsSync(join(dir, "VERSION")) ? readFileSync(join(dir, "VERSION"), "utf8").trim() : "0";
  if (existsSync(mark) && readFileSync(mark, "utf8").trim() === version) { say(`nội dung đã ở phiên bản ${version}`); return; }
  const database = await openDatabase(`mongodb://127.0.0.1:${port}/?replicaSet=rs0&directConnection=true`, dbName);
  try {
    const read = (n: string) => EJSON.parse(readFileSync(join(dir, `${n}.json`), "utf8"), { relaxed: false }) as Record<string, unknown>[];
    const upsert = async (name: string, key: string) => {
      const docs = read(name);
      const col = database.db.collection(name);
      for (const d of docs) { const { _id, ...rest } = d; void _id; await col.updateOne({ [key]: d[key] }, { $set: rest }, { upsert: true }); }
      say(`${name}: ${docs.length}`);
    };
    await upsert("lessons", "lesson_id");
    await upsert("word_bank", "word_id");
    await upsert("shop_items", "sku");
    for (const d of read("app_config")) await database.db.collection("app_config").updateOne({ _id: d._id as never }, { $setOnInsert: d }, { upsert: true });
    writeFileSync(mark, version);
  } finally { await database.client.close(); }
}

const mode = process.argv[2] ?? "init";
if (mode === "shutdown") {
  const c = await rawClient(2);
  try { await c.db("admin").command({ shutdown: 1, force: true }); } catch { /* mongod đóng kết nối khi tắt: bình thường */ }
  await c.close().catch(() => {});
} else {
  const c = await rawClient(90);
  await ensureReplicaSet(c);
  await c.close();
  const database = await openDatabase(`mongodb://127.0.0.1:${port}/?replicaSet=rs0&directConnection=true`, dbName);
  await initDatabase(database);
  await seedAll(database, { overwrite: false });
  await database.client.close();
  const dir = process.env.LUCY_CONTENT_DIR;
  if (dir && existsSync(dir)) await importContent(dir, process.env.LUCY_CONTENT_MARK ?? join(dir, "..", "content.mark"));
  say("sẵn sàng");
}
process.exit(0);
