import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { PageHeader } from "@/components/ui/misc";
import { DeliverySettingsForm } from "@/components/delivery/settings-form";

export const metadata = { title: "Settings" };

export default async function DeliverySettingsPage() {
  const ctx = await pageContext();
  const dw = await db.deliveryWorkspace.findUniqueOrThrow({ where: { workspaceId: ctx.workspace.id } });
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader eyebrow="Delivery AI" title="Settings" description="Your courier company profile. Claude reads it in every Delivery AI task brief." />
      <DeliverySettingsForm initial={{ companyName: dw.companyName, homeBase: dw.homeBase, serviceArea: dw.serviceArea }} />
    </div>
  );
}
