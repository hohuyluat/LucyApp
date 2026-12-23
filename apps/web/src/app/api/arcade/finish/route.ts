import { ArcadeFinishBody } from "@lucy/schemas";
import { finishArcade } from "@/server/arcade";
import { route } from "@/server/http";

export const POST = route({ body: ArcadeFinishBody, limit: [30, 60_000] }, async ({ db, userId }, b) => finishArcade(db, userId, b));
