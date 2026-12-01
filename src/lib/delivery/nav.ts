/** Delivery AI navigation (owner's spec Part 4). `phase` marks pages not built yet (honest placeholder). */
export type DeliveryPage = { href: string; label: string; phase?: number; about?: string };
export type DeliverySection = { label: string; icon: "leads" | "analytics" | "operations" | "tracking" | "assistant" | "settings"; href?: string; items?: DeliveryPage[]; phase?: number; about?: string };

export const DELIVERY_NAV: DeliverySection[] = [
  { label: "Delivery Leads", icon: "leads", href: "/delivery/leads" },
  {
    label: "Delivery Analytics", icon: "analytics",
    items: [
      { href: "/delivery/analytics/overview", label: "Business overview", phase: 7, about: "Leads, clients, contracts, recurring revenue, expenses, staff, vehicles and alerts — all from real records." },
      { href: "/delivery/analytics/finances", label: "Finances", phase: 7, about: "Revenue, invoices, payments, payroll, fuel, insurance, maintenance and other expenses; invoiced vs received." },
      { href: "/delivery/analytics/revenue", label: "Revenue", phase: 7, about: "Invoiced and received revenue by month, client and contract." },
      { href: "/delivery/analytics/expenses", label: "Expenses", phase: 7, about: "Operating expenses by category, editable by you and the authorised assistant." },
      { href: "/delivery/analytics/reports", label: "Profit & reports", phase: 7, about: "Gross vs net operating profit, cash flow, monthly / quarterly / annual reports." },
      { href: "/delivery/analytics/clients", label: "Client performance", phase: 7, about: "Revenue, cost and margin per client and contract." },
      { href: "/delivery/analytics/forecasts", label: "Forecasts", phase: 7, about: "Clearly labelled estimates of contract revenue, payroll, vehicle costs, profit, staffing and vehicle needs." },
    ],
  },
  {
    label: "Delivery Operations", icon: "operations",
    items: [
      { href: "/delivery/operations/contracts", label: "Contracts", phase: 6, about: "Active, upcoming, expired and cancelled contracts with detailed profiles, renewals, documents and assignments." },
      { href: "/delivery/operations/clients", label: "Clients", phase: 6, about: "Clients converted from Delivery Leads without re-typing, with their contracts and contacts." },
      { href: "/delivery/operations/employees", label: "Employees", phase: 8, about: "Private employee profiles: contact, position, pay, availability, licences, documents, assignments." },
      { href: "/delivery/operations/vehicles", label: "Vehicles", phase: 8, about: "Registration, capacity, driver, insurance expiry, maintenance, fuel costs and availability." },
      { href: "/delivery/operations/scheduling", label: "Scheduling", phase: 8, about: "Visual schedule with conflict checks — never assigns into a conflict silently." },
      { href: "/delivery/operations/communications", label: "Employee communications", phase: 9, about: "WhatsApp-style conversations and notifications through your existing Claude computer-use session, with Claude / human-takeover / approval modes." },
      { href: "/delivery/operations/tasks", label: "Operational tasks", phase: 9, about: "Admin and operations tasks handled through the Claude task-ID bridge." },
      { href: "/delivery/operations/documents", label: "Business documents", phase: 6, about: "Contracts, insurance, licences and other business documents." },
    ],
  },
  { label: "Delivery Tracking", icon: "tracking", href: "/delivery/tracking", phase: 10, about: "Interactive map of planned routes, pickups, drop-offs and statuses. Manual routes and labelled demo data first; no fake live GPS." },
  { label: "AI Assistant", icon: "assistant", href: "/delivery/assistant", phase: 11, about: "Universal assistant across Delivery AI and WebScout AI, working through your own Claude via task IDs." },
  { label: "Settings", icon: "settings", href: "/delivery/settings" },
];

/** Placeholder pages, keyed by path. */
export const DELIVERY_PLACEHOLDERS: Record<string, { label: string; phase: number; about: string }> = Object.fromEntries(
  DELIVERY_NAV.flatMap((s) => [...(s.items ?? []), ...(s.href && s.phase ? [{ href: s.href, label: s.label, phase: s.phase, about: s.about }] : [])])
    .filter((p) => p.phase)
    .map((p) => [p.href, { label: p.label, phase: p.phase!, about: p.about ?? "" }]),
);
