import { leaderboard } from "@/server/admin";
import { route } from "@/server/http";

export const GET = route({ limit: [30, 60_000] }, async ({ db, userId }) => leaderboard(db, userId));
