import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { financeData } from "@/lib/server/delivery/finance";
import { invoiceState, periodReport } from "@/lib/delivery/finance";
import { DPage, Kpi, Panel, Empty, money } from "@/components/delivery/ui";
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
  const allTime = periodReport(f.invoices, f.payments, f.expenses, new Date(0), new Date(8.64e15));
  const ar = invoices.reduce((t, x) => t + x.outstanding, 0);
  const cat = allTime.byCategory;
  const ledger = [
    ...f.rows.payments.map((p) => ({ at: p.date, kind: "Payment received", text: `${f.rows.invoices.find((i) => i.id === p.invoiceId)?.number ?? "Invoice"} · ${p.method || "—"}`, amount: p.amount })),
    ...f.rows.expenses.map((e) => ({ at: e.date, kind: "Expense", text: `${e.category.toLowerCase()}${e.vendor ? ` · ${e.vendor}` : ""}`, amount: -e.amount })),
  ].sort((a, b) => +b.at - +a.at).slice(0, 25);
  return (
    <DPage title="Finances" description="Income, receivables, expenses and every money movement. Management reporting only — not an accounting or tax system.">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 2xl:grid-cols-8">
        <Kpi label="Total income" value={money(allTime.invoiced)} hint="Issued invoices, ex. tax" />
        <Kpi label="Received" value={money(allTime.received)} />
        <Kpi label="Total expenses" value={money(allTime.expenses)} />
        <Kpi label="Net profit" value={money(allTime.netOperatingProfit)} tone={allTime.netOperatingProfit < 0 ? "bad" : "default"} />
        <Kpi label="Accounts receivable" value={money(ar)} hint={`${invoices.filter((i) => i.status === "OVERDUE").length} overdue`} tone={invoices.some((i) => i.status === "OVERDUE") ? "bad" : "default"} />
        <Kpi label="Payroll" value={money(cat.PAYROLL)} />
        <Kpi label="Vehicle costs" value={money(cat.FUEL + cat.MAINTENANCE + cat.INSURANCE)} hint="Fuel, maintenance, insurance" />
        <Kpi label="Other expenses" value={money(cat.EQUIPMENT + cat.SOFTWARE + cat.ADMIN + cat.OTHER)} />
      </div>
      <Invoices invoices={invoices} clients={clients} contracts={contracts.map((k) => ({ id: k.id, name: k.title, clientId: k.clientId, monthlyValue: k.monthlyValue }))} nextNumber={nextNumber} />
      <div className="grid gap-6 2xl:grid-cols-2">
        <Expenses expenses={expenses} contracts={contracts.map((k) => ({ id: k.id, name: k.title }))} />
        <Panel title="Financial transactions" description="Payments received and expenses, newest first" flush>
          {ledger.length === 0 ? <Empty text="No transactions yet." /> : <table className="w-full text-sm"><tbody className="divide-y divide-border">{ledger.map((l, i) => <tr key={i}><td className="px-5 py-2 text-muted">{l.at.toLocaleDateString("en-CA")}</td><td className="px-3 py-2">{l.kind}</td><td className="px-3 py-2 text-muted">{l.text}</td><td className={`px-5 py-2 text-right font-medium tabular-nums ${l.amount < 0 ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{l.amount < 0 ? "−" : "+"}{money(Math.abs(l.amount))}</td></tr>)}</tbody></table>}
        </Panel>
      </div>
    </DPage>
  );
}
