import { Compass, Truck } from "lucide-react";
import { cn } from "@/lib/utils";

/** Persistent switch between the two connected apps. Full navigation so a login handoff can happen. */
export function AppSwitcher({ current, dark }: { current: "webscout" | "delivery"; dark?: boolean }) {
  const item = (key: "webscout" | "delivery", label: string, Icon: typeof Truck) => {
    const on = key === current;
    return (
      <a
        href={on ? (key === "delivery" ? "/delivery" : "/dashboard") : `/api/apps/switch?to=${key}`}
        aria-current={on ? "page" : undefined}
        className={cn(
          "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-semibold transition-colors",
          on ? (dark ? "bg-white/15 text-white" : "bg-surface text-teal-700 shadow-sm dark:text-teal-300") : dark ? "text-sidebar-muted hover:text-sidebar-fg" : "text-muted hover:text-fg",
        )}
      >
        <Icon className="h-3.5 w-3.5" /> {label}
      </a>
    );
  };
  return (
    <div role="navigation" aria-label="Switch app" className={cn("mx-3 mb-2 flex gap-1 rounded-lg p-1", dark ? "bg-white/5 ring-1 ring-inset ring-white/10" : "bg-subtle ring-1 ring-inset ring-border")}>
      {item("webscout", "WebScout AI", Compass)}
      {item("delivery", "Delivery AI", Truck)}
    </div>
  );
}
