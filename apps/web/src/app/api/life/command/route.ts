import { LifeCommandBody } from "@lucy/schemas";
import { lifeCommand } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeCommandBody, limit: [60, 60_000] }, async ({ db, userId }, b) => lifeCommand(db, userId, b));
