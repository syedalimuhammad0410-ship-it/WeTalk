import { NextResponse } from "next/server";
import { api } from "@/lib/server/api";
import { financeData } from "@/lib/server/delivery/finance";
import { EXPENSE_CATEGORIES, periodReport, periods, type Granularity } from "@/lib/delivery/finance";

/** CSV export of the period reports: GET /api/delivery/reports?g=month|quarter|year */
export const GET = api({ permission: "leads.view" }, async (req, ctx) => {
  const g = (["month", "quarter", "year"].includes(req.nextUrl.searchParams.get("g") ?? "") ? req.nextUrl.searchParams.get("g") : "month") as Granularity;
  const d = await financeData(ctx.workspace.id);
  const rows = periods(g, g === "month" ? 12 : g === "quarter" ? 8 : 3).map((p) => ({ p, r: periodReport(d.invoices, d.payments, d.expenses, p.from, p.to) }));
  const head = ["Period", "Invoiced (ex. tax)", "Received", "Expenses", ...EXPENSE_CATEGORIES.map((c) => c.toLowerCase()), "Gross profit", "Net operating profit", "Cash flow"];
  const lines = [head, ...rows.map(({ p, r }) => [p.label, r.invoiced, r.received, r.expenses, ...EXPENSE_CATEGORIES.map((c) => r.byCategory[c]), r.grossProfit, r.netOperatingProfit, r.cashFlow])];
  const csv = lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="delivery-ai-${g}-report.csv"` } });
});
