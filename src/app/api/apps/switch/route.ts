import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { switchTarget, type AppKey } from "@/lib/server/delivery/apps";

export const dynamic = "force-dynamic";

/** App switcher: GET /api/apps/switch?to=delivery|webscout */
export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get("to");
  if (to !== "delivery" && to !== "webscout") return NextResponse.json({ error: "Unknown app" }, { status: 400 });
  const base = env.appUrl();
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login", base));
  const t = await switchTarget(to as AppKey, user.id);
  return NextResponse.redirect(t.local ? new URL(t.path, base) : t.url);
}
