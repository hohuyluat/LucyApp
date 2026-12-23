import { seedDevLessons } from "../src/server/seed";
import { connect } from "./_env";

// Chỉ dữ liệu DEV-FIXTURE để chạy thử. Production phải dùng kho dựng ở EPIC-02.
const database = await connect(15).catch((e) => { console.error(`✗ Không kết nối được MongoDB: ${e instanceof Error ? e.message : e}\n  Hãy chạy: pnpm db:up`); process.exit(1); });
const n = await seedDevLessons(database);
console.log(`✓ đã nạp ${n} bài dev-fixture (không dùng cho production)`);
await database.client.close();
