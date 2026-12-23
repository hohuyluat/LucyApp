import { setRole } from "../src/server/admin";
import { connect } from "./_env";

// Cấp/thu quyền admin chỉ qua CLI (US-8.1): pnpm --filter web make-admin you@example.com [--revoke]
const email = process.argv[2];
if (!email) { console.error("Dùng: make-admin <email> [--revoke]"); process.exit(1); }
const database = await connect();
await setRole(database, email, process.argv.includes("--revoke") ? "user" : "admin");
console.log(`✓ ${email} → ${process.argv.includes("--revoke") ? "user" : "admin"}`);
await database.client.close();
