import { ClaimChestBody } from "@lucy/schemas";
import { claimChest } from "@/server/lessons";
import { route } from "@/server/http";

export const POST = route({ body: ClaimChestBody, limit: [30, 60_000] }, async ({ db, userId }, b) => claimChest(db, userId, b.session_id));
