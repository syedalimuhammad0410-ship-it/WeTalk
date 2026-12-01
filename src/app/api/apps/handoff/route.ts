import { NextResponse, type NextRequest } from "next/server";
import { createSession, setSessionCookie } from "@/lib/server/auth";
import { clientIp } from "@/lib/server/api";
import { env } from "@/lib/server/env";
import { redeemHandoff } from "@/lib/server/delivery/apps";
import { logActivity } from "@/lib/server/activity";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Receives a one-time login handoff from the other app (different URL) and signs the user in here. */
export async function GET(req: NextRequest) {
  const base = env.appUrl();
  const r = await redeemHandoff(req.nextUrl.searchParams.get("t") ?? "");
  if (!r) return NextResponse.redirect(new URL("/login", base));
  const s = await createSession(r.userId, { ip: clientIp(req), userAgent: req.headers.get("user-agent") });
  await setSessionCookie(s.token, s.expiresAt);
  const m = await db.workspaceMember.findFirst({ where: { userId: r.userId }, select: { workspaceId: true } });
  if (m) await logActivity({ workspaceId: m.workspaceId, userId: r.userId, action: "auth.app_handoff", summary: `Signed in through the app switcher (${r.path})` });
  return NextResponse.redirect(new URL(r.path, base));
}
