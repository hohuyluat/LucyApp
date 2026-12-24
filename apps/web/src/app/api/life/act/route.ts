import { LifeActBody } from "@lucy/schemas";
import { lifeAct } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeActBody, limit: [60, 60_000] }, async ({ db, userId }, b) => lifeAct(db, userId, b));
