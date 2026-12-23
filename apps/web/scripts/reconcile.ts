import { reconcileWallets } from "../src/server/wallet";
import { sendAlert } from "../src/server/log";
import { connect } from "./_env";

const database = await connect();
const bad = await reconcileWallets(database);
if (bad.length) {
  console.error(`✗ ${bad.length} ví lệch sổ cái:`, bad);
  await sendAlert(`Lucy: ${bad.length} ví lệch sổ cái (user: ${bad.slice(0, 5).map((b) => String((b as { user_id?: unknown }).user_id)).join(", ")})`);
  process.exitCode = 1;
} else console.log("✓ đối soát ví: 0 lệch");
await database.client.close();
