import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader, Card } from "@/components/ui/misc";
import { Documents } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Business documents" };

export default async function DocumentsPage() {
  const ctx = await pageContext();
  const docs = await db.deliveryDocument.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, kind: true, size: true, createdAt: true, contract: { select: { title: true } } } });
  const list = docs.map((d) => ({ id: d.id, name: d.name, kind: d.kind, size: d.size, createdAt: d.createdAt.toISOString(), contractTitle: d.contract?.title ?? null }));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Operations" title="Business documents" description="Contracts, insurance, licences and other documents. Files added on a contract's page are listed here too." />
      <Card className="p-5"><Documents docs={list} /></Card>
    </div>
  );
}
