"use client";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type NodeProps } from "@xyflow/react";
import { Cog, Database, Gauge, Globe, HardDrive, Layers3, Network, Plus, Redo2, Server, Undo2, Users, Waves, X, Zap, type LucideIcon } from "lucide-react";
import type { Architecture, NodeKind, NodeMetric, SimulationResult, SystemNode, Workload } from "@/lib/types";
import { normalizeNode, normalizeWorkload } from "@/lib/templates";
import { addComponent, connect, connectionProblem, GRID, layout, removeComponent, type AddKind } from "@/lib/connect";
import { FULL, pressure } from "@/lib/scorecard";
import { useEditor } from "@/lib/editor-store";
import { PHONE, useMedia } from "./hooks";
import { Inspector } from "./inspector";

const icons: Record<AddKind | "traffic", LucideIcon> = { traffic: Users, server: Server, worker: Cog, "load-balancer": Network, database: Database, cache: Zap, queue: Layers3, cdn: Globe, "rate-limiter": Gauge, "object-store": HardDrive, stream: Waves };
const names: Record<AddKind, string> = { server: "Server", worker: "Worker", "load-balancer": "Load balancer", database: "Database", cache: "Cache", queue: "Queue", cdn: "CDN", "rate-limiter": "Rate limiter", "object-store": "Object store", stream: "Stream" };
const paletteOrder: AddKind[] = ["server", "load-balancer", "cache", "database", "queue", "worker", "cdn", "rate-limiter", "object-store", "stream"];

const n = (value: number) => value.toLocaleString("en-US");

function trafficLines(workload: Workload): string {
  const parts = [`${Math.round(workload.readRatio * 100)}% reads`];
  if (workload.pattern === "spike") parts.push("doubles midway");
  if (workload.pattern === "flash") parts.push("6× burst midway");
  if (workload.pattern === "ramp") parts.push("climbs steadily");
  return parts.join(", ");
}

/** The one line of settings on a card. */
function spec(node: SystemNode): string {
  const settings = normalizeNode(node);
  const copies = node.replicas > 1 ? ` × ${node.replicas}` : "";
  switch (node.kind) {
    case "load-balancer": return settings.healthCheckMs > 0 ? `checks every ${settings.healthCheckMs >= 1000 ? `${settings.healthCheckMs / 1000} s` : `${settings.healthCheckMs} ms`}` : settings.algorithm === "least-connections" ? "to the least busy" : "to each in turn";
    case "database":
      if (settings.dbMode === "sharded") return `${n(node.capacity)}/s × ${settings.shards} shards`;
      if (settings.dbMode === "leader-follower") return `${n(node.capacity)}/s, leader + ${node.replicas - 1}`;
      if (settings.dbMode === "quorum") return `${node.replicas} copies, W${settings.quorumWrite} R${settings.quorumRead}`;
      return `${n(node.capacity)}/s${copies}`;
    case "cache": return settings.cacheModel === "keyed" ? `holds ${n(settings.cacheEntries)}` : `${Math.round(node.cacheHitRate * 100)}% hit rate`;
    case "cdn": return `${Math.round(node.cacheHitRate * 100)}% hit rate`;
    case "queue": return settings.maxQueue > 0 ? `up to ${n(settings.maxQueue)} waiting` : "no limit";
    case "rate-limiter": return `${n(settings.limit)}/s allowed`;
    case "stream": return `${settings.partitions} partition${settings.partitions === 1 ? "" : "s"}`;
    default: return `${n(node.capacity)}/s${copies}`;
  }
}

/** The measured line on a card, and whether it is bad news. */
function status(node: SystemNode, metric: NodeMetric): { text: string; bad: boolean } {
  const load = pressure(metric);
  const total = metric.processed + metric.errors + (metric.rejected ?? 0);
  const failed = metric.errors / (total || 1);
  const alive = metric.healthyReplicas ?? node.replicas;
  const lanes = metric.replicas?.length ?? node.replicas;
  if (alive === 0) return { text: "Down", bad: true };
  if (load >= FULL) return { text: metric.queueDepth > 5 ? `Full, ${n(metric.queueDepth)} waiting` : "Full", bad: true };
  if (failed >= 0.01) return { text: `${n(metric.errors)} dropped`, bad: true };
  if (alive < lanes) return { text: `${lanes - alive} of ${lanes} died`, bad: true };
  if (metric.rejected) return { text: `${n(metric.rejected)} turned away`, bad: false };
  return { text: `${Math.round(load * 100)}% busy`, bad: false };
}

type FlowData = { system: SystemNode; metric?: NodeMetric; calm: boolean; stale: boolean; vertical: boolean; workload: Workload };
type FlowNode = Node<FlowData, "system">;

