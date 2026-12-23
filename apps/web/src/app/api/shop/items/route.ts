import { listShop } from "@/server/shop";
import { route } from "@/server/http";

export const GET = route({}, async ({ db, userId }) => listShop(db, userId));
