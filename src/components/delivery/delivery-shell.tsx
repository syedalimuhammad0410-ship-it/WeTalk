"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Bot, ChevronDown, LogOut, Map, Menu, Settings, Target, Truck, Wrench, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/client";
import { DELIVERY_NAV, type DeliverySection } from "@/lib/delivery/nav";
import { AppSwitcher } from "../shell/app-switcher";
import { NotificationsMenu } from "../shell/notifications";
import { ThemeToggle } from "../shell/theme-toggle";

const ICONS = { leads: Target, analytics: BarChart3, operations: Wrench, tracking: Map, assistant: Bot, settings: Settings } as const;

export function DeliveryShell({ user, workspace, children }: { user: { name: string }; workspace: { name: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <Sidebar user={user} workspace={workspace} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-xs">
            <Sidebar user={user} workspace={workspace} onClose={() => setDrawer(false)} />
          </div>
        </div>
      )}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-bg/80 px-3 backdrop-blur sm:px-6">
        <button className="rounded-lg p-2 text-muted hover:bg-subtle lg:hidden" onClick={() => setDrawer(true)} aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-semibold text-fg lg:hidden">Delivery AI</span>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <NotificationsMenu />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}

function Sidebar({ user, workspace, onClose }: { user: { name: string }; workspace: { name: string }; onClose?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <div className="flex h-full flex-col border-r border-border bg-surface">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/delivery" className="flex items-center gap-2 font-semibold text-fg">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white"><Truck className="h-4 w-4" /></span>
          Delivery AI
        </Link>
        {onClose && <button onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-subtle" aria-label="Close navigation"><X className="h-5 w-5" /></button>}
      </div>
      <AppSwitcher current="delivery" />
      <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Delivery AI">
        {DELIVERY_NAV.map((s) => <Section key={s.label} s={s} active={active} />)}
      </nav>
      <div className="border-t border-border p-3 text-[13px]">
        <div className="truncate px-2.5 pb-1 text-muted">{user.name} · {workspace.name}</div>
        <button
          onClick={async () => { await apiFetch("/api/auth/logout", { body: {} }).catch(() => {}); router.push("/login"); router.refresh(); }}
          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-muted hover:bg-subtle hover:text-fg"
        >
          <LogOut className="h-[18px] w-[18px]" /> Sign Out
        </button>
      </div>
    </div>
  );
}

function Section({ s, active }: { s: DeliverySection; active: (h: string) => boolean }) {
  const Icon = ICONS[s.icon];
  const childActive = s.items?.some((i) => active(i.href)) ?? false;
  const [open, setOpen] = useState(childActive);
  const row = "group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors";
  const on = "bg-teal-600/10 text-teal-800 dark:text-teal-200";
  const off = "text-muted hover:bg-subtle hover:text-fg";
  if (s.href) {
    return (
      <Link href={s.href} aria-current={active(s.href) ? "page" : undefined} className={cn(row, active(s.href) ? on : off)}>
        <Icon className="h-[18px] w-[18px]" /> {s.label}
      </Link>
    );
  }
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open || childActive} className={cn(row, childActive ? "text-fg" : off)}>
        <Icon className="h-[18px] w-[18px]" /> {s.label}
        <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", (open || childActive) && "rotate-180")} />
      </button>
      {(open || childActive) && (
        <div className="ml-[22px] space-y-0.5 border-l border-border pl-3">
          {s.items!.map((i) => (
            <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined} className={cn("block rounded-md px-2 py-1.5 text-[13px]", active(i.href) ? on : off)}>
              {i.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
