import { feedbackSummary } from "@/server/reports";
import { route } from "@/server/http";

export const GET = route({ admin: true }, async ({ db }) => feedbackSummary(db));
