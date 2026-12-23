"use client";
import { useId, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import type { SystemNode } from "@/lib/types";
import { fieldsFor, nudge, type Field } from "@/lib/fields";
import { normalizeNode, normalizeWorkload } from "@/lib/templates";
import { componentCost, nodeCost } from "@/lib/cost";
import { connectionProblem } from "@/lib/connect";
import { useEditor } from "@/lib/editor-store";

/** A number with − and + on either side. Typing works too; the value is applied on Enter or blur. */
function Stepper({ label, describedBy, value, min, max, first, format, parse, onChange }: { label: string; describedBy?: string; value: number; min: number; max: number; first?: number; format: (value: number) => string; parse: (text: string) => number; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const typed = parse(draft);
    if (draft.trim() && Number.isFinite(typed)) onChange(Math.min(max, Math.max(min, typed)));
    setDraft(null);
  };
  const step = (direction: 1 | -1) => { setDraft(null); onChange(nudge(value, direction, min, max, first)); };
  return <div className="stepper">
    <button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => step(-1)}><Minus size={16} /></button>
    <input inputMode="numeric" aria-label={label} aria-describedby={describedBy} value={draft ?? format(value)} onFocus={(event) => event.currentTarget.select()} onClick={(event) => { if (draft === null) event.currentTarget.select(); }}
      onChange={(event) => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); const direction = event.key === "ArrowUp" ? 1 : -1; const next = nudge(value, direction, min, max, first); onChange(next); setDraft(null); }
      }} />
    <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => step(1)}><Plus size={16} /></button>
  </div>;
}

function Row({ field, node, onChange }: { field: Field; node: SystemNode; onChange: (patch: Partial<SystemNode>) => void }) {
  const id = useId();
  const raw = normalizeNode(node)[field.key as keyof ReturnType<typeof normalizeNode>];
  const set = (value: unknown) => onChange({ [field.key]: value } as Partial<SystemNode>);
  const help = field.help ?? (field.unit ? undefined : "");
  const label = <div className="field-name"><span>{field.label}{field.unit && <small> {field.unit}</small>}</span>{help && <small id={`${id}-help`}>{help}</small>}</div>;
  const describedBy = help ? `${id}-help` : undefined;
  if (field.type === "toggle") return <label className="field field-toggle">{label}<input type="checkbox" checked={!!raw} onChange={(event) => set(event.target.checked)} /></label>;
  if (field.type === "choice") return <label className="field">{label}<select value={String(raw)} onChange={(event) => set(event.target.value)}>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
  if (field.type === "percent") {
    const value = Math.round(Number(raw) * 100);
    const low = Math.round(field.min * 100); const high = Math.round(field.max * 100);
    return <div className="field">{label}<div className="slider"><input type="range" aria-label={field.label} min={low} max={high} step={5} value={value} onChange={(event) => set(Number(event.target.value) / 100)} /><output>{value}%</output></div></div>;
  }
  return <div className="field">{label}<Stepper label={field.label} describedBy={describedBy} value={Number(raw)} min={field.min} max={field.max} first={field.first}
    format={(value) => (value === 0 && field.off ? field.off : value.toLocaleString("en-US"))} parse={(text) => Math.round(Number(text.replace(/[,\s]/g, "")))} onChange={set} /></div>;
}

export function Inspector({ node, onRemove, onLink, onUnlink }: { node: SystemNode; onRemove: () => void; onLink: (target: string) => void; onUnlink: (edgeId: string) => void }) {
  const { architecture, workload, updateNode, select } = useEditor();
  const regions = normalizeWorkload(workload).regions.map((region) => region.name);
  // Settings the design already uses are shown straight away; the rest sit under "More settings".
  // Decided once per selection so a row never jumps while it is being changed.
  const [inUse] = useState(() => new Set(Object.entries(node).filter(([key, value]) => value !== undefined && !["capacity", "replicas", "latency"].includes(key) && !(key === "variance" && value === "medium")).map(([key]) => key)));
  const fields = fieldsFor(node, regions);
  const main = fields.filter((field) => !field.more || inUse.has(field.key));
  const rest = fields.filter((field) => field.more && !inUse.has(field.key));

  const change = (patch: Partial<SystemNode>) => {
    const next = { ...node, ...patch };
    if (patch.dbMode === "quorum") next.replicas = Math.max(3, next.replicas);
    if (patch.dbMode === "leader-follower") next.replicas = Math.max(2, next.replicas);
    if (patch.dbMode === "sharded") next.replicas = 1;
    if (next.dbMode === "quorum") {
      next.quorumWrite = Math.min(next.replicas, next.quorumWrite ?? 2);
      next.quorumRead = Math.min(next.replicas, next.quorumRead ?? 2);
    }
    if (patch.region && node.region === undefined && patch.region === "primary") delete next.region;
    next.cost = componentCost(next);
    updateNode(node.id, next);
  };

  const outgoing = architecture.edges.filter((edge) => edge.source === node.id);
  const targets = architecture.nodes.filter((item) => !connectionProblem(architecture, node.id, item.id));
  const label = (id: string) => architecture.nodes.find((item) => item.id === id)?.label ?? id;

  return <section className="inspector" aria-label={`${node.label} settings`}>
    <header>
      <h2>{node.label}</h2>
      <p>Costs {nodeCost(node).toLocaleString("en-US", { maximumFractionDigits: 1 })} plus usage. Adds {node.latency} ms to each request.</p>
      <button className="icon-button" aria-label="Close settings" onClick={() => select(null)}><X size={20} /></button>
    </header>
    <div className="fields">{main.map((field) => <Row key={field.key} field={field} node={node} onChange={change} />)}</div>
    {rest.length > 0 && <details><summary>More settings</summary><div className="fields">{rest.map((field) => <Row key={field.key} field={field} node={node} onChange={change} />)}</div></details>}
    <div className="links">
      {outgoing.map((edge) => <div key={edge.id}><span>Sends to {label(edge.target)}</span><button className="icon-button" aria-label={`Disconnect from ${label(edge.target)}`} onClick={() => onUnlink(edge.id)}><X size={16} /></button></div>)}
      {targets.length > 0 && <select aria-label="Connect to" value="" onChange={(event) => { if (event.target.value) onLink(event.target.value); }}><option value="">Connect to…</option>{targets.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>}
      <button className="text-button" onClick={onRemove}>Remove</button>
    </div>
  </section>;
}
