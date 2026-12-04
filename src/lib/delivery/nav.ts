/** Delivery AI navigation (owner's spec): every item is its own route and page. */
export type NavIcon =
  | "overview" | "leads" | "analytics" | "finances" | "revenue" | "expenses" | "reports" | "clientPerf" | "forecasts"
  | "contracts" | "clients" | "employees" | "vehicles" | "scheduling" | "tasks" | "comms" | "documents" | "tracking" | "assistant" | "settings";
export type NavItem = { href: string; label: string; icon: NavIcon; exact?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const DELIVERY_NAV: NavGroup[] = [
  { label: "Workspace", items: [{ href: "/delivery", label: "Business Overview", icon: "overview", exact: true }] },
  { label: "Sales", items: [{ href: "/delivery/prospecting", label: "Lead Discovery", icon: "tracking", exact: true }, { href: "/delivery/prospecting/live", label: "Live Research", icon: "analytics" }, { href: "/delivery/leads", label: "Delivery Leads", icon: "leads" }] },
  {
    label: "Analytics",
    items: [
      { href: "/delivery/analytics/overview", label: "Business Overview", icon: "analytics" },
      { href: "/delivery/analytics/finances", label: "Finances", icon: "finances" },
      { href: "/delivery/analytics/revenue", label: "Revenue", icon: "revenue" },
      { href: "/delivery/analytics/expenses", label: "Expenses", icon: "expenses" },
      { href: "/delivery/analytics/reports", label: "Profit & Reports", icon: "reports" },
      { href: "/delivery/analytics/clients", label: "Client Performance", icon: "clientPerf" },
      { href: "/delivery/analytics/forecasts", label: "Forecasts", icon: "forecasts" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/delivery/operations/contracts", label: "Contracts", icon: "contracts" },
      { href: "/delivery/operations/clients", label: "Clients", icon: "clients" },
      { href: "/delivery/operations/employees", label: "Employees", icon: "employees" },
      { href: "/delivery/operations/vehicles", label: "Vehicles", icon: "vehicles" },
      { href: "/delivery/operations/scheduling", label: "Scheduling", icon: "scheduling" },
      { href: "/delivery/operations/tasks", label: "Operational Tasks", icon: "tasks" },
      { href: "/delivery/operations/communications", label: "Employee Communications", icon: "comms" },
      { href: "/delivery/operations/documents", label: "Business Documents", icon: "documents" },
    ],
  },
  { label: "Tracking", items: [{ href: "/delivery/tracking", label: "Delivery Tracking", icon: "tracking" }] },
  { label: "Intelligence", items: [{ href: "/delivery/assistant", label: "AI Assistant", icon: "assistant" }] },
  { label: "System", items: [{ href: "/delivery/integrations", label: "Integrations", icon: "documents" }, { href: "/delivery/settings", label: "Settings", icon: "settings" }] },
];

export const isActive = (pathname: string, item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

/** The nav item (and its group) for a path — used for the page title and breadcrumb. */
export function navFor(pathname: string) {
  let best: { group: string; item: NavItem } | null = null;
  for (const g of DELIVERY_NAV) for (const i of g.items) if (isActive(pathname, i) && (!best || i.href.length > best.item.href.length)) best = { group: g.label, item: i };
  return best;
}
