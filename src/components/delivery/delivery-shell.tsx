"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, Bot, Briefcase, CalendarClock, ChevronDown, ChevronRight, CircleDollarSign, ClipboardList, Compass, FileBarChart, FileSignature, FileText,
  LayoutDashboard, LineChart, LogOut, Map as MapIcon, Menu, MessagesSquare, PieChart, Plus, Receipt, Search, Settings, Target, TrendingUp, Truck, UserRound, Users, X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { apiFetch } from "@/lib/client";
import { DELIVERY_NAV, isActive, navFor, type NavIcon } from "@/lib/delivery/nav";
import { AppSwitcher } from "../shell/app-switcher";
import { NotificationsMenu } from "../shell/notifications";
import { ThemeToggle } from "../shell/theme-toggle";

const ICONS: Record<NavIcon, typeof Truck> = {
  overview: LayoutDashboard, leads: Target, analytics: BarChart3, finances: CircleDollarSign, revenue: TrendingUp, expenses: Receipt, reports: FileBarChart,
  clientPerf: PieChart, forecasts: LineChart, contracts: FileSignature, clients: Briefcase, employees: Users, vehicles: Truck, scheduling: CalendarClock,
  tasks: ClipboardList, comms: MessagesSquare, documents: FileText, tracking: MapIcon, assistant: Bot, settings: Settings,
};

const QUICK = [
  { href: "/delivery/leads?new=1", label: "New lead" },
  { href: "/delivery/leads/new", label: "Find leads with Claude" },
  { href: "/delivery/operations/contracts/new", label: "New contract" },
  { href: "/delivery/analytics/finances?new=invoice", label: "New invoice" },
  { href: "/delivery/operations/scheduling", label: "Schedule a shift" },
  { href: "/delivery/tracking?new=1", label: "New delivery job" },
  { href: "/delivery/operations/tasks?new=1", label: "New task" },
];

