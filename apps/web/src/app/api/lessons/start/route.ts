import { StartLessonBody } from "@lucy/schemas";
import { startLesson } from "@/server/lessons";
import { route } from "@/server/http";

export const POST = route({ body: StartLessonBody, limit: [30, 60_000] }, async ({ db, userId }, b) => startLesson(db, userId, { zone: b.zone }));
