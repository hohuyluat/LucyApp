import { SubmitStageBody } from "@lucy/schemas";
import { submitStage } from "@/server/lessons";
import { route } from "@/server/http";

export const POST = route({ body: SubmitStageBody, limit: [60, 60_000] }, async ({ db, userId }, b) => submitStage(db, userId, b));
