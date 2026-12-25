import { examInfo } from "@/server/exam";
import { route } from "@/server/http";

export const GET = route({ limit: [60, 60_000] }, async ({ db, userId }) => examInfo(db, userId));
