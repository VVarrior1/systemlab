"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import type { FailureEvent, ObjectiveMetric, SimulationResult, Workload } from "@/lib/types";
import { defaultWorkload, sandboxArchitecture, templates } from "@/lib/templates";
import { readDesigns, readDraft, saveDesign } from "@/lib/persistence";
import { allKinds } from "@/lib/curriculum/shared";
import { retargetFailures } from "@/lib/connect";
import { formatMetric, metricNames } from "@/lib/scorecard";
import { LIMITS } from "@/lib/simulation/validate";
import { useEditor } from "@/lib/editor-store";
import { ArchitectureCanvas } from "./architecture-canvas";
import { useDraft, useSimulator } from "./hooks";

const failureNames: Record<FailureEvent["kind"], string> = {
  server: "A server dies", database: "A database copy dies", "cache-flush": "The cache is wiped", "slow-database": "The database slows down", "slow-server": "A server slows down",
  region: "A region goes dark", flapping: "A replica keeps restarting", "error-burst": "A replica returns errors", partition: "The network splits", "slow-partition": "A stream partition slows down",
};
/** What the sandbox offers. The rest only arrive with a loaded design. */
const offered: FailureEvent["kind"][] = ["server", "database", "cache-flush", "slow-database", "slow-server"];
const shown: ObjectiveMetric[] = ["p95", "throughput", "errorRate", "cost"];

export function Sandbox() {
  const designId = useSearchParams().get("design");
  const { architecture, workload, initialize, setWorkload, select, revision } = useEditor();
  const { simulate } = useSimulator();
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("My design");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<{ result: SimulationResult; before: SimulationResult | null; revision: number } | null>(null);
  const key = designId ? `design:${designId}` : "sandbox";

  useEffect(() => {
    const design = designId ? readDesigns().find((item) => item.id === designId) : undefined;
    const draft = readDraft(key);
    initialize(draft?.architecture ?? design?.architecture ?? sandboxArchitecture, draft?.workload ?? design?.workload ?? defaultWorkload);
    setRun(null); setMessage(designId && !design ? "That saved design is not in this browser." : "");
    if (design) { setName(design.name); setSavedId(design.id); }
    setReady(true);
  }, [designId, key, initialize]);
  useDraft(key, architecture, workload, ready);

  const failures = workload.failures ?? (workload.failure === "none" ? [] : [{ kind: workload.failure, at: 0.5 }]);
  const setFailures = (next: FailureEvent[]) => setWorkload({ failure: "none", failures: next });
  const start = async () => {
    if (running) return;
    setRunning(true); setMessage("");
    const snapshot = structuredClone(architecture);
    try { const result = await simulate(snapshot, retargetFailures(workload, snapshot)); setRun({ result, before: run?.result ?? null, revision }); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : "The run failed. Try again."); }
    finally { setRunning(false); }
  };
  const save = () => {
    const id = savedId ?? crypto.randomUUID();
    const outcome = saveDesign({ id, name: name.trim() || "My design", lessonId: null, architecture, workload, updatedAt: new Date().toISOString() });
    if (outcome.ok) setSavedId(id);
    setMessage(outcome.ok ? "Saved." : outcome.error);
  };
  const stale = !!run && run.revision !== revision;

  return <main className="stage">
    {ready && <ArchitectureCanvas result={run?.result ?? null} running={running} stale={stale} allowedKinds={allKinds} inset={400} />}
    <section className="panel" aria-label="Sandbox">
      <nav><Link href="/learn"><ArrowLeft size={16} aria-hidden="true" />All lessons</Link><Link href="/designs">Saved designs</Link></nav>
      <h1>Sandbox</h1>
      <label className="field"><span className="field-name">Start from</span><select value="" onChange={(event) => { const template = templates.find((item) => item.id === event.target.value); if (template) { initialize(template.architecture, template.workload); select(null); setRun(null); } }}><option value="">Choose…</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
      <div className="field"><span className="field-name">Requests/s</span><div className="slider"><input type="range" aria-label="Requests per second" min={10} max={LIMITS.requestRate} step={10} value={workload.requestRate} onChange={(event) => setWorkload({ requestRate: Number(event.target.value) })} /><output>{workload.requestRate.toLocaleString("en-US")}</output></div></div>
      <div className="field"><span className="field-name">Reads</span><div className="slider"><input type="range" aria-label="Share of reads" min={0} max={100} step={5} value={Math.round(workload.readRatio * 100)} onChange={(event) => setWorkload({ readRatio: Number(event.target.value) / 100 })} /><output>{Math.round(workload.readRatio * 100)}%</output></div></div>
      <label className="field"><span className="field-name">Traffic</span><select value={workload.pattern} onChange={(event) => setWorkload({ pattern: event.target.value as Workload["pattern"] })}><option value="steady">Steady</option><option value="spike">Doubles midway</option><option value="ramp">Climbs steadily</option><option value="flash">6× burst midway</option></select></label>
      <label className="field"><span className="field-name">What breaks</span><select value="" disabled={failures.length >= LIMITS.failureEvents} onChange={(event) => { const kind = event.target.value as FailureEvent["kind"]; setFailures([...failures, { kind, at: 0.5, ...(kind.startsWith("slow") ? { duration: 5, factor: 5 } : {}) }]); }}><option value="">{failures.length ? "Add another…" : "Nothing"}</option>{offered.map((kind) => <option key={kind} value={kind}>{failureNames[kind]}</option>)}</select></label>
      {failures.length > 0 && <div className="links">{failures.map((failure, index) => <div key={index}><span>{failureNames[failure.kind]} at {Math.round(failure.at * workload.duration)} s</span><button className="icon-button" aria-label={`Remove: ${failureNames[failure.kind]}`} onClick={() => setFailures(failures.filter((_, item) => item !== index))}><X size={16} /></button></div>)}</div>}
      {run && <ul className={`targets ${stale ? "targets-stale" : ""}`} aria-label="Results">{shown.map((metric) => <li key={metric}><span className="name">{metricNames[metric]}</span><span className="value">{formatMetric(metric, run.result[metric])}{run.before && formatMetric(metric, run.before[metric]) !== formatMetric(metric, run.result[metric]) && <small>was {formatMetric(metric, run.before[metric])}</small>}</span></li>)}</ul>}
      <div className="verdict" aria-live="polite">{message && <p>{message}</p>}</div>
      <div className="actions"><button className="button primary" onClick={() => void start()} aria-busy={running}>{running ? "Running…" : "Run"}</button></div>
      <details className="help"><summary>Save this design</summary><form className="save" onSubmit={(event) => { event.preventDefault(); save(); }}><input aria-label="Design name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /><button className="button">Save</button></form></details>
    </section>
  </main>;
}
