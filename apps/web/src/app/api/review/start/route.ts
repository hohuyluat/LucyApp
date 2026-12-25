import { startReview } from "@/server/review";
import { route } from "@/server/http";

export const POST = route({ limit: [30, 60_000] }, async ({ db, userId }) => startReview(db, userId));
