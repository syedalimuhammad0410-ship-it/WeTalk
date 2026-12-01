"use client";
import { useState } from "react";

/**
 * Small grouped bar chart (1–2 series) following the dataviz rules: validated categorical slots 1–2,
 * thin bars with a 2px gap and rounded data-ends on the baseline, one axis, recessive grid, legend for
 * 2 series, hover tooltip, and a data table under it (rendered by the page). Text uses text tokens.
 */
export type Series = { key: string; label: string };
const COLORS = ["var(--viz-1)", "var(--viz-2)"];
const fmt = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

export function BarChart({ title, series, rows, height = 200 }: { title: string; series: Series[]; rows: { label: string; values: Record<string, number> }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...rows.flatMap((r) => series.map((s) => Math.max(0, r.values[s.key] ?? 0))));
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const empty = rows.every((r) => series.every((s) => !(r.values[s.key] > 0)));
  if (empty) {
    return (
      <figure className="space-y-2" aria-label={title}>
        <figcaption className="text-sm font-semibold text-fg">{title}</figcaption>
        <div className="flex items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted" style={{ height }}>No data for this period yet.</div>
      </figure>
    );
  }
  return (
    <figure className="viz-root space-y-2" aria-label={title}>
      <style>{`.viz-root{--viz-1:#2a78d6;--viz-2:#eb6834}[data-theme="dark"] .viz-root{--viz-1:#3987e5;--viz-2:#d95926}`}</style>
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        <figcaption className="text-sm font-semibold text-fg">{title}</figcaption>
        {series.length > 1 && series.map((s, i) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[i] }} />{s.label}</span>)}
      </div>
      <div className="relative" style={{ height }}>
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="w-14 -translate-y-1/2 text-right text-[10px] tabular-nums text-muted">{fmt(t)}</span>
            <div className="h-px flex-1 bg-border/70" />
          </div>
        ))}
        <div className="absolute inset-y-0 left-16 right-0 flex items-end gap-1">
          {rows.map((r, i) => (
            <div key={r.label} className="relative flex h-full flex-1 items-end justify-center gap-[2px]" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} tabIndex={0} onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${r.label}: ${series.map((s) => `${s.label} ${fmt(r.values[s.key] ?? 0)}`).join(", ")}`}>
              {hover === i && <div className="absolute inset-0 rounded bg-subtle/70" />}
              {series.map((s, j) => (
                <div key={s.key} className="relative w-full max-w-[18px] rounded-t-[4px]" style={{ height: `${(Math.max(0, r.values[s.key] ?? 0) / max) * 100}%`, background: COLORS[j], minHeight: (r.values[s.key] ?? 0) > 0 ? 2 : 0 }} />
              ))}
              {hover === i && (
                <div role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs shadow-pop">
                  <p className="font-semibold text-fg">{r.label}</p>
                  {series.map((s, j) => <p key={s.key} className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-sm" style={{ background: COLORS[j] }} />{s.label}: <span className="tabular-nums text-fg">{fmt(r.values[s.key] ?? 0)}</span></p>)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="ml-16 flex gap-1 text-[10px] text-muted">{rows.map((r) => <span key={r.label} className="flex-1 truncate text-center">{r.label}</span>)}</div>
    </figure>
  );
}
