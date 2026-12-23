import { buildInventory } from "@/server/profile";
import { route } from "@/server/http";

export const GET = route({}, async ({ db, userId }) => buildInventory(db, userId));
