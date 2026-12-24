import { lifeState } from "@/server/life";
import { route } from "@/server/http";

export const GET = route({ limit: [120, 60_000] }, async ({ db, userId }) => lifeState(db, userId));
