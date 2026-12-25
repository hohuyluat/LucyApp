import { ReviewFinishBody } from "@lucy/schemas";
import { finishReview } from "@/server/review";
import { route } from "@/server/http";

export const POST = route({ body: ReviewFinishBody, limit: [30, 60_000] }, async ({ db, userId }, b) => finishReview(db, userId, b));
