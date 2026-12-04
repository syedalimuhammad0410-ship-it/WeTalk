"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, Building2, CheckCircle2, MapPin, Pause, Play, Radar, Users } from "lucide-react";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/utils";
import { LiveMap } from "../map/live-map";

type Lead = { id: string; name: string; city: string | null; address: string | null; website: string | null; phone: string | null; lat: number | null; lng: number | null; subcategory: string | null; researchStage: string; researchError: string | null; score: number | null; facility: { footprintM2?: number | null; roads?: string[]; industrialArea?: string | null; buildingType?: string | null; streetView?: string }; photos: { url: string; kind: string }[]; contacts: { id: string; name: string | null; title: string | null }[]; facts: { id: string; field: string; value: string }[] };
type Snap = { run: null | { id: string; status: string; discovered: number; duplicates: number; completed: number; qualified: number; rejected: number; failed: number; perMinute: number; startedAt: string; concurrency: number }; stages: Record<string, number>; active: Lead[]; recent: { id: string; name: string; city: string | null; score: number | null; status: string; subcategory: string | null }[] };
const STEPS = [["DISCOVERED", "Discover"], ["VERIFIED", "Verify"], ["BASIC", "Company info"], ["FACILITY", "Facility"], ["PEOPLE", "Decision-makers"], ["DONE", "Scored & saved"]] as const;
const stepIdx = (s: string) => STEPS.findIndex(([k]) => k === s);

