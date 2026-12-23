import { arcadeInfo } from "@/server/arcade";
import { route } from "@/server/http";

export const GET = route({ limit: [60, 60_000] }, async ({ db, userId }) => arcadeInfo(db, userId));
