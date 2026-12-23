import { initDatabase } from "../src/server/indexes";
import { seedAll } from "../src/server/seed";
import { connect } from "./_env";

// An toàn khi chạy lại: tạo index, chỉ THÊM cấu hình/danh mục còn thiếu, không đè thứ đã chỉnh.
// Muốn đặt lại về mặc định: `pnpm --filter web db:init -- --reset`.
const reset = process.argv.includes("--reset");
const database = await connect(15).catch((e) => { console.error(`✗ Không kết nối được MongoDB: ${e instanceof Error ? e.message : e}\n  Hãy chạy: pnpm db:up`); process.exit(1); });
await initDatabase(database);
await seedAll(database, { overwrite: reset });
console.log(`✓ db:init xong (${database.db.databaseName})${reset ? " — đã đặt lại cấu hình mặc định" : ""}`);
await database.client.close();