/** Delivery AI's shell: charcoal sidebar, light full-width workspace, orange accent (`.delivery-theme`). */
export function DeliveryShell({ user, workspace, children }: { user: { name: string; email: string }; workspace: { name: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);
  const here = navFor(pathname);
  return (
    <div className="delivery-theme min-h-screen lg:pl-[260px]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[260px] lg:block"><Sidebar workspace={workspace} /></aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-[300px] animate-fade-in"><Sidebar workspace={workspace} onClose={() => setDrawer(false)} /></div>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button className="rounded-lg p-2 text-muted hover:bg-subtle lg:hidden" onClick={() => setDrawer(true)} aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[13px] md:flex">
            <Link href="/delivery" className="text-muted hover:text-fg">Delivery AI</Link>
            {here && <><ChevronRight className="h-3.5 w-3.5 text-faint" /><span className="text-muted">{here.group}</span><ChevronRight className="h-3.5 w-3.5 text-faint" /><span className="truncate font-semibold text-fg">{here.item.label}</span></>}
          </nav>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            <QuickActions />
            <ThemeToggle />
            <NotificationsMenu />
            <UserMenu user={user} workspace={workspace} />
          </div>
        </div>
      </header>
      <main id="main" className="delivery-glow w-full px-4 pb-16 pt-6 sm:px-6 lg:px-8 2xl:px-10">{children}</main>
    </div>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form role="search" className="relative ml-2 hidden w-full max-w-md sm:block" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/delivery/search?q=${encodeURIComponent(q.trim())}`); }}>
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-faint" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads, clients, contracts, employees, vehicles, jobs…" aria-label="Search Delivery AI" className="h-9 w-full rounded-lg border border-border bg-subtle/60 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-faint focus:border-orange-500 focus:bg-surface" />
    </form>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return { open, setOpen, ref };
}

function QuickActions() {
  const m = useMenu();
  return (
    <div className="relative" ref={m.ref}>
      <button type="button" onClick={() => m.setOpen(!m.open)} aria-haspopup="menu" aria-expanded={m.open} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-500">
        <Plus className="h-4 w-4" /> <span className="hidden md:inline">Create</span>
      </button>
      {m.open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-border bg-surface p-1 shadow-pop">
          {QUICK.map((a) => <Link key={a.href} role="menuitem" href={a.href} onClick={() => m.setOpen(false)} className="block rounded-lg px-3 py-2 text-sm hover:bg-subtle">{a.label}</Link>)}
        </div>
      )}
    </div>
  );
}

function UserMenu({ user, workspace }: { user: { name: string; email: string }; workspace: { name: string } }) {
  const m = useMenu();
  const router = useRouter();
  return (
    <div className="relative ml-1" ref={m.ref}>
      <button type="button" onClick={() => m.setOpen(!m.open)} aria-haspopup="menu" aria-expanded={m.open} aria-label="Account menu" className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500/15 text-[11px] font-semibold text-orange-700 ring-1 ring-inset ring-orange-500/30 dark:text-orange-300">{initials(user.name)}</button>
      {m.open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-border bg-surface p-1 shadow-pop">
          <div className="border-b border-border px-3 py-2.5"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-xs text-muted">{user.email} · {workspace.name}</p></div>
          <a role="menuitem" href="/api/apps/switch?to=webscout" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-subtle"><Compass className="h-4 w-4 text-muted" /> Switch to WebScout AI</a>
          <Link role="menuitem" href="/delivery/settings" onClick={() => m.setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-subtle"><Settings className="h-4 w-4 text-muted" /> Delivery settings</Link>
          <Link role="menuitem" href="/settings/account" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-subtle"><UserRound className="h-4 w-4 text-muted" /> Account</Link>
          <button role="menuitem" type="button" onClick={async () => { await apiFetch("/api/auth/logout", { body: {} }).catch(() => {}); router.push("/login"); router.refresh(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-subtle"><LogOut className="h-4 w-4 text-muted" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

function Sidebar({ workspace, onClose }: { workspace: { name: string }; onClose?: () => void }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <div className="flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-fg">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/delivery" className="flex items-center gap-2.5">
          <span className="delivery-brand flex h-8 w-8 items-center justify-center rounded-lg text-white"><Truck className="h-[17px] w-[17px]" /></span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-white">Delivery <span className="text-orange-400">AI</span></span>
            <span className="block max-w-[150px] truncate text-[10.5px] text-sidebar-muted">{workspace.name}</span>
          </span>
        </Link>
        {onClose && <button onClick={onClose} className="rounded-md p-1.5 text-sidebar-muted hover:bg-sidebar-active" aria-label="Close navigation"><X className="h-5 w-5" /></button>}
      </div>
      <AppSwitcher current="delivery" dark />
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4" aria-label="Delivery AI">
        {DELIVERY_NAV.map((g) => {
          const groupActive = g.items.some((i) => isActive(pathname, i));
          const isClosed = closed[g.label] && !groupActive;
          return (
            <div key={g.label} className="mt-3 first:mt-1">
              <button type="button" onClick={() => setClosed({ ...closed, [g.label]: !closed[g.label] })} aria-expanded={!isClosed} className="flex w-full items-center px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-sidebar-muted/80 hover:text-sidebar-fg">
                {g.label}<ChevronDown className={cn("ml-auto h-3 w-3 transition-transform", isClosed && "-rotate-90")} />
              </button>
              {!isClosed && g.items.map((i) => {
                const a = isActive(pathname, i);
                const Icon = ICONS[i.icon];
                return (
                  <Link key={i.href} href={i.href} aria-current={a ? "page" : undefined} className={cn("group relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] font-medium transition-colors", a ? "bg-white/[0.08] text-white" : "text-sidebar-muted hover:bg-white/[0.04] hover:text-sidebar-fg")}>
                    {a && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-orange-500" aria-hidden />}
                    <Icon className={cn("h-4 w-4 shrink-0", a ? "text-orange-400" : "text-sidebar-muted group-hover:text-sidebar-fg")} />
                    <span className="truncate">{i.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
    </div>
  );
}
