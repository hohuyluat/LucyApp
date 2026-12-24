import { LifeTouchBody } from "@lucy/schemas";
import { lifeTouch } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeTouchBody, limit: [120, 60_000] }, async ({ db, userId }, b) => lifeTouch(db, userId, b));
