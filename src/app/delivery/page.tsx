import Link from "next/link";
import { ArrowRight, BarChart3, Bot, Map, Settings, Target, Wrench } from "lucide-react";
import { pageContext } from "@/lib/server/page";
import { DELIVERY_NAV } from "@/lib/delivery/nav";

export const metadata = { title: "Home" };
const ICONS = { leads: Target, analytics: BarChart3, operations: Wrench, tracking: Map, assistant: Bot, settings: Settings } as const;

/** Delivery AI home: every module and page at a glance. */
export default async function DeliveryHome() {
  const ctx = await pageContext();
  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-2xl bg-[#0b0b0c] p-8 text-white">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-orange-500/25 blur-3xl" aria-hidden />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-400">Delivery AI</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Run your courier business, {ctx.user.name.split(" ")[0]}.</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">Find delivery clients, price and win contracts, invoice and track money, and schedule drivers and vehicles — with your own Claude doing the research through task IDs.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/delivery/leads/new" className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-400">Find delivery clients <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/delivery/analytics/overview" className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20">Business overview</Link>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {DELIVERY_NAV.map((s) => {
          const Icon = ICONS[s.icon];
          const pages = s.items ?? [{ href: s.href!, label: s.label, phase: s.phase, about: s.about }];
          return (
            <section key={s.label} className="card-lift rounded-2xl border border-border bg-surface p-5">
              <h2 className="flex items-center gap-2.5 text-base font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400"><Icon className="h-4 w-4" /></span>{s.label}<span className="ml-auto text-xs font-normal text-muted">{pages.length} page{pages.length === 1 ? "" : "s"}</span></h2>
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {pages.map((p) => (
                  <li key={p.href}>
                    <Link href={p.href} className="group flex items-center justify-between rounded-lg border border-transparent px-3 py-2 text-sm hover:border-orange-500/30 hover:bg-orange-500/5">
                      <span className="font-medium text-fg">{p.label}</span>
                      {p.phase ? <span className="rounded bg-subtle px-1.5 text-[10px] font-semibold text-muted">soon</span> : <ArrowRight className="h-3.5 w-3.5 text-faint group-hover:text-orange-600" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
