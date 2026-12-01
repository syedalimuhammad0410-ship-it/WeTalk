import { pageContext } from "@/lib/server/page";
import { PageHeader } from "@/components/ui/misc";
import { DeliverySearchForm } from "@/components/delivery/search-form";

export const metadata = { title: "New lead search" };

export default async function NewDeliverySearchPage() {
  await pageContext();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Leads" title="New courier lead search" description="Pick industries and places. Delivery AI creates a task ID; give it to your own Claude and the researched, scored prospects come back here." />
      <DeliverySearchForm />
    </div>
  );
}
