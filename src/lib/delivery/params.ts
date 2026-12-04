import * as z from "zod";
import { CARGO, REQUIREMENTS } from "./industries";

const text = (max: number) => z.string().trim().min(1).max(max);

/** Parameters of a DELIVERY_LEADS Claude task (the Delivery Leads search form). */
export const DeliveryLeadsParams = z.object({
  industries: z.array(z.object({ category: text(80), subcategories: z.array(text(120)).max(60).default([]) })).min(1, "Pick at least one industry.").max(20),
  locations: z.array(text(120)).min(1, "Add at least one location.").max(10),
  radiusKm: z.coerce.number().int().min(0).max(500).default(0),
  count: z.coerce.number().int().min(1).max(500).default(25),
  minScore: z.coerce.number().int().min(0).max(100).default(50),
  requirements: z.array(z.enum(REQUIREMENTS.map((r) => r.key) as [string, ...string[]])).default([]),
  cargo: z.array(z.enum(CARGO.map((c) => c.key) as [string, ...string[]])).default([]),
  notes: z.string().trim().max(2000).default(""),
});
export type DeliveryLeadsParamsT = z.infer<typeof DeliveryLeadsParams>;

/** Parameters of a DELIVERY_SALES task: estimate + email sequence + phone script per prospect. */
export const DeliverySalesParams = z.object({
  leadIds: z.array(z.string().min(5).max(40)).max(25).default([]),
  /** Pick this many of the best qualified prospects that have no sales materials yet. */
  pickBest: z.coerce.number().int().min(0).max(25).default(0),
  estimate: z.boolean().default(true),
  email: z.boolean().default(true),
  phone: z.boolean().default(true),
  notes: z.string().trim().max(2000).default(""),
});
export type DeliverySalesParamsT = z.infer<typeof DeliverySalesParams>;

/** Owner-facing task status labels (spec Part 3) for the stored ClaudeTask status. */
export function taskStatusLabel(status: string, claimed: boolean) {
  if (status === "QUEUED") return claimed ? "Connected" : "Awaiting Claude connection";
  return ({ RUNNING: "Running", PAUSED: "Paused", COMPLETED: "Completed", FAILED: "Failed", CANCELLED: "Cancelled", WAITING_APPROVAL: "Waiting for approval" } as Record<string, string>)[status] ?? status;
}

/** Delivery tasks that were never picked up expire after this many days. */
export const DELIVERY_TASK_EXPIRY_DAYS = 14;

/** DELIVERY_MESSAGE: the owner asks their own Claude (computer use) to send one message to an employee. */
export const DeliveryMessageParams = z.object({
  employeeId: z.string().min(5).max(40),
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL", "PHONE", "NOTE"]),
  body: z.string().trim().min(1).max(4000),
});

/** DELIVERY_ASSISTANT: a request to the AI Assistant, answered by the owner's Claude with read access to Delivery AI. */
export const DeliveryAssistantParams = z.object({
  request: z.string().trim().min(3).max(4000),
});
