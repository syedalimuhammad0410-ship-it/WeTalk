"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Bot, ChevronDown, LogOut, Map, Menu, Settings, Target, Truck, Wrench, X } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { apiFetch } from "@/lib/client";
import { DELIVERY_NAV, type DeliverySection } from "@/lib/delivery/nav";
import { AppSwitcher } from "../shell/app-switcher";
import { NotificationsMenu } from "../shell/notifications";
import { ThemeToggle } from "../shell/theme-toggle";

const ICONS = { leads: Target, analytics: BarChart3, operations: Wrench, tracking: Map, assistant: Bot, settings: Settings } as const;

/** Delivery AI's own shell: black sidebar, white workspace, orange accent (see `.delivery-theme` in globals.css). */
export function DeliveryShell({ user, workspace, children }: { user: { name: string }; workspace: { name: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);
  const crumb = DELIVERY_NAV.flatMap((s) => (s.items ?? []).map((i) => ({ href: i.href, label: i.label, section: s.label })).concat(s.href ? [{ href: s.href, label: s.label, section: "" }] : [])).find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  return (
    <div className="delivery-theme min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <Sidebar user={user} workspace={workspace} />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[86%] max-w-xs animate-fade-in">
            <Sidebar user={user} workspace={workspace} onClose={() => setDrawer(false)} />
          </div>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-6">
          <button className="rounded-lg p-2 text-muted hover:bg-subtle lg:hidden" onClick={() => setDrawer(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
            <span className="font-semibold text-fg">Delivery AI</span>
            {crumb?.section && <><span className="text-faint">/</span><span className="truncate text-muted">{crumb.section}</span></>}
            {crumb && <><span className="text-faint">/</span><span className="truncate font-medium text-fg">{crumb.label}</span></>}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationsMenu />
          </div>
        </div>
        <div className="h-[2px] bg-gradient-to-r from-orange-500 via-orange-400/60 to-transparent" aria-hidden />
      </header>
      <main id="main" className="delivery-glow mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}

function Sidebar({ user, workspace, onClose }: { user: { name: string }; workspace: { name: string }; onClose?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <div className="flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-fg">
      <div className="flex h-16 items-center justify-between px-4">
        <Link href="/delivery" className="flex items-center gap-2.5">
          <span className="delivery-brand flex h-8 w-8 items-center justify-center rounded-xl text-white"><Truck className="h-[18px] w-[18px]" /></span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-white">Delivery <span className="text-orange-400">AI</span></span>
            <span className="block text-[10.5px] uppercase tracking-[0.14em] text-sidebar-muted">Courier operations</span>
          </span>
        </Link>
        {onClose && <button onClick={onClose} className="rounded-md p-1.5 text-sidebar-muted hover:bg-sidebar-active" aria-label="Close navigation"><X className="h-5 w-5" /></button>}
      </div>
      <AppSwitcher current="delivery" dark />
      <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Delivery AI">
        {DELIVERY_NAV.map((s) => <Section key={s.label} s={s} active={active} />)}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-semibold text-orange-300 ring-1 ring-inset ring-orange-400/30">{initials(user.name)}</span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium text-white">{user.name}</span>
            <span className="block truncate text-[11px] text-sidebar-muted">{workspace.name}</span>
          </span>
          <button
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => { await apiFetch("/api/auth/logout", { body: {} }).catch(() => {}); router.push("/login"); router.refresh(); }}
            className="rounded-md p-1.5 text-sidebar-muted hover:bg-sidebar-active hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ s, active }: { s: DeliverySection; active: (h: string) => boolean }) {
  const Icon = ICONS[s.icon];
  const childActive = s.items?.some((i) => active(i.href)) ?? false;
  const [open, setOpen] = useState(childActive);
  const row = "group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors";
  const on = "bg-white/[0.07] text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-orange-500";
  const off = "text-sidebar-muted hover:bg-sidebar-active/70 hover:text-sidebar-fg";
  if (s.href) {
    const a = active(s.href);
    return (
      <Link href={s.href} aria-current={a ? "page" : undefined} className={cn(row, a ? on : off)}>
        <Icon className={cn("h-[18px] w-[18px]", a ? "text-orange-400" : "text-sidebar-muted group-hover:text-sidebar-fg")} /> {s.label}
        {s.phase && <span className="ml-auto rounded bg-white/5 px-1.5 text-[10px] font-semibold text-sidebar-muted">soon</span>}
      </Link>
    );
  }
  const expanded = open || childActive;
  return (
    <div className="pt-1">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={expanded} className={cn(row, childActive ? "text-white" : off)}>
        <Icon className={cn("h-[18px] w-[18px]", childActive ? "text-orange-400" : "text-sidebar-muted group-hover:text-sidebar-fg")} /> {s.label}
        <ChevronDown className={cn("ml-auto h-4 w-4 text-sidebar-muted transition-transform", expanded && "rotate-180")} />
      </button>
      {expanded && (
        <div className="ml-[21px] mt-0.5 space-y-0.5 border-l border-sidebar-border pl-3">
          {s.items!.map((i) => {
            const a = active(i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={a ? "page" : undefined} className={cn("flex items-center rounded-md px-2 py-1.5 text-[13px] transition-colors", a ? "bg-orange-500/15 font-medium text-orange-200" : "text-sidebar-muted hover:bg-sidebar-active/70 hover:text-sidebar-fg")}>
                {i.label}
                {i.phase && <span className="ml-auto text-[10px] text-sidebar-muted/70">soon</span>}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
