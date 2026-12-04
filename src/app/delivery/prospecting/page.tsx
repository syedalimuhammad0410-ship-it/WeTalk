import Link from "next/link";
import { db } from "@/lib/db";
import { pageContext } from "@/lib/server/page";
import { CITIES, SEGMENTS } from "@/lib/server/delivery/prospecting";
import { DPage, Panel, Empty } from "@/components/delivery/ui";
import { ProspectStart } from "@/components/delivery/prospect-start";

export const metadata = { title: "Lead Discovery" };

/** Lead Discovery: targeting controls and research history. */
export default async function ProspectingPage() {
  const ctx = await pageContext();
  const runs = await db.deliveryProspectRun.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { startedAt: "desc" }, take: 20 });
  const segs = Object.entries(SEGMENTS).map(([key, v]) => ({ key, label: v.label }));
  return (
    <DPage title="Lead Discovery" description="Autonomous prospecting: discover GTA businesses on OpenStreetMap, research their websites and facilities, find named managers on their own pages, score and save — several companies at once." actions={<Link href="/delivery/prospecting/live" className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-800">Open Live Research</Link>}>
      <Panel title="Targeting"><ProspectStart cities={[...CITIES]} segments={segs} /></Panel>
      <Panel title="Research history" flush>
        {runs.length === 0 ? <Empty text="No runs yet." /> : (
          <table className="w-full text-sm"><thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr><th className="px-5 py-2">Started</th><th className="px-3 py-2">Targets</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Discovered</th><th className="px-3 py-2 text-right">Duplicates skipped</th><th className="px-3 py-2 text-right">Completed</th><th className="px-3 py-2 text-right">Qualified</th><th className="px-5 py-2 text-right">Failed</th></tr></thead>
            <tbody className="divide-y divide-border">{runs.map((r) => <tr key={r.id}><td className="px-5 py-2 text-muted">{r.startedAt.toLocaleString("en-CA")}</td><td className="max-w-[360px] truncate px-3 py-2">{(r.industries as string[]).map((k) => SEGMENTS[k as keyof typeof SEGMENTS]?.label ?? k).join(", ")} · {(r.cities as string[]).join(", ")}</td><td className="px-3 py-2">{r.status.toLowerCase()}</td>{[r.discovered, r.duplicates, r.completed, r.qualified, r.failed].map((v, i) => <td key={i} className={`px-3 py-2 text-right tabular-nums ${i === 4 ? "pr-5" : ""}`}>{v}</td>)}</tr>)}</tbody></table>
        )}
      </Panel>
    </DPage>
  );
}
