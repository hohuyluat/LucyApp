import { googleEnabled } from "@/server/auth";
import { route } from "@/server/http";

/** UI hỏi để biết nên hiện nút nào (Google chỉ hiện khi đã cấu hình). */
export const GET = route({ auth: false, limit: [60, 60_000] }, async () => ({ google: googleEnabled(), turnstile_site_key: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null }));