const Card = memo(function Card({ data, selected }: NodeProps<FlowNode>) {
  const { system: node, metric, vertical } = data;
  const traffic = node.kind === "traffic";
  const Icon = icons[node.role === "worker" ? "worker" : node.kind];
  const state = metric && !traffic ? status(node, metric) : null;
  const bad = !!state?.bad && !data.calm;
  const parts = metric && !traffic ? metric.shards ?? metric.replicas?.map((replica) => replica.utilization) ?? [metric.utilization] : [];
  const regions = normalizeWorkload(data.workload).regions;
  return <div className={`node ${traffic ? "node-traffic" : ""} ${bad ? "node-bad" : ""} ${selected ? "node-selected" : ""} ${data.stale ? "node-stale" : ""}`}>
    {!traffic && <Handle type="target" position={vertical ? Position.Top : Position.Left} />}
    {parts.length > 0 && <div className="node-load" aria-hidden="true">{parts.map((load, index) => <span key={index}><i className={load >= FULL && !data.calm ? "full" : ""} style={{ transform: `scaleY(${Math.max(0.02, Math.min(1, load))})` }} /></span>)}</div>}
    <div className="node-body">
      <strong><Icon size={17} aria-hidden="true" /><span>{traffic ? "Traffic" : node.label}</span></strong>
      <span>{traffic ? `${n(data.workload.requestRate)} requests/s` : spec(node)}</span>
      {traffic ? <span>{trafficLines(data.workload)}</span> : regions.length > 1 && <span>{node.region ?? "no region"}</span>}
      {state && <b>{state.text}</b>}
    </div>
    {node.kind !== "database" && node.kind !== "object-store" && <Handle type="source" position={vertical ? Position.Bottom : Position.Right} />}
  </div>;
});
const nodeTypes = { system: Card };

interface CanvasProps {
  result: SimulationResult | null;
  running: boolean;
  allowedKinds: NodeKind[];
  /** Space, in pixels, that floating panels cover on the left. */
  inset?: number;
  /** The design changed since `result` was measured. */
  stale?: boolean;
  /** The design passed: a full machine is no longer bad news. */
  calm?: boolean;
  onReset?: () => void;
  children?: ReactNode;
}