export function LiveResearch({ initial }: { initial: Snap }) {
  const [snap, setSnap] = useState<Snap>(initial);
  const [log, setLog] = useState<{ t: string; m: string }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const busy = useRef(false);
  const running = snap.run?.status === "RUNNING";
  useEffect(() => {
    let alive = true;
    const loop = async () => {
      if (!alive) return;
      if (running && !busy.current && document.visibilityState === "visible") {
        busy.current = true;
        try {
          const r = await apiFetch<{ events: string[]; snapshot: Snap }>("/api/delivery/prospecting", { body: { action: "tick" } });
          if (!alive) return;
          setSnap(r.snapshot); setErr(null);
          if (r.events.length) setLog((l) => [...r.events.filter(Boolean).map((m) => ({ t: new Date().toLocaleTimeString("en-CA"), m })), ...l].slice(0, 60));
        } catch (e) { setErr(e instanceof Error ? e.message : "Tick failed — retrying"); }
        finally { busy.current = false; }
      } else if (!running) {
        try { setSnap(await apiFetch<Snap>("/api/delivery/prospecting", { method: "GET" })); } catch { /* ignore */ }
      }
      setTimeout(loop, running ? 1500 : 6000);
    };
    const t = setTimeout(loop, 500);
    return () => { alive = false; clearTimeout(t); };
  }, [running]);
  async function setStatus(status: "RUNNING" | "PAUSED") {
    if (!snap.run) return;
    await apiFetch("/api/delivery/prospecting", { body: { action: "status", runId: snap.run.id, status } }).catch(() => {});
    setSnap({ ...snap, run: { ...snap.run, status } });
  }
  const r = snap.run;
  const researching = Object.entries(snap.stages).filter(([k]) => !["DONE", "FAILED"].includes(k)).reduce((s, [, v]) => s + v, 0);
  const focus = snap.active[0];
  const points = snap.active.filter((l) => l.lat != null).map((l) => ({ id: l.id, name: l.name, lat: l.lat, lng: l.lng, city: l.city, address: l.address, website: l.website, phone: l.phone, category: l.subcategory, score: l.score }));
  return (
    <div className="dark-cc -mx-4 -mt-6 min-h-[calc(100vh-56px)] bg-[#07080a] px-4 pb-10 pt-6 text-zinc-100 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 2xl:-mx-10 2xl:px-10">
      <style>{`.dark-cc .glass{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.08);border-radius:14px}
      @keyframes cc-in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}.cc-in{animation:cc-in .45s cubic-bezier(.2,.7,.2,1) both}
      @keyframes cc-scan{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}.cc-scan{position:relative;overflow:hidden}.cc-scan:after{content:"";position:absolute;inset:0;width:30%;background:linear-gradient(90deg,transparent,rgba(249,115,22,.18),transparent);animation:cc-scan 1.8s linear infinite}
      @keyframes cc-pulse{0%,100%{opacity:.35}50%{opacity:1}}.cc-dot{animation:cc-pulse 1.4s ease-in-out infinite}
      @media (prefers-reduced-motion: reduce){.cc-in,.cc-scan:after,.cc-dot{animation:none}}`}</style>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2"><Radar className={cn("h-5 w-5 text-orange-400", running && "cc-dot")} /><h1 className="text-xl font-semibold tracking-tight">Live Research</h1></div>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", running ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-zinc-400")}>{r ? (running ? "Researching" : r.status.toLowerCase()) : "No run yet"}</span>
        <div className="ml-auto flex gap-2">
          {r && r.status !== "COMPLETED" && (running ? <button onClick={() => setStatus("PAUSED")} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15"><Pause className="h-4 w-4" /> Pause</button> : <button onClick={() => setStatus("RUNNING")} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold hover:bg-orange-500"><Play className="h-4 w-4" /> Resume</button>)}
          <Link href="/delivery/prospecting" className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15">Targeting</Link>
          <Link href="/delivery/leads" className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15">Saved leads</Link>
        </div>
      </div>
      {!r ? <div className="glass mt-6 p-10 text-center text-zinc-400">No prospecting run yet. <Link className="text-orange-400 underline" href="/delivery/prospecting">Start one</Link>.</div> : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {([["Discovered", r.discovered], ["Researching", researching], ["Completed", r.completed], ["Qualified", r.qualified], ["Rejected", r.rejected], ["Failed", r.failed], ["Leads / min", r.perMinute]] as const).map(([l, v]) => (
              <div key={l} className="glass px-4 py-3"><p className="text-[11px] uppercase tracking-wider text-zinc-500">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p></div>
            ))}
          </div>
          <div className="glass mt-3 flex flex-wrap items-center gap-2 px-4 py-3 text-xs">
            {STEPS.map(([k, label], i) => <span key={k} className="flex items-center gap-2"><span className={cn("rounded-md px-2 py-1", (snap.stages[k] ?? 0) > 0 && k !== "DONE" ? "cc-scan bg-orange-500/15 text-orange-200" : "bg-white/5 text-zinc-400")}>{label} <b className="tabular-nums">{snap.stages[k] ?? 0}</b></span>{i < STEPS.length - 1 && <span className="text-zinc-600">→</span>}</span>)}
            <span className="ml-auto text-zinc-500">{r.concurrency} companies in parallel · {r.duplicates} duplicates skipped before research</span>
          </div>
          {err && <p className="mt-2 text-xs text-amber-300">{err}</p>}
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <div className="glass overflow-hidden"><LiveMap points={points} live height={420} emptyText="Companies appear here as they're researched." /></div>
            <div className="glass cc-in p-5" key={focus?.id ?? "none"}>
              {!focus ? <p className="text-sm text-zinc-400">{running ? "Discovering companies…" : "Nothing in progress."}</p> : (
                <>
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-orange-700 text-sm font-bold">{focus.name.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0"><p className="truncate text-lg font-semibold">{focus.name}</p><p className="text-xs text-zinc-400">{focus.subcategory} · {[focus.address, focus.city].filter(Boolean).join(", ")}</p></div>
                  </div>
                  <ol className="mt-4 flex gap-1">{STEPS.map(([k, label], i) => <li key={k} title={label} className={cn("h-1.5 flex-1 rounded-full", i < stepIdx(focus.researchStage) ? "bg-orange-500" : i === stepIdx(focus.researchStage) ? "cc-dot bg-orange-400" : "bg-white/10")} />)}</ol>
                  <p className="mt-1.5 text-[11px] text-zinc-500">Now: {STEPS[stepIdx(focus.researchStage) + 1]?.[1] ?? "saving"}</p>
                  <div className="mt-4 space-y-3 text-sm">
                    <Row icon={<Building2 className="h-4 w-4" />} label="Company">{focus.website ? <a className="text-orange-300 hover:underline" href={focus.website} target="_blank" rel="noreferrer">{focus.website.replace(/^https?:\/\//, "")}</a> : "No website listed"}{focus.phone ? ` · ${focus.phone}` : ""}</Row>
                    {focus.facts.length > 0 && <Row icon={<Activity className="h-4 w-4" />} label="Evidence">{focus.facts.slice(0, 4).map((f) => <span key={f.id} className="cc-in mr-1.5 mt-1 inline-block rounded bg-white/5 px-1.5 py-0.5 text-xs">{f.field === "description" ? f.value.slice(0, 110) : f.value}</span>)}</Row>}
                    {stepIdx(focus.researchStage) >= 3 && <Row icon={<MapPin className="h-4 w-4" />} label="Facility">{focus.facility.footprintM2 ? `~${focus.facility.footprintM2.toLocaleString("en-CA")} m² footprint (OpenStreetMap)` : "Footprint not mapped"}{focus.facility.industrialArea ? ` · ${focus.facility.industrialArea}` : ""}{focus.facility.roads?.length ? ` · near ${focus.facility.roads.slice(0, 2).join(", ")}` : ""}<span className="block text-[11px] text-zinc-500">Street View: {focus.facility.streetView ?? "pending"}</span></Row>}
                    {focus.photos.length > 0 && <div className="flex gap-2">{focus.photos.slice(0, 3).map((p) => <figure key={p.url} className="cc-in"><img src={p.url} alt={`${focus.name} (from company website)`} className="h-20 w-28 rounded-lg object-cover" loading="lazy" /><figcaption className="text-[10px] text-zinc-500">company website</figcaption></figure>)}</div>}
                    {stepIdx(focus.researchStage) >= 4 && <Row icon={<Users className="h-4 w-4" />} label="Decision-makers">{focus.contacts.length ? focus.contacts.map((c) => <span key={c.id} className="cc-in mr-2 inline-block">{c.name} <span className="text-zinc-500">{c.title}</span></span>) : "None named on the company's own pages"}</Row>}
                    {focus.researchError && <p className="text-xs text-amber-300">{focus.researchError}</p>}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <div className="glass p-4 xl:col-span-2">
              <p className="mb-2 text-xs uppercase tracking-wider text-zinc-500">In the pipeline</p>
              <div className="grid gap-2 md:grid-cols-2">{snap.active.slice(1).map((l) => <div key={l.id} className="cc-in flex items-center gap-3 rounded-lg bg-white/[.03] px-3 py-2 text-sm"><span className="cc-dot h-2 w-2 rounded-full bg-orange-400" /><span className="min-w-0 flex-1 truncate">{l.name}</span><span className="text-[11px] text-zinc-500">{STEPS[stepIdx(l.researchStage) + 1]?.[1] ?? "saving"}</span></div>)}</div>
              <p className="mb-2 mt-4 text-xs uppercase tracking-wider text-zinc-500">Activity</p>
              <ul className="max-h-48 space-y-1 overflow-y-auto font-mono text-[11px] text-zinc-400">{log.map((e, i) => <li key={i} className="cc-in"><span className="text-zinc-600">{e.t}</span> {e.m}</li>)}</ul>
            </div>
            <div className="glass p-4">
              <p className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Saved leads</p>
              <ul className="space-y-1.5">{snap.recent.map((l) => <li key={l.id} className="cc-in"><Link href={`/delivery/leads/${l.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white/5"><CheckCircle2 className={cn("h-4 w-4", l.status === "QUALIFIED" ? "text-emerald-400" : "text-zinc-500")} /><span className="min-w-0 flex-1 truncate">{l.name}</span><span className={cn("rounded px-1.5 text-xs font-bold tabular-nums", (l.score ?? 0) >= 50 ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-zinc-300")}>{l.score ?? "—"}</span></Link></li>)}</ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return <div className="cc-in flex gap-3"><span className="mt-0.5 text-orange-400">{icon}</span><div className="min-w-0"><p className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</p><div className="text-zinc-200">{children}</div></div></div>;
}
