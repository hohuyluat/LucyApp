import { buildZones } from "@/server/profile";
import { route } from "@/server/http";

export const GET = route({}, async ({ db, userId }) => buildZones(db, userId));
