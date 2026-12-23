import { route } from "@/server/http";
import { AppError } from "@/server/errors";
import { qaOne } from "@/server/content";

type P = { params: Promise<{ id: string }> };
export async function GET(req: import("next/server").NextRequest, p: P) {
  const { id } = await p.params;
  return route({ admin: true }, async ({ db }) => {
    const lesson = await db.c.lessons.findOne({ lesson_id: id });
    if (!lesson) throw new AppError("NOT_FOUND", "Không có bài này");
    const qa = await qaOne(db, id);
    return { lesson, qa, reports: await db.c.content_reports.find({ lesson_id: id, status: "OPEN" }).limit(50).toArray() };
  })(req);
}
