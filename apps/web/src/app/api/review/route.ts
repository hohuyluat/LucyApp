import { studyStats } from "@/server/review";
import { route } from "@/server/http";

export const GET = route({ limit: [60, 60_000] }, async ({ db, userId }) => studyStats(db, userId));
