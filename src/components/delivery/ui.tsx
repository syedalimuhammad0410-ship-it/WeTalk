import Link from "next/link";
import { cn } from "@/lib/utils";

/** Delivery AI page building blocks: consistent header, KPI tiles and panels on a full-width grid. */
export function DPage({ title, description, actions, children }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-fg">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Kpi({ label, value, hint, icon, href, tone = "default" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; href?: string; tone?: "default" | "good" | "bad" }) {
  const body = (
    <div className={cn("h-full rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors", href && "hover:border-orange-500/40")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-medium uppercase tracking-wide text-muted">{label}</p>
        {icon && <span className="text-orange-600 dark:text-orange-400">{icon}</span>}
      </div>
      <p className={cn("mt-2 text-[26px] font-semibold leading-none tabular-nums tracking-tight", tone === "good" && "text-emerald-700 dark:text-emerald-300", tone === "bad" && "text-red-700 dark:text-red-300")}>{value}</p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export function Panel({ title, description, action, children, className, flush }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("flex flex-col rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]", className)}>
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
        <div className="min-w-0"><h2 className="text-[14px] font-semibold text-fg">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted">{description}</p>}</div>
        {action && <div className="shrink-0 text-sm">{action}</div>}
      </header>
      <div className={cn("flex-1", !flush && "p-5")}>{children}</div>
    </section>
  );
}

export function Empty({ text, action }: { text: string; action?: React.ReactNode }) {
  return <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center text-sm text-muted">{text}{action}</div>;
}

export const money = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

export const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OPEN: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  IN_PROGRESS: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  DONE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  CANCELLED: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300",
  INACTIVE: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300",
  OUT_OF_SERVICE: "bg-red-500/10 text-red-700 dark:text-red-300",
};

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", className ?? "bg-subtle text-muted")}>{children}</span>;
}
