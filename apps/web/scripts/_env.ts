import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openDatabase, type Database } from "../src/server/db";

/** Đọc apps/web/.env.local (nếu có) cho script CLI — biến đã đặt sẵn ở shell luôn được ưu tiên. */
const envFile = join(import.meta.dirname, "../.env.local");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith("#") && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^(["'])(.*)\1$/, "$2");
  }
}

/** Kết nối Mongo, thử lại tối đa `tries` lần (Mongo trong docker cần vài giây để bầu primary sau khi khởi động). */
export async function connect(tries = 1): Promise<Database> {
  const uri = process.env.MONGODB_URI ?? "mongodb://localhost:27027/?replicaSet=rs0&directConnection=true";
  const name = process.env.MONGODB_DB ?? "lucyapp";
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await openDatabase(uri, name); } catch (e) { last = e; if (i < tries - 1) await new Promise((r) => setTimeout(r, 2_000)); }
  }
  throw last;
}
