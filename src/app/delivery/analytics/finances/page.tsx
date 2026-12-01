import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { invoiceState } from "@/lib/delivery/finance";
import { PageHeader } from "@/components/ui/misc";
import { Expenses, Invoices } from "@/components/delivery/finance-ui";

export const metadata = { title: "Finances" };

export default async function FinancesPage() {
  const ctx = await pageContext();
  const [f, clients, contracts] = await Promise.all([
    financeData(ctx.workspace.id),
    db.deliveryClient.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.deliveryContract.findMany({ where: { workspaceId: ctx.workspace.id, cancelledAt: null }, orderBy: { title: "asc" }, select: { id: true, title: true, clientId: true, monthlyValue: true } }),
  ]);
  const names = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  const invoices = f.rows.invoices.map((r, idx) => {
    const s = invoiceState(f.invoices[idx]!, f.payments);
    return { id: r.id, number: r.number, clientId: r.clientId, clientName: names[r.clientId] ?? "—", contractId: r.contractId, issueDate: r.issueDate.toISOString(), dueDate: r.dueDate.toISOString(), amount: r.amount, tax: r.tax, description: r.description, ...s, payments: f.rows.payments.filter((p) => p.invoiceId === r.id).map((p) => ({ id: p.id, date: p.date.toISOString(), amount: p.amount, method: p.method, reference: p.reference })) };
  });
  const nums = f.rows.invoices.map((i) => Number(i.number.replace(/\D+/g, "")) || 0);
  const nextNumber = `INV-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, "0")}`;
  const expenses = f.rows.expenses.map((e) => ({ id: e.id, date: e.date.toISOString(), category: e.category, amount: e.amount, vendor: e.vendor, contractId: e.contractId, notes: e.notes }));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Delivery Analytics" title="Finances" description="Invoices, payments received and operating expenses. Management reporting only — not an accounting or tax system." />
      <Invoices invoices={invoices} clients={clients} contracts={contracts.map((k) => ({ id: k.id, name: k.title, clientId: k.clientId, monthlyValue: k.monthlyValue }))} nextNumber={nextNumber} />
      <Expenses expenses={expenses} contracts={contracts.map((k) => ({ id: k.id, name: k.title }))} />
    </div>
  );
}
