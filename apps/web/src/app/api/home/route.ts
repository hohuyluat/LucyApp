import { buildHome } from "@/server/profile";
import { route } from "@/server/http";

/** Một request duy nhất cho màn hình chính (hồ sơ + tuần + vùng + mục tiêu ngày) để vào app không phải chờ nhiều lượt gọi. */
export const GET = route({}, async ({ db, userId }) => buildHome(db, userId));
