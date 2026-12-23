/**
 * Chuẩn bị DB cho lần chạy đầu — AN TOÀN chạy lại nhiều lần (dùng bởi `pnpm play`):
 *  - tạo collection/index; thêm cấu hình + danh mục còn thiếu (không đè);
 *  - chỉ nạp 2 bài dev-fixture khi kho CHƯA có bài nào được publish (không bao giờ ở production).
 */
import { initDatabase } from "../src/server/indexes";
import { hasPublishedLessons, seedAll, seedDevLessons } from "../src/server/seed";
import { connect } from "./_env";

const database = await connect(20).catch((e) => { console.error(`✗ Không kết nối được MongoDB: ${e instanceof Error ? e.message : e}`); process.exit(1); });
await initDatabase(database);
await seedAll(database, { overwrite: false });
let note = "đã có bài học";
if (!(await hasPublishedLessons(database))) {
  if (process.env.NODE_ENV === "production") note = "kho trống — hãy dựng nội dung thật (pnpm content …)";
  else { const n = await seedDevLessons(database); note = `kho trống → nạp ${n} bài thử (DEV-FIXTURE)`; }
}
console.log(`✓ DB sẵn sàng (${database.db.databaseName}): ${note}`);
await database.client.close();
