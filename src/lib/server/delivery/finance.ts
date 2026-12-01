import "../guard";
import * as z from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "../../db";
import { AppError } from "../errors";
import { logActivity } from "../activity";
import { EXPENSE_CATEGORIES, invoiceState, type Expense, type Invoice, type Payment } from "../../delivery/finance";

/**
 * Delivery AI finances (spec Part 9): invoices, payments and expenses, all audit-logged. Issuing an invoice
 * and recording a payment are confirmed financial actions; issued invoices are voided, never deleted.
 */
type Ctx = { workspaceId: string; userId: string };
const log = (c: Ctx, action: string, summary: string, details?: Prisma.InputJsonValue) => logActivity({ workspaceId: c.workspaceId, userId: c.userId, action: `delivery.${action}`, summary, details });
const money = z.coerce.number().min(0).max(100_000_000);
const confirm = (ok: boolean, what: string) => { if (!ok) throw new AppError("VALIDATION", `${what} is a financial action — confirm it first.`); };

export const InvoiceInput = z.object({
  number: z.string().trim().min(1).max(40),
  clientId: z.string().min(5).max(40),
  contractId: z.string().min(5).max(40).optional().nullable(),
  issueDate: z.coerce.date(),
  dueDate: z.coerce.date(),
  amount: money,
  tax: money.default(0),
  description: z.string().trim().max(2000).default(""),
}).refine((i) => i.dueDate >= i.issueDate, { message: "The due date must be on or after the issue date.", path: ["dueDate"] });
export const PaymentInput = z.object({ invoiceId: z.string().min(5).max(40), date: z.coerce.date(), amount: money.refine((n) => n > 0, "Amount must be more than 0"), method: z.string().trim().max(60).default(""), reference: z.string().trim().max(120).optional().nullable() });
export const ExpenseInput = z.object({ date: z.coerce.date(), category: z.enum(EXPENSE_CATEGORIES), amount: money.refine((n) => n > 0, "Amount must be more than 0"), vendor: z.string().trim().max(200).default(""), contractId: z.string().min(5).max(40).optional().nullable(), notes: z.string().trim().max(2000).optional().nullable() });

async function check(c: Ctx, clientId: string, contractId?: string | null) {
  const client = await db.deliveryClient.findFirst({ where: { id: clientId, workspaceId: c.workspaceId }, select: { name: true } });
  if (!client) throw new AppError("NOT_FOUND", "Client not found.");
  if (contractId && !(await db.deliveryContract.findFirst({ where: { id: contractId, workspaceId: c.workspaceId, clientId }, select: { id: true } }))) throw new AppError("VALIDATION", "That contract doesn't belong to this client.");
  return client;
}

async function invoiceFor(c: Ctx, id: string) {
  const inv = await db.deliveryInvoice.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { payments: true } });
  if (!inv) throw new AppError("NOT_FOUND", "Invoice not found.");
  return inv;
}

export async function createInvoice(c: Ctx, input: z.infer<typeof InvoiceInput>) {
  const client = await check(c, input.clientId, input.contractId);
  if (await db.deliveryInvoice.findUnique({ where: { workspaceId_number: { workspaceId: c.workspaceId, number: input.number } } })) throw new AppError("CONFLICT", `Invoice number ${input.number} is already used.`);
  const inv = await db.deliveryInvoice.create({ data: { ...input, contractId: input.contractId ?? null, workspaceId: c.workspaceId } });
  await log(c, "invoice_drafted", `Drafted invoice ${inv.number} for ${client.name} ($${(inv.amount + inv.tax).toFixed(2)})`, { invoiceId: inv.id });
  return inv;
}

export async function updateInvoice(c: Ctx, id: string, input: z.infer<typeof InvoiceInput>) {
  const cur = await invoiceFor(c, id);
  if (cur.issuedAt) throw new AppError("CONFLICT", "Issued invoices can't be edited. Void it and issue a new one.");
  await check(c, input.clientId, input.contractId);
  const inv = await db.deliveryInvoice.update({ where: { id }, data: { ...input, contractId: input.contractId ?? null } });
  await log(c, "invoice_edited", `Edited draft invoice ${inv.number}`, { invoiceId: id });
  return inv;
}

export async function issueInvoice(c: Ctx, id: string, confirmed: boolean) {
  confirm(confirmed, "Issuing an invoice");
  const cur = await invoiceFor(c, id);
  if (cur.voidedAt) throw new AppError("CONFLICT", "This invoice was voided.");
  if (cur.issuedAt) return cur;
  const inv = await db.deliveryInvoice.update({ where: { id }, data: { issuedAt: new Date() } });
  await log(c, "invoice_issued", `Issued invoice ${inv.number} ($${(inv.amount + inv.tax).toFixed(2)}, due ${inv.dueDate.toLocaleDateString("en-CA")})`, { invoiceId: id });
  return inv;
}

export async function voidInvoice(c: Ctx, id: string, reason: string, confirmed: boolean) {
  confirm(confirmed, "Voiding an invoice");
  const cur = await invoiceFor(c, id);
  if (cur.payments.length) throw new AppError("CONFLICT", "This invoice has payments recorded. Remove them first.");
  const inv = await db.deliveryInvoice.update({ where: { id }, data: { voidedAt: new Date(), voidReason: reason.slice(0, 500) || null } });
  await log(c, "invoice_voided", `Voided invoice ${inv.number}${reason ? `: ${reason}` : ""}`, { invoiceId: id });
  return inv;
}

