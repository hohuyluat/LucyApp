import { addDays, localDate } from "@lucy/game-engine";
import { aggregateRange } from "../src/server/kpi";
import { connect } from "./_env";

// Tổng hợp KPI theo ngày (US-9.2). Chạy hằng ngày; --backfill N để tính lại N ngày gần nhất.
const n = Number(process.argv[process.argv.indexOf("--backfill") + 1]) || 1;
const database = await connect();
const today = localDate(new Date(), "Asia/Ho_Chi_Minh");
const done = await aggregateRange(database, addDays(today, -(n - 1)), today, 30);
console.log(`✓ đã tổng hợp ${done} ngày vào kpi_daily`);
await database.client.close();
