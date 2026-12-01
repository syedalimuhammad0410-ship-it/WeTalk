import { redirect } from "next/navigation";
import { getAuthContext, getSessionUser } from "@/lib/server/auth";
import { getSubscription } from "@/lib/server/billing";
import { paypalConfig } from "@/lib/server/paypal";
import { can } from "@/lib/permissions";
import { PLAN_IDS } from "@/lib/plans";
import { Checkout } from "@/components/billing/checkout";

export const metadata = { title: "Choose your plan" };
export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string; cycle?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect(`/signup?next=${encodeURIComponent(`/checkout?plan=${sp.plan ?? "FREE"}&cycle=${sp.cycle ?? "MONTHLY"}`)}`);
  const ctx = await getAuthContext();
  const sub = ctx ? await getSubscription(ctx.workspace.id) : null;
  const plan = (PLAN_IDS as readonly string[]).includes((sp.plan ?? "").toUpperCase()) ? (sp.plan!.toUpperCase() as (typeof PLAN_IDS)[number]) : null;
  // "Start free" is for new accounts. Someone who already has a set-up workspace on a paid plan goes to their
  // dashboard instead of a plan picker that could downgrade them.
  if (ctx?.workspace.onboardingCompleted && sub && sub.plan !== "FREE" && (plan === "FREE" || plan === null)) redirect("/dashboard");
  const pp = paypalConfig(); // only the public client id reaches the browser
  return (
    <Checkout
      userName={user.name}
      hasWorkspace={Boolean(ctx)}
      workspaceName={ctx?.workspace.name ?? null}
      canManage={ctx ? can(ctx.role, "users.manage") : true}
      currentPlan={sub?.plan ?? null}
      onboardingDone={Boolean(ctx?.workspace.onboardingCompleted)}
      initialPlan={plan ?? (sub ? null : "FREE")}
      initialCycle={sp.cycle?.toUpperCase() === "YEARLY" ? "YEARLY" : "MONTHLY"}
      paypal={pp.enabled ? { clientId: pp.clientId, currency: pp.currency, live: pp.mode === "live" } : null}
      billingCurrency={pp.currency}
    />
  );
}