/** Only drafts can be deleted (confirmed); issued invoices stay for the record. */
export async function deleteDraftInvoice(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const cur = await invoiceFor(c, id);
  if (cur.issuedAt) throw new AppError("CONFLICT", "Issued invoices can't be deleted — void it instead.");
  await db.deliveryInvoice.delete({ where: { id } });
  await log(c, "invoice_deleted", `Deleted draft invoice ${cur.number}`, { invoiceId: id });
}

export async function recordPayment(c: Ctx, input: z.infer<typeof PaymentInput>, confirmed: boolean) {
  confirm(confirmed, "Recording a payment");
  const inv = await invoiceFor(c, input.invoiceId);
  if (!inv.issuedAt || inv.voidedAt) throw new AppError("VALIDATION", "Payments can only be recorded on issued, non-void invoices.");
  const s = invoiceState(toInvoice(inv), inv.payments.map(toPayment), new Date(8.64e15));
  if (input.amount > s.outstanding + 0.005) throw new AppError("VALIDATION", `That's more than the $${s.outstanding.toFixed(2)} still owed on invoice ${inv.number}.`);
  const p = await db.deliveryPayment.create({ data: { ...input, reference: input.reference ?? null, workspaceId: c.workspaceId } });
  await log(c, "payment_recorded", `Recorded $${p.amount.toFixed(2)} received on invoice ${inv.number}`, { invoiceId: inv.id, paymentId: p.id });
  return p;
}

export async function deletePayment(c: Ctx, id: string, confirmed: boolean) {
  confirm(confirmed, "Removing a payment");
  const p = await db.deliveryPayment.findFirst({ where: { id, workspaceId: c.workspaceId }, include: { invoice: { select: { number: true } } } });
  if (!p) throw new AppError("NOT_FOUND", "Payment not found.");
  await db.deliveryPayment.delete({ where: { id } });
  await log(c, "payment_removed", `Removed a $${p.amount.toFixed(2)} payment from invoice ${p.invoice.number}`, { paymentId: id });
}

export async function saveExpense(c: Ctx, input: z.infer<typeof ExpenseInput>, id?: string) {
  if (input.contractId && !(await db.deliveryContract.findFirst({ where: { id: input.contractId, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Contract not found.");
  const data = { ...input, contractId: input.contractId ?? null, notes: input.notes ?? null };
  if (id && !(await db.deliveryExpense.findFirst({ where: { id, workspaceId: c.workspaceId }, select: { id: true } }))) throw new AppError("NOT_FOUND", "Expense not found.");
  const e = id ? await db.deliveryExpense.update({ where: { id }, data }) : await db.deliveryExpense.create({ data: { ...data, workspaceId: c.workspaceId } });
  await log(c, id ? "expense_edited" : "expense_added", `${id ? "Edited" : "Added"} ${e.category.toLowerCase()} expense $${e.amount.toFixed(2)}${e.vendor ? ` (${e.vendor})` : ""}`, { expenseId: e.id });
  return e;
}

export async function deleteExpense(c: Ctx, id: string, confirmed: boolean) {
  if (!confirmed) throw new AppError("VALIDATION", "Confirm the deletion first.");
  const e = await db.deliveryExpense.findFirst({ where: { id, workspaceId: c.workspaceId } });
  if (!e) throw new AppError("NOT_FOUND", "Expense not found.");
  await db.deliveryExpense.delete({ where: { id } });
  await log(c, "expense_deleted", `Deleted ${e.category.toLowerCase()} expense $${e.amount.toFixed(2)}`, { expenseId: id });
}

const toInvoice = (i: { id: string; clientId: string; contractId: string | null; issueDate: Date; dueDate: Date; amount: number; tax: number; issuedAt: Date | null; voidedAt: Date | null }): Invoice => ({ id: i.id, clientId: i.clientId, contractId: i.contractId, issueDate: i.issueDate, dueDate: i.dueDate, amount: i.amount, tax: i.tax, issuedAt: i.issuedAt, voidedAt: i.voidedAt });
const toPayment = (p: { invoiceId: string; date: Date; amount: number }): Payment => ({ invoiceId: p.invoiceId, date: p.date, amount: p.amount });

/** Everything the analytics pages need, as engine inputs. */
export async function financeData(workspaceId: string) {
  const [invoices, payments, expenses, contracts] = await Promise.all([
    db.deliveryInvoice.findMany({ where: { workspaceId }, orderBy: { issueDate: "desc" } }),
    db.deliveryPayment.findMany({ where: { workspaceId }, orderBy: { date: "desc" } }),
    db.deliveryExpense.findMany({ where: { workspaceId }, orderBy: { date: "desc" } }),
    db.deliveryContract.findMany({ where: { workspaceId }, select: { id: true, clientId: true } }),
  ]);
  return {
    rows: { invoices, payments, expenses },
    invoices: invoices.map(toInvoice),
    payments: payments.map(toPayment),
    expenses: expenses.map((e): Expense => ({ date: e.date, category: e.category as Expense["category"], amount: e.amount, contractId: e.contractId })),
    contractClient: Object.fromEntries(contracts.map((k) => [k.id, k.clientId])) as Record<string, string>,
  };
}
