import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { zoneSpace } from "@/server/topics";

/** Nội dung không gian chủ đề của một vùng: ảnh, bài đọc, từ vựng, ngữ pháp. */
export async function GET(req: NextRequest, p: { params: Promise<{ zone: string }> }) {
  const { zone } = await p.params;
  return route({}, async ({ db, userId }) => zoneSpace(db, userId, zone))(req);
}
