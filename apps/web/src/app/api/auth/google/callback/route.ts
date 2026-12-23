import { NextResponse, type NextRequest } from "next/server";
import { exchangeGoogleCode, googleEnabled, loginWithGoogle } from "@/server/auth";
import { getDb } from "@/server/db";
import { setAuthCookies } from "@/server/http";
import { env } from "@/server/env";

export async function GET(req: NextRequest) {
  const back = (err?: string) => NextResponse.redirect(`${env().APP_ORIGIN}/${err ? `?auth_error=${encodeURIComponent(err)}` : ""}`);
  if (!googleEnabled()) return back("disabled");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = req.cookies.get("lucy_oauth_state")?.value;
  if (!code || !state || !saved || state !== saved) return back("state");
  try {
    const profile = await exchangeGoogleCode(code);
    const { tokens } = await loginWithGoogle(await getDb(), profile);
    const res = setAuthCookies(back(), tokens);
    res.cookies.set("lucy_oauth_state", "", { path: "/api/auth/google", maxAge: 0 });
    return res;
  } catch {
    return back("failed");
  }
}