function Canvas({ result, running, allowedKinds, inset = 0, stale = false, calm = false, onReset, children }: CanvasProps) {
  const { architecture, workload, selectedId, select, setArchitecture, past, future, undo, redo } = useEditor();
  const vertical = useMedia(PHONE);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const { getNodes, getNodesBounds, setViewport } = useReactFlow();
  const frame = useRef<HTMLDivElement>(null);
  const selected = architecture.nodes.find((node) => node.id === selectedId && node.kind !== "traffic");

  // On a phone the design is laid out top to bottom and is not draggable; stored positions stay as they are.
  const shown: Architecture = useMemo(() => {
    if (!vertical) return architecture;
    const laid = layout(architecture);
    return { ...laid, nodes: laid.nodes.map((node) => ({ ...node, position: { x: ((node.position.y - GRID.y) / GRID.row) * 200, y: ((node.position.x - GRID.x) / GRID.column) * 138 } })) };
  }, [architecture, vertical]);
  const depth = Math.max(0, ...shown.nodes.map((node) => node.position.y));

  const nodes: FlowNode[] = useMemo(() => shown.nodes.map((system) => ({
    id: system.id, type: "system", position: system.position, selected: selectedId === system.id, deletable: system.kind !== "traffic", selectable: system.kind !== "traffic", focusable: system.kind !== "traffic",
    ariaLabel: system.label,
    data: { system, metric: result?.nodes.find((item) => item.nodeId === system.id), calm, stale, vertical, workload },
  })), [shown, selectedId, result, calm, stale, vertical, workload]);
  const edges: Edge[] = useMemo(() => architecture.edges.map((edge) => {
    const color = edge.id === selectedEdge ? "#2a46ff" : "#0b0d17";
    return { ...edge, type: "smoothstep", animated: running, selected: edge.id === selectedEdge, style: { stroke: color, strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color, width: 15, height: 15 }, interactionWidth: 24 };
  }), [architecture.edges, running, selectedEdge]);

  // Refit whenever the shape of the design changes, not when a component is dragged.
  const shape = `${architecture.nodes.map((node) => node.id).join()}|${architecture.edges.map((edge) => edge.id).join()}|${vertical}|${inset}`;
  useEffect(() => {
    if (!architecture.nodes.length) return;
    const fit = () => {
      const box = frame.current;
      const bounds = getNodesBounds(getNodes());
      if (!box || !bounds.width) return;
      const left = (vertical ? 0 : inset) + 28;
      const wide = box.clientWidth - left - 28;
      // Leave space under the design for the settings, so nothing moves when they open.
      const high = box.clientHeight - 40 - (vertical ? 20 : Math.min(300, box.clientHeight * 0.36));
      const zoom = Math.max(0.2, Math.min(vertical ? 1 : 1.15, wide / bounds.width, high / bounds.height));
      void setViewport({ zoom, x: left + (wide - bounds.width * zoom) / 2 - bounds.x * zoom, y: 40 + Math.max(0, high - bounds.height * zoom) / 2 - bounds.y * zoom });
    };
    const first = requestAnimationFrame(() => requestAnimationFrame(fit));
    window.addEventListener("resize", fit);
    return () => { cancelAnimationFrame(first); window.removeEventListener("resize", fit); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, getNodes, getNodesBounds, setViewport]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 6000); return () => clearTimeout(timer); }, [notice]);

  const add = (kind: AddKind) => {
    if (architecture.nodes.length >= 30) { setNotice("That's the limit: 30 components."); return; }
    const added = addComponent(architecture, kind, workload, selectedId);
    setArchitecture(added.architecture);
    select(added.nodeId);
    setNotice(added.connected ? "" : `Added, but not connected. Drag a line to it from the component that should use it.`);
  };
  const remove = (id: string) => { setArchitecture(removeComponent(architecture, id)); select(null); };
  const link = (connection: Connection | { source: string; target: string }) => {
    const problem = connectionProblem(architecture, connection.source, connection.target);
    if (problem) { setNotice(problem); return; }
    setArchitecture(connect(architecture, connection.source, connection.target)); setNotice("");
  };
  const unlink = (id: string) => setArchitecture({ ...architecture, edges: architecture.edges.filter((edge) => edge.id !== id) });

  const onNodesChange = (changes: NodeChange<FlowNode>[]) => {
    const removed = changes.find((change) => change.type === "remove");
    if (removed && removed.type === "remove") { remove(removed.id); return; }
    const picked = changes.find((change) => change.type === "select" && change.selected);
    if (picked && picked.type === "select") { select(picked.id); setSelectedEdge(null); }
    else if (changes.some((change) => change.type === "select" && !change.selected && change.id === useEditor.getState().selectedId)) select(null);
    if (vertical) return;
    const moved = new Map(changes.flatMap((change) => (change.type === "position" && change.position ? [[change.id, change.position] as const] : [])));
    if (moved.size) setArchitecture({ ...architecture, nodes: architecture.nodes.map((node) => (moved.has(node.id) ? { ...node, position: moved.get(node.id)! } : node)) }, false);
  };
  const onEdgesChange = (changes: EdgeChange[]) => {
    for (const change of changes) {
      // Removing a component also reports its connections as removed; only act on ones that are still there.
      if (change.type === "remove" && change.id === selectedEdge) { unlink(change.id); setSelectedEdge(null); }
      if (change.type === "select") setSelectedEdge(change.selected ? change.id : null);
    }
  };

  const palette = paletteOrder.filter((kind) => (kind === "worker" ? allowedKinds.includes("server") && (allowedKinds.includes("queue") || allowedKinds.includes("stream")) : allowedKinds.includes(kind)));

  return <div className="canvas" ref={frame} style={vertical ? { height: Math.max(300, depth + 150) } : undefined}
    onKeyDown={(event) => { if (event.key === "Escape") { select(null); setSelectedEdge(null); } }}>
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={link}
      onPaneClick={() => { select(null); setSelectedEdge(null); }} minZoom={0.2} maxZoom={1.6} deleteKeyCode={["Backspace", "Delete"]} multiSelectionKeyCode={null} selectionKeyCode={null}
      nodesDraggable={!vertical} panOnDrag={!vertical} zoomOnScroll={!vertical} zoomOnPinch={!vertical} zoomOnDoubleClick={false} preventScrolling={!vertical} connectionRadius={40} nodeDragThreshold={3} />
    <div className="dock" style={vertical ? undefined : { left: inset }}>
      {selected && <Inspector key={selected.id} node={selected} onRemove={() => remove(selected.id)} onLink={(target) => link({ source: selected.id, target })} onUnlink={unlink} />}
      <div className="toolbar-row" role="toolbar" aria-label="Add a component">
        <span className="toolbar-label"><Plus size={16} aria-hidden="true" />Add</span>
        {palette.map((kind) => { const Icon = icons[kind]; return <button key={kind} onClick={() => add(kind)} aria-label={`Add ${names[kind].toLowerCase()}`}><Icon size={17} aria-hidden="true" />{names[kind]}</button>; })}
        <button className="toolbar-icon" aria-label="Undo" title="Undo" disabled={!past.length} onClick={undo}><Undo2 size={17} /></button>
        <button className="toolbar-icon" aria-label="Redo" title="Redo" disabled={!future.length} onClick={redo}><Redo2 size={17} /></button>
        {onReset && <button onClick={onReset}>Clear</button>}
      </div>
    </div>
    {notice && <div className="notice" role="status" style={vertical ? undefined : { left: inset }}><p>{notice}<button className="icon-button" aria-label="Dismiss" onClick={() => setNotice("")}><X size={16} /></button></p></div>}
    {children}
  </div>;
}

export function ArchitectureCanvas(props: CanvasProps) { return <ReactFlowProvider><Canvas {...props} /></ReactFlowProvider>; }
