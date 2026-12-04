import { api } from "@/lib/server/api";
import { AppError } from "@/lib/server/errors";
import { addDocument } from "@/lib/server/delivery/contracts";

/** Multipart upload: file, kind, contractId (optional). */
export const POST = api({ permission: "leads.edit" }, async (req, ctx) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) throw new AppError("VALIDATION", "Choose a file to upload.");
  const contractId = String(form.get("contractId") ?? "") || null;
  const doc = await addDocument({ workspaceId: ctx.workspace.id, userId: ctx.user.id }, { contractId, employeeId: String(form.get("employeeId") ?? "") || null, vehicleId: String(form.get("vehicleId") ?? "") || null, clientId: String(form.get("clientId") ?? "") || null, name: file.name, kind: String(form.get("kind") ?? "OTHER"), mimeType: file.type, data: Buffer.from(await file.arrayBuffer()) });
  return { document: doc };
});
