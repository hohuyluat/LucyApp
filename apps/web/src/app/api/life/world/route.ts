import { lifeWorld } from "@/server/life";
import { route } from "@/server/http";

export const GET = route({ limit: [30, 60_000] }, async () => lifeWorld());
