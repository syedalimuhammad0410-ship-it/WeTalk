"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** One Claude task that prepares estimates, emails and phone scripts for the best prospects without any yet. */
export function PrepareBest() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <Button variant="secondary" loading={busy} onClick={async () => {
      setBusy(true);
      try {
        const r = await apiFetch<{ task: { id: string } }>("/api/delivery/sales", { body: { pickBest: 10 } });
        router.push(`/delivery/tasks/${r.task.id}`);
      } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't start"); setBusy(false); }
    }}>
      <Sparkles className="h-4 w-4" /> Prepare sales for top 10
    </Button>
  );
}
