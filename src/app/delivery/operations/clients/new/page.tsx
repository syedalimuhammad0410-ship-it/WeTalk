import Link from "next/link";
import { pageContext } from "@/lib/server/page";
import { PageHeader } from "@/components/ui/misc";
import { ClientForm } from "@/components/delivery/contracts-ui";

export const metadata = { title: "Add client" };

export default async function NewClientPage() {
  await pageContext();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader eyebrow={<Link href="/delivery/operations/clients" className="hover:underline">Clients</Link>} title="Add client" description="For clients that didn't come through Delivery Leads. Leads are converted from their own page." />
      <ClientForm />
    </div>
  );
}
