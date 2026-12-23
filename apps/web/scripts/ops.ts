/**
 * Vận hành production (US-10.8/10.9): đổi cờ, đóng/mở đăng ký, tạo mã mời. Mọi thay đổi đều ghi nhật ký quản trị.
 *   pnpm --filter web ops show
 *   pnpm --filter web ops flag shop_enabled false        # tắt tính năng (rollback bằng cờ)
 *   pnpm --filter web ops access registration_open false # đóng đăng ký
 *   pnpm --filter web ops access invite_required true
 *   pnpm --filter web ops invites 50 "beta đợt 1"        # in ra 50 mã mời
 * Instance đang chạy nhận giá trị mới sau tối đa 60 giây (TTL cache app_config).
 */
import { connect } from "./_env";
import { getConfig } from "../src/server/config";
import { createInvites, setConfigValue } from "../src/server/admin";

const [cmd, a, b] = process.argv.slice(2);
const db = await connect();
const bool = (v?: string) => { if (v !== "true" && v !== "false") { console.error("Giá trị phải là true hoặc false"); process.exit(2); } return v === "true"; };
try {
  if (cmd === "show") { const c = await getConfig(db); console.log(JSON.stringify({ flags: c.flags, access: c.access }, null, 2)); }
  else if (cmd === "flag" && a) { const r = await setConfigValue(db, "flags", a, bool(b)); console.log(`✓ flags.${a}: ${r.before} → ${r.after} (có hiệu lực trên mọi instance ≤ 60 giây)`); }
  else if (cmd === "access" && a) { const r = await setConfigValue(db, "access", a, bool(b)); console.log(`✓ access.${a}: ${r.before} → ${r.after} (có hiệu lực ≤ 60 giây)`); }
  else if (cmd === "invites" && a) { for (const c of await createInvites(db, Number(a), b ?? "")) console.log(c); }
  else { console.error("Cách dùng: ops show | flag <tên> <true|false> | access <tên> <true|false> | invites <số lượng> [ghi chú]"); process.exit(2); }
} catch (e) { console.error("✗", e instanceof Error ? e.message : e); process.exit(1); }
process.exit(0);
