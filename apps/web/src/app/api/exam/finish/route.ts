import { ExamFinishBody } from "@lucy/schemas";
import { finishExam } from "@/server/exam";
import { route } from "@/server/http";

export const POST = route({ body: ExamFinishBody, limit: [30, 60_000] }, async ({ db, userId }, b) => finishExam(db, userId, b));
