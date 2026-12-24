import { LifeStartBody } from "@lucy/schemas";
import { lifeStart } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeStartBody, limit: [30, 60_000] }, async ({ db, userId }, b) => lifeStart(db, userId, b));
