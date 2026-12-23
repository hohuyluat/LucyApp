import { randomBytes } from "node:crypto";
import type { ObjectId } from "mongodb";
import { openDatabase, type Database, type UserDoc } from "@/server/db";
import { initDatabase } from "@/server/indexes";
import { seedAll, seedDevLessons } from "@/server/seed";
import { createUser } from "@/server/users";

export const TEST_URI = process.env.MONGODB_URI ?? "mongodb://localhost:27027/?replicaSet=rs0&directConnection=true";

export async function makeTestDb(opts: { lessons?: boolean } = {}): Promise<Database> {
  const name = `lucy_test_${randomBytes(5).toString("hex")}`;
  const database = await openDatabase(TEST_URI, name);
  await initDatabase(database);
  await seedAll(database);
  if (opts.lessons) await seedDevLessons(database, "test");
  return database;
}

export async function dropTestDb(database: Database): Promise<void> {
  await database.db.dropDatabase();
  await database.client.close();
}

let n = 0;
export async function makeUser(database: Database, o: Partial<{ coins: number; level: number; total_xp: number }> = {}): Promise<UserDoc> {
  const u = await createUser(database, { email: `u${++n}_${randomBytes(3).toString("hex")}@test.dev`, password_hash: "x", display_name: `User ${n}` });
  if (o.coins !== undefined || o.level !== undefined || o.total_xp !== undefined) {
    // chỉ dùng cho dựng dữ liệu test; ghi sổ cái tương ứng để đối soát vẫn khớp
    const upd: Record<string, unknown> = {};
    if (o.level !== undefined) upd.level = o.level;
    if (o.total_xp !== undefined) upd.total_xp = o.total_xp;
    if (Object.keys(upd).length) await database.c.users.updateOne({ _id: u._id }, { $set: upd });
    if (o.coins) {
      const { withTransaction } = await import("@/server/db");
      const { credit } = await import("@/server/wallet");
      await withTransaction(database, (s) => credit(database, s, { userId: u._id, amount: o.coins!, type: "ADMIN_ADJUST", key: `TEST:${u._id}` }));
    }
  }
  return (await database.c.users.findOne({ _id: u._id }))!;
}

export const idOf = (u: { _id: ObjectId }) => u._id;
