import { LifeFinishBody } from "@lucy/schemas";
import { lifeFinish } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeFinishBody, limit: [30, 60_000] }, async ({ db, userId }, b) => lifeFinish(db, userId, b));
