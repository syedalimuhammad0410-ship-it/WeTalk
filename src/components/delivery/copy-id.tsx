"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Task short ID with a copy button — the owner pastes it into their own Claude. */
export function CopyId({ id }: { id: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { await navigator.clipboard.writeText(id).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-subtle px-2 py-1 font-mono text-xs font-semibold text-fg hover:border-orange-500"
      title="Copy task ID"
    >
      {id} {done ? <Check className="h-3.5 w-3.5 text-orange-600" /> : <Copy className="h-3.5 w-3.5 text-muted" />}
    </button>
  );
}
