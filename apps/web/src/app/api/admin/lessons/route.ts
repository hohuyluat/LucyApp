import { listLessonRows } from "@/server/content";
import { route } from "@/server/http";

export const GET = route({ admin: true }, async ({ db }) => ({ lessons: await listLessonRows(db) }));
