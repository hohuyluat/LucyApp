import { collectLicenses } from "@lucy/content";
import { examCredits } from "@/server/exam-bank";
import { route } from "@/server/http";
import { topicCredits } from "@/server/topics";
import { worldCredits } from "@/server/world";

/** US-2.12 / 10.4: trang nguồn dữ liệu công khai, đọc từ dữ liệu thật đã publish. */
export const GET = route({ auth: false, limit: [30, 60_000] }, async ({ db }) => {
  const lessons = await db.c.lessons.find({ is_published: true }).toArray();
  return { rows: collectLicenses(lessons), topics: topicCredits(), world: worldCredits(), exam: examCredits() };
});
