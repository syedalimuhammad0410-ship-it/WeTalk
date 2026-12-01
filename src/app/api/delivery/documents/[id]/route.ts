import * as z from "zod";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { api, parseBody } from "@/lib/server/api";
import { AppError } from "@/lib/server/errors";
import { deleteDocument } from "@/lib/server/delivery/contracts";

/** Download (workspace members only). */
export const GET = api({ permission: "leads.view" }, async (_req, ctx, p) => {
  const doc = await db.deliveryDocument.findFirst({ where: { id: p.id, workspaceId: ctx.workspace.id } });
  if (!doc) throw new AppError("NOT_FOUND", "Document not found.");
  return new NextResponse(Buffer.from(doc.data), { headers: { "Content-Type": doc.mimeType, "Content-Disposition": `attachment; filename="${doc.name.replace(/["\\r\n]/g, "_")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});

export const DELETE = api({ permission: "leads.delete" }, async (req, ctx, p) => {
  const b = await parseBody(req, z.object({ confirmed: z.boolean() }));
  await deleteDocument({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, p.id!, b.confirmed);
  return { ok: true };
});
