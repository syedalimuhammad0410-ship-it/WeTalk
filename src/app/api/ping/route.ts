import { NextResponse } from "next/server";
import { kickRunner } from "@/lib/server/jobs/runner";

export const dynamic = "force-dynamic";

/**
 * Public keep-alive endpoint. On hosts that sleep when idle (e.g. Render's free
 * plan), an external scheduler can call this every few minutes; it also wakes
 * the in-process background job runner. Returns only the deployed commit (short
 * hash, set by Render) so a deploy can be confirmed after each push.
 */
export function GET() {
  kickRunner();
  const commit = process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null;
  return NextResponse.json({ ok: true, commit });
}
