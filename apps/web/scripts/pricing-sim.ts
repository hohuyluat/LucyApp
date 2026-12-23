import { DEFAULT_CONFIG } from "@lucy/schemas";
import { buildCatalog, daysToAfford } from "../src/server/catalog";

// US-6.14 #4: số ngày chơi đều (đạt trần Xu/ngày) để mua từng món — dùng để chỉnh giá sau beta
const rows = daysToAfford(buildCatalog(), DEFAULT_CONFIG.economy.daily_coin_cap);
console.table(rows.sort((a, b) => a.price - b.price));
