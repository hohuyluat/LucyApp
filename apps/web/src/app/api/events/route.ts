import { EventsBody, ingestClientEvents } from "@/server/analytics";
import { route } from "@/server/http";
import { getUser } from "@/server/users";

export const POST = route({ body: EventsBody, limit: [60, 60_000] }, async ({ db, userId }, b) => {
  const u = await getUser(db, userId);
  return ingestClientEvents(db, u, b.events);
});
