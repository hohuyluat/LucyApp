import { ArcadeStartBody } from "@lucy/schemas";
import { startArcade } from "@/server/arcade";
import { route } from "@/server/http";

export const POST = route({ body: ArcadeStartBody, limit: [30, 60_000] }, async ({ db, userId }, b) => startArcade(db, userId, b.game, { difficulty: b.difficulty, zone: b.zone }));
