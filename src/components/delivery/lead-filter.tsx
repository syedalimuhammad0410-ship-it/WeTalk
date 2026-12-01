"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export function LeadFilter({ initial }: { initial: string }) {
  const [q, setQ] = useState(initial);
  const router = useRouter();
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); router.push(q.trim() ? `/delivery/leads?q=${encodeURIComponent(q.trim())}` : "/delivery/leads"); }} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-faint" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, city or industry" aria-label="Filter prospects" className="h-9 w-56 rounded-lg border border-border bg-surface pl-8 pr-3 text-sm outline-none focus:border-orange-500" />
    </form>
  );
}
