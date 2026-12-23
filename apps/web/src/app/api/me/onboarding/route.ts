import { completeOnboarding } from "@/server/users";
import { route } from "@/server/http";

export const POST = route({ limit: [10, 60_000] }, async ({ db, userId }) => completeOnboarding(db, userId));
