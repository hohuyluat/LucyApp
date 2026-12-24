import { LifeClaimBody } from "@lucy/schemas";
import { lifeClaim } from "@/server/life";
import { route } from "@/server/http";

export const POST = route({ body: LifeClaimBody, limit: [20, 60_000] }, async ({ db, userId }, b) => lifeClaim(db, userId, b));
