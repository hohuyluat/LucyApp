import { ExamStartBody } from "@lucy/schemas";
import { startExam } from "@/server/exam";
import { route } from "@/server/http";

export const POST = route({ body: ExamStartBody, limit: [20, 60_000] }, async ({ db, userId }, b) => startExam(db, userId, b));
