import { NextResponse } from "next/server";
import { exportData } from "@/server/account";
import { route } from "@/server/http";

export const GET = route({ limit: [5, 3600_000] }, async ({ db, userId }) => {
  const data = await exportData(db, userId);
  return new NextResponse(JSON.stringify(data), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="lucy-data.json"' } });
});
