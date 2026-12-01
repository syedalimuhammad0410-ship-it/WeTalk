import { notFound } from "next/navigation";
import { Construction } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { DELIVERY_PLACEHOLDERS } from "@/lib/delivery/nav";

/** Sections that are on the plan but not built yet: an honest notice, no fake data or dead buttons. */
export default async function DeliverySectionPage({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = await params;
  const page = DELIVERY_PLACEHOLDERS[`/delivery/${section.join("/")}`];
  if (!page) notFound();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery AI" title={page.label} description={page.about} />
      <EmptyState icon={<Construction className="h-6 w-6" />} title="Not built yet" description={`This page is scheduled for build phase ${page.phase}. Nothing here is live yet, and no sample numbers are shown.`} />
    </div>
  );
}
