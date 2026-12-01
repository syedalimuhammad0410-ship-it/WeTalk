import { pageContext } from "@/lib/server/page";
import { ensureDeliveryWorkspace } from "@/lib/server/delivery/leads";
import { DeliveryShell } from "@/components/delivery/delivery-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Delivery AI", template: "%s · Delivery AI" } };

/** Delivery AI: its own layout, navigation and data, signed in with the same WebScout account. */
export default async function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const ctx = await pageContext();
  await ensureDeliveryWorkspace(ctx.workspace.id, ctx.workspace.name);
  return <DeliveryShell user={{ name: ctx.user.name }} workspace={{ name: ctx.workspace.name }}>{children}</DeliveryShell>;
}
